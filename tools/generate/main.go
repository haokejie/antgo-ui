// Command generate provides maintenance checks around the same compiler as go tool antgo.
package main

import (
	"bytes"
	"crypto/sha256"
	"flag"
	"fmt"
	"io/fs"
	"log"
	"os"
	"path/filepath"
	"strings"

	"github.com/haokejie/antgo-ui/internal/assetbuild"
	"github.com/haokejie/antgo-ui/internal/codegen"
	"github.com/haokejie/antgo-ui/internal/webdeps"
)

func main() {
	syncWeb := flag.Bool("sync-web-deps", false, "update the runtime lock from tools/web/package-lock.json")
	assetsOnly := flag.Bool("assets-only", false, "bundle existing browser sources")
	check := flag.Bool("check", false, "compare successive generations")
	dev := flag.Bool("dev", false, "generate development assets")
	docsOnly := flag.Bool("docs-only", false, "regenerate documentation and examples")
	protocolOnly := flag.Bool("protocol-only", false, "regenerate protocol types")
	flag.Parse()
	count := 0
	for _, v := range []bool{*syncWeb, *assetsOnly, *check, *docsOnly, *protocolOnly} {
		if v {
			count++
		}
	}
	if count > 1 || *dev && (*syncWeb || *check || *docsOnly || *protocolOnly) {
		log.Fatal("incompatible generation flags")
	}
	root, err := os.Getwd()
	if err != nil {
		log.Fatal(err)
	}
	data, err := os.ReadFile("go.mod")
	if err != nil {
		log.Fatal("run from repository root")
	}
	if *syncWeb {
		npm, readErr := os.ReadFile("tools/web/package-lock.json")
		if readErr != nil {
			log.Fatal(readErr)
		}
		pins, lockErr := webdeps.FromNPM(npm)
		if lockErr != nil {
			log.Fatal(lockErr)
		}
		err = os.WriteFile("internal/webdeps/lock.json", pins, 0644)
	} else if *docsOnly {
		err = codegen.Documents(root, false)
	} else if *protocolOnly {
		err = codegen.Protocol(root)
	} else if *assetsOnly {
		deps, depErr := webdeps.Load()
		if depErr != nil {
			log.Fatal(depErr)
		}
		if *dev {
			err = assetbuild.Development(root, deps)
		} else {
			_, err = assetbuild.Generate(root, deps)
		}
	} else {
		g := codegen.Generator{Root: root, Force: *check, Module: strings.Fields(string(data))[1]}
		var id string
		id, err = g.Checkout(*dev)
		if err == nil && *check {
			before, e := snapshot()
			if e != nil {
				log.Fatal(e)
			}
			next, e := g.Checkout(false)
			if e != nil {
				log.Fatal(e)
			}
			after, e := snapshot()
			if e != nil {
				log.Fatal(e)
			}
			if id != next || !bytes.Equal(before, after) {
				log.Fatal("generation is not reproducible")
			}
		}
		if err == nil && id != "" {
			fmt.Println("AntGo assets", id)
		}
	}
	if err != nil {
		log.Fatal(err)
	}
}
func snapshot() ([]byte, error) {
	var out bytes.Buffer
	err := filepath.WalkDir(".", func(path string, d fs.DirEntry, err error) error {
		if err != nil {
			return err
		}
		if d.IsDir() {
			if d.Name() == "node_modules" || d.Name() == ".git" || d.Name() == ".tmp" {
				return filepath.SkipDir
			}
			return nil
		}
		name := filepath.ToSlash(path)
		if codegen.IsGenerated(name) {
			data, err := os.ReadFile(path)
			if err != nil {
				return err
			}
			fmt.Fprintf(&out, "%s:%x\n", name, sha256.Sum256(data))
		}
		return nil
	})
	return out.Bytes(), err
}
