// Package webdeps supplies verified npm sources to AntGo's Go build tools.
// The application never imports this package or accesses the cache.
package webdeps

import (
	"crypto/sha512"
	"encoding/base64"
	"errors"
	"fmt"
	"io"
	"io/fs"
	"net/http"
	"net/url"
	"os"
	"path/filepath"
	"strconv"
	"strings"
	"sync"
	"time"
)

func (p pin) filename() string {
	sum := strings.TrimPrefix(p.Integrity, "sha512-")
	key := strings.NewReplacer("/", "_", "+", "-", "=", "").Replace(sum)
	return p.Name + "-" + p.Version + "-" + key + ".tgz"
}

var (
	errChecksum = errors.New("SHA-512 mismatch against the AntGo dependency lock")
	errTooLarge = errors.New("package archive exceeds 8 MiB")
)

func (p pin) verify(data []byte) error {
	sum := sha512.Sum512(data)
	if "sha512-"+base64.StdEncoding.EncodeToString(sum[:]) != p.Integrity {
		return errChecksum
	}
	return nil
}

type cache struct {
	dir      string
	registry string
	offline  bool
	client   *http.Client
}

func environment() (cache, error) {
	dir := os.Getenv("ANTGO_CACHE_DIR")
	if dir == "" {
		home, err := os.UserCacheDir()
		if err != nil {
			return cache{}, fmt.Errorf("set ANTGO_CACHE_DIR: %w", err)
		}
		dir = filepath.Join(home, "antgo")
	}
	c := cache{dir: filepath.Join(dir, "web"), registry: "https://registry.npmjs.org"}
	if v := os.Getenv("ANTGO_OFFLINE"); v != "" {
		flag, err := strconv.ParseBool(v)
		if err != nil {
			return cache{}, fmt.Errorf("ANTGO_OFFLINE: %w", err)
		}
		c.offline = flag
	}
	if value := os.Getenv("ANTGO_NPM_REGISTRY"); value != "" {
		u, err := url.Parse(value)
		if err != nil || u.Scheme != "https" || u.Hostname() == "" || u.User != nil || u.RawQuery != "" || u.Fragment != "" {
			return cache{}, errors.New("ANTGO_NPM_REGISTRY must be an HTTPS registry URL without credentials, query or fragment")
		}
		c.registry = strings.TrimRight(u.String(), "/")
	}
	c.client = &http.Client{Timeout: 45 * time.Second, CheckRedirect: func(req *http.Request, via []*http.Request) error {
		if req.URL.Scheme != "https" || req.URL.User != nil || len(via) >= 10 {
			return errors.New("invalid registry redirect")
		}
		return nil
	}}
	return c, nil
}

// Load returns an immutable per-build view. No network request, including
// metadata or a freshness probe, is made for a valid cached archive.
func Load() (*Sources, error) {
	packages, err := parseLock(lock)
	if err != nil {
		return nil, err
	}
	c, err := environment()
	if err != nil {
		return nil, err
	}
	return c.load(packages)
}

func (c cache) load(packages []pin) (*Sources, error) {
	type result struct {
		files map[string]string
		err   error
	}
	results := make([]result, len(packages))
	var group sync.WaitGroup
	for i, p := range packages {
		group.Go(func() { results[i].files, results[i].err = c.read(p) })
	}
	group.Wait()
	sources := &Sources{files: map[string]string{}}
	var failures []error
	for i, got := range results {
		if got.err != nil {
			p := packages[i]
			failures = append(failures, fmt.Errorf("%s@%s: %w", p.Name, p.Version, got.err))
			continue
		}
		for name, data := range got.files {
			sources.files[name] = data
		}
	}
	if len(failures) != 0 {
		return nil, errors.Join(failures...)
	}
	return sources, nil
}

const maxArchive = 8 << 20

func archiveBytes(r io.Reader) ([]byte, error) {
	data, err := io.ReadAll(io.LimitReader(r, maxArchive+1))
	if err != nil {
		return nil, err
	}
	if len(data) > maxArchive {
		return nil, errTooLarge
	}
	return data, nil
}

func cachedFile(file string, p pin) ([]byte, error) {
	info, err := os.Lstat(file)
	if err != nil {
		return nil, err
	}
	if !info.Mode().IsRegular() {
		return nil, fmt.Errorf("not a regular file: %s", file)
	}
	f, err := os.Open(file)
	if err != nil {
		return nil, err
	}
	defer f.Close()
	data, err := archiveBytes(f)
	if err != nil {
		return nil, err
	}
	return data, p.verify(data)
}

func (c cache) read(p pin) (map[string]string, error) {
	file := filepath.Join(c.dir, p.filename())
	data, err := cachedFile(file, p)
	if err == nil {
		return unpack(data, p)
	}
	if c.offline {
		return nil, fmt.Errorf("ANTGO_OFFLINE: no valid cached archive at %s: %w", file, err)
	}
	// Replace a corrupt archive only after a new copy passes every check.
	if !errors.Is(err, fs.ErrNotExist) && !errors.Is(err, errChecksum) && !errors.Is(err, errTooLarge) {
		return nil, fmt.Errorf("read cache %s: %w", file, err)
	}
	if err = os.MkdirAll(c.dir, 0700); err != nil {
		return nil, err
	}
	address := c.registry + "/" + p.Name + "/-/" + p.Name + "-" + p.Version + ".tgz"
	response, err := c.client.Get(address)
	if err != nil {
		return nil, err
	}
	defer response.Body.Close()
	if response.StatusCode != http.StatusOK {
		return nil, fmt.Errorf("download %s: %s", address, response.Status)
	}
	data, err = archiveBytes(response.Body)
	if err != nil {
		return nil, fmt.Errorf("download %s: %w", address, err)
	}
	if err = p.verify(data); err != nil {
		return nil, fmt.Errorf("download %s: %w", address, err)
	}
	files, err := unpack(data, p)
	if err != nil {
		return nil, err
	}
	if err = publish(file, data); err != nil {
		return nil, fmt.Errorf("publish %s: %w", file, err)
	}
	return files, nil
}

// Concurrent generators can publish only complete, identical archives. A
// failure leaves any previously cached versions in place.
func publish(name string, data []byte) error {
	f, err := os.CreateTemp(filepath.Dir(name), ".download-*")
	if err != nil {
		return err
	}
	defer os.Remove(f.Name())
	_, err = f.Write(data)
	closeErr := f.Close()
	if err != nil {
		return err
	}
	if closeErr != nil {
		return closeErr
	}
	return os.Rename(f.Name(), name)
}
