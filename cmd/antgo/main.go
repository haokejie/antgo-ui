// Command antgo generates a module-local UI library from the selected version.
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
	"strings"

	"github.com/haokejie/antgo-ui/internal/codegen"

	// Record dependencies used only by the generated runtime during go get -tool.
	_ "golang.org/x/net/html"
	_ "golang.org/x/net/http/httpguts"
	_ "golang.org/x/text/cases"
)

func main() {
	log.SetFlags(0)
	if err := run(os.Args[1:]); err != nil {
		log.Fatal("antgo: ", err)
	}
}

func goCommand(args ...string) ([]byte, error) {
	cmd := exec.Command("go", args...)
	var stderr bytes.Buffer
	cmd.Stderr = &stderr
	out, err := cmd.Output()
	if err != nil {
		return nil, fmt.Errorf("%s: %w: %s", cmd, err, stderr.String())
	}
	return out, nil
}

type module struct{ Path, Dir string }

func run(args []string) error {
	const usage = "usage: go tool antgo generate"
	if len(args) == 1 && (args[0] == "-h" || args[0] == "--help") {
		fmt.Println(usage)
		return nil
	}
	if len(args) != 1 || args[0] != "generate" {
		return errors.New(usage)
	}
	name := strings.TrimSuffix(reflect.TypeFor[codegen.Generator]().PkgPath(), "/internal/codegen")
	out, err := goCommand("list", "-m", "-json", name)
	if err != nil {
		return err
	}
	var lib module
	if err = json.Unmarshal(out, &lib); err != nil {
		return err
	}
	if lib.Dir == "" {
		return fmt.Errorf("missing module source for %s", name)
	}
	modfile, err := goCommand("env", "GOMOD")
	if err != nil {
		return err
	}
	file := strings.TrimSpace(string(modfile))
	if file == "" || file == os.DevNull {
		return errors.New("run inside a Go module")
	}
	out, err = goCommand("mod", "edit", "-json", file)
	if err != nil {
		return err
	}
	var meta struct{ Module module }
	if err = json.Unmarshal(out, &meta); err != nil {
		return err
	}
	if meta.Module.Path == "" {
		return fmt.Errorf("missing module path in %s", file)
	}
	app := filepath.Dir(file)
	if err = os.Chdir(app); err != nil {
		return err
	}
	g := codegen.Generator{Root: lib.Dir, Module: name}
	var id string
	if meta.Module.Path == name {
		id, err = g.Checkout(false)
	} else {
		id, err = g.Application(app, meta.Module.Path)
	}
	if err != nil {
		return err
	}
	if meta.Module.Path == name {
		fmt.Println("Generated AntGo checkout", id)
	} else {
		fmt.Printf("Generated %s/internal/antgo (%s)\n", meta.Module.Path, id)
	}
	return nil
}
