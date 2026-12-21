// Command antgo compiles the selected AntGo module's browser assets into a Go package.
package main

import (
	"bytes"
	"encoding/json"
	"errors"
	"fmt"
	"log"
	"os"
	"os/exec"
	"path/filepath"
	"reflect"

	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/internal/assetbuild"
)

func main() {
	log.SetFlags(0)
	if err := run(os.Args[1:]); err != nil {
		log.Fatal("antgo: ", err)
	}
}

type module struct {
	Path, Dir, Version string
	Main               bool
	Replace            *module
}

func (m module) version() string {
	if m.Replace != nil {
		m = *m.Replace
	}
	if m.Version == "" {
		return "(devel)"
	}
	return m.Version
}

func run(args []string) error {
	const usage = "usage: go tool antgo generate [package-directory]"
	if len(args) == 1 && (args[0] == "-h" || args[0] == "--help") {
		fmt.Println(usage)
		return nil
	}
	if len(args) < 1 || args[0] != "generate" || len(args) > 2 {
		return errors.New(usage)
	}

	// Importing the root package also makes go get -tool record the runtime dependencies.
	var m module
	if err := goList(&m, "-m", reflect.TypeFor[antgo.App]().PkgPath()); err != nil {
		return err
	}
	if m.Dir == "" {
		return fmt.Errorf("module source unavailable for %s, download it with go mod download", m.Path)
	}
	dir := "."
	if len(args) == 2 {
		dir = args[1]
	}
	dir, err := filepath.Abs(dir)
	if err != nil {
		return err
	}
	var pkg struct {
		Name, Dir, ImportPath string
		Module                *module
		Error                 *struct{ Err string }
	}
	// -e permits repair when the old go:embed pattern no longer matches.
	if err := goList(&pkg, "-e", dir); err != nil {
		return err
	}
	if pkg.Module == nil || !pkg.Module.Main || pkg.Name == "" {
		if pkg.Error != nil {
			return errors.New(pkg.Error.Err)
		}
		return fmt.Errorf("%s is not a package in the main module", dir)
	}
	target := assetbuild.Target{Dir: pkg.Dir, Package: pkg.Name, ImportPath: pkg.ImportPath, Module: m.Path, Version: m.version()}
	if pkg.Module.Path == m.Path {
		target = assetbuild.Library(m.Dir)
	}
	id, err := assetbuild.Generate(m.Dir, target)
	if err != nil {
		return err
	}
	fmt.Printf("AntGo assets %s generated in %s\n", id, target.Dir)
	return nil
}

func goList(dst any, args ...string) error {
	cmd := exec.Command("go", append([]string{"list", "-json"}, args...)...)
	var stderr bytes.Buffer
	cmd.Stderr = &stderr
	out, err := cmd.Output()
	if err != nil {
		return fmt.Errorf("%s: %w\n%s", cmd, err, stderr.String())
	}
	return json.Unmarshal(out, dst)
}
