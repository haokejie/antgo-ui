package webdeps

import (
	"crypto/sha256"
	"crypto/sha512"
	_ "embed"
	"encoding/base64"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"regexp"
	"slices"
	"strings"
)

// The lock file is embedded so the CLI, SSR compiler and asset fingerprint always
// refer to the same dependency versions, including in a read-only Go module.
//
//go:embed lock.json
var lock string

func Fingerprint() [32]byte { return sha256.Sum256([]byte(lock)) }

type pin struct {
	Name      string `json:"name"`
	Version   string `json:"version"`
	Integrity string `json:"integrity"`
}

// Only these four packages are part of the build, including the transitive
// scroll dependency. A new dependency needs an explicit resolver entry.
var names = []string{"compute-scroll-into-view", "dayjs", "scroll-into-view-if-needed", "unicode-segmenter"}

var release = regexp.MustCompile(`^(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)$`)

func parseLock(raw string) ([]pin, error) {
	var packages []pin
	dec := json.NewDecoder(strings.NewReader(raw))
	dec.DisallowUnknownFields()
	if err := dec.Decode(&packages); err != nil {
		return nil, err
	}
	if len(packages) == 0 || dec.Decode(new(any)) != io.EOF {
		return nil, errors.New("invalid web dependency lock")
	}
	if len(packages) != len(names) {
		return nil, errors.New("web dependency lock does not match the supported packages")
	}
	for i, p := range packages {
		if p.Name != names[i] || !release.MatchString(p.Version) {
			return nil, fmt.Errorf("unexpected or unpinned web dependency %q at %q", p.Name, p.Version)
		}
		hash, ok := strings.CutPrefix(p.Integrity, "sha512-")
		raw, err := base64.StdEncoding.Strict().DecodeString(hash)
		if !ok || err != nil || len(raw) != sha512.Size || base64.StdEncoding.EncodeToString(raw) != hash {
			return nil, fmt.Errorf("invalid SHA-512 integrity for %s", p.Name)
		}
	}
	return packages, nil
}

// FromNPM is used only by the maintainer sync command and the parity test.
// A missing or nested dependency must not silently change the source graph.
func FromNPM(data []byte) ([]byte, error) {
	var npm struct {
		Packages map[string]struct {
			Version, Integrity string
			Dependencies       map[string]string
		}
	}
	if err := json.Unmarshal(data, &npm); err != nil {
		return nil, err
	}
	root, ok := npm.Packages[""]
	if !ok {
		return nil, errors.New("missing package-lock root")
	}
	selected := make([]pin, 0, len(names))
	needed := map[string]bool{}
	for name, v := range root.Dependencies {
		if npm.Packages["node_modules/"+name].Version != v {
			return nil, fmt.Errorf("%s must be pinned to its exact top-level version", name)
		}
		needed[name] = true
	}
	for _, name := range names {
		pkg, ok := npm.Packages["node_modules/"+name]
		if !ok {
			return nil, fmt.Errorf("missing npm package %s", name)
		}
		for child := range pkg.Dependencies {
			if _, nested := npm.Packages["node_modules/"+name+"/node_modules/"+child]; nested {
				return nil, fmt.Errorf("nested version of %s is unsupported", child)
			}
			needed[child] = true
		}
		selected = append(selected, pin{name, pkg.Version, pkg.Integrity})
	}
	for name := range needed {
		if !slices.Contains(names, name) {
			return nil, fmt.Errorf("unexpected dependency %s", name)
		}
	}
	if len(needed) != len(names) {
		return nil, errors.New("runtime package set differs from the web dependency lock")
	}
	raw, err := json.MarshalIndent(selected, "", "  ")
	if err != nil {
		return nil, err
	}
	if _, err = parseLock(string(raw)); err != nil {
		return nil, err
	}
	return append(raw, '\n'), nil
}
