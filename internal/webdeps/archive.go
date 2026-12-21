package webdeps

import (
	"archive/tar"
	"bytes"
	"compress/gzip"
	"encoding/json"
	"fmt"
	"io"
	"io/fs"
	"strings"
)

const maxUnpacked = 32 << 20

// Read verified tarballs in memory. Never create files or links from archive
// paths, run installation scripts, or resolve dependencies from package.json.
func unpack(data []byte, p pin) (map[string]string, error) {
	gz, err := gzip.NewReader(bytes.NewReader(data))
	if err != nil {
		return nil, err
	}
	defer gz.Close()
	stream := &io.LimitedReader{R: gz, N: maxUnpacked + 1}
	archive := tar.NewReader(stream)
	files := map[string]string{}
	seen := map[string]bool{}
	var metadata struct{ Name, Version string }
	for {
		entry, err := archive.Next()
		if err == io.EOF {
			break
		}
		if err != nil {
			return nil, err
		}
		name := strings.TrimSuffix(entry.Name, "/")
		if !fs.ValidPath(name) || strings.ContainsAny(name, "\\:") || !(name == "package" || strings.HasPrefix(name, "package/")) {
			return nil, fmt.Errorf("invalid package path %q", entry.Name)
		}
		if entry.Typeflag == tar.TypeDir {
			continue
		}
		if entry.Typeflag != tar.TypeReg || name == "package" || seen[name] || entry.Size > maxUnpacked {
			return nil, fmt.Errorf("invalid or duplicate package entry %q", entry.Name)
		}
		seen[name] = true
		if name != "package/package.json" && !strings.HasSuffix(name, ".js") {
			continue
		}
		contents, err := io.ReadAll(archive)
		if err != nil {
			return nil, err
		}
		if name == "package/package.json" {
			if err = json.Unmarshal(contents, &metadata); err != nil {
				return nil, err
			}
		} else {
			files[p.Name+"/"+strings.TrimPrefix(name, "package/")] = string(contents)
		}
	}
	// Drain the gzip trailer to check the checksum and the inflated byte limit.
	if _, err = io.Copy(io.Discard, stream); err != nil {
		return nil, err
	}
	if stream.N == 0 {
		return nil, fmt.Errorf("package expands beyond %d bytes", maxUnpacked)
	}
	if metadata.Name != p.Name || metadata.Version != p.Version || len(files) == 0 {
		return nil, fmt.Errorf("unexpected or empty package %s@%s", metadata.Name, metadata.Version)
	}
	return files, nil
}
