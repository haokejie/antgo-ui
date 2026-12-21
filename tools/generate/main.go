// Command generate produces all checked-in artifacts; ordinary consumers never run it.
package main

import (
	"bytes"
	"crypto/sha256"
	"flag"
	"fmt"
	"io/fs"
	"log"
	"os"
	"os/exec"
	"path/filepath"
	"strings"

	"github.com/haokejie/antgo-ui/internal/assetbuild"
)

func main() {
	assetsOnly := flag.Bool("assets-only", false, "refresh browser dependencies and build assets from existing sources")
	check := flag.Bool("check", false, "fail if generation changes checked-in artifacts")
	dev := flag.Bool("dev", false, "build unminified browser assets for tools/dev")
	apiOnly := flag.Bool("api-only", false, "generate only the component API reference")
	protocolOnly := flag.Bool("protocol-only", false, "generate only Go and TypeScript protocol types")
	flag.Parse()
	if *assetsOnly && (*apiOnly || *protocolOnly || *check) {
		log.Fatal("-assets-only may only be combined with -dev")
	}
	if *apiOnly && (*dev || *check || *protocolOnly) {
		log.Fatal("-api-only must be used alone")
	}
	if *dev && (*check || *protocolOnly) {
		log.Fatal("-dev cannot be combined with -check or -protocol-only")
	}
	if _, err := os.Stat("go.mod"); err != nil {
		log.Fatal("run from repository root")
	}
	if *assetsOnly {
		buildAssets(*dev)
		return
	}
	if *apiOnly {
		if err := generateDocAPI(); err != nil {
			log.Fatal(err)
		}
		return
	}
	if *protocolOnly {
		if *check {
			log.Fatal("use -check with full generation")
		}
		if err := generateProtocol(); err != nil {
			log.Fatal(err)
		}
		fmt.Println("Protocol types generated")
		return
	}
	before, err := snapshot()
	if err != nil {
		log.Fatal(err)
	}
	if err = generateDocAPI(); err != nil {
		log.Fatal(err)
	}
	locales := exec.Command("node", "tools/web/locales.mjs")
	locales.Stdout, locales.Stderr = os.Stdout, os.Stderr
	if err = locales.Run(); err != nil {
		log.Fatalf("generate locales: %v", err)
	}
	theme := exec.Command("node", "tools/web/theme.mjs")
	theme.Stdout = os.Stdout
	theme.Stderr = os.Stderr
	if err = theme.Run(); err != nil {
		log.Fatalf("generate theme rules: %v", err)
	}
	if err := generateProtocol(); err != nil {
		log.Fatal(err)
	}
	count := exec.Command("node", "tools/web/count.mjs")
	count.Stdout, count.Stderr = os.Stdout, os.Stderr
	if err = count.Run(); err != nil {
		log.Fatalf("generate count SSR: %v", err)
	}
	autocomplete := exec.Command("node", "tools/web/autocomplete-source.mjs")
	autocomplete.Stdout, autocomplete.Stderr = os.Stdout, os.Stderr
	if err = autocomplete.Run(); err != nil {
		log.Fatalf("generate AutoComplete mathematics: %v", err)
	}
	search := exec.Command("node", "tools/web/select-search.mjs")
	search.Stdout, search.Stderr = os.Stdout, os.Stderr
	if err = search.Run(); err != nil {
		log.Fatalf("generate Select search SSR: %v", err)
	}
	steps := exec.Command("node", "tools/web/steps-ssr.mjs")
	steps.Stdout, steps.Stderr = os.Stdout, os.Stderr
	if err = steps.Run(); err != nil {
		log.Fatalf("generate Steps layout SSR: %v", err)
	}
	splitter := exec.Command("node", "tools/web/splitter-ssr.mjs")
	splitter.Stdout, splitter.Stderr = os.Stdout, os.Stderr
	if err = splitter.Run(); err != nil {
		log.Fatalf("generate Splitter SSR: %v", err)
	}
	inputnumber := exec.Command("node", "tools/web/inputnumber-ssr.mjs")
	inputnumber.Stdout, inputnumber.Stderr = os.Stdout, os.Stderr
	if err = inputnumber.Run(); err != nil {
		log.Fatalf("generate InputNumber SSR: %v", err)
	}
	for _, source := range []string{"icons.mjs", "upload-source.mjs", "upload-ssr.mjs", "app-source.mjs", "app-ssr.mjs", "modal-method-source.mjs", "modal-method-ssr.mjs", "slider-source.mjs", "slider-ssr.mjs", "tree-source.mjs", "treeselect-source.mjs", "tree-ssr.mjs", "treeselect-ssr.mjs", "list-source.mjs", "list-ssr.mjs", "masonry-source.mjs", "masonry-ssr.mjs", "typography-source.mjs", "typography-ssr.mjs", "image-source.mjs", "image-ssr.mjs", "notification-source.mjs", "notification-ssr.mjs", "message-source.mjs", "message-ssr.mjs", "transfer-source.mjs", "transfer-ssr.mjs", "mentions-source.mjs", "mentions-ssr.mjs", "carousel-source.mjs", "carousel-ssr.mjs", "tour-source.mjs", "tour-ssr.mjs", "date-value-source.mjs", "date-engine-source.mjs", "picker-panel-source.mjs", "time-panel-source.mjs", "calendar-source.mjs", "calendar-ssr.mjs", "datepicker-source.mjs", "datepicker-ssr.mjs", "table-source.mjs", "table-ssr.mjs", "color-engine-source.mjs", "colorpicker-source.mjs", "colorpicker-ssr.mjs", "listy-source.mjs", "listy-ssr.mjs", "cascader-source.mjs", "cascader-ssr.mjs"} {
		cmd := exec.Command("node", "tools/web/"+source)
		cmd.Stdout, cmd.Stderr = os.Stdout, os.Stderr
		if err = cmd.Run(); err != nil {
			log.Fatalf("generate component source %s: %v", source, err)
		}
	}
	qr := exec.Command("node", "tools/web/qrcode-ssr.mjs")
	qr.Stdout, qr.Stderr = os.Stdout, os.Stderr
	if err = qr.Run(); err != nil {
		log.Fatalf("generate QRCode SSR: %v", err)
	}
	catalog, err := os.ReadFile("tests/conformance/coverage.json")
	if err != nil {
		log.Fatal(err)
	}
	if err = os.MkdirAll("internal/docsite/content", 0755); err != nil {
		log.Fatal(err)
	}
	if err = os.WriteFile("internal/docsite/content/catalog.json", catalog, 0644); err != nil {
		log.Fatal(err)
	}
	templ := []string{"go", "run", "github.com/a-h/templ/cmd/templ@v0.3.1070", "generate"}

	if *dev {
		templ = append(templ, "-lazy")
	}
	for _, args := range [][]string{
		templ,
		{"npm", "--prefix", "tools/web", "run", "typecheck"},
		{"npm", "--prefix", "tools/web", "run", "lint"},
	} {
		cmd := exec.Command(args[0], args[1:]...)
		cmd.Stdout = os.Stdout
		cmd.Stderr = os.Stderr
		if err = cmd.Run(); err != nil {
			log.Fatalf("%s: %v", strings.Join(args, " "), err)
		}
	}
	buildAssets(*dev)
	if *check {
		after, err := snapshot()
		if err != nil {
			log.Fatal(err)
		}
		if !bytes.Equal(before, after) {
			log.Fatal("generated files differ; review and commit regenerated artifacts")
		}
	}
}

func buildAssets(dev bool) {
	root, err := os.Getwd()
	if err != nil {
		log.Fatal(err)
	}
	if dev {
		if err := assetbuild.Development(root); err != nil {
			log.Fatal(err)
		}
		return
	}
	if err := assetbuild.SyncSources(root); err != nil {
		log.Fatal(err)
	}
	id, err := assetbuild.Generate(root, assetbuild.Library(root))
	if err != nil {
		log.Fatal(err)
	}
	fmt.Println("AntGo assets", id)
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
		if name == "internal/assets/antgo_assets_gen.go" {
			return nil
		}
		if strings.HasSuffix(name, "_templ.go") || strings.HasSuffix(name, "_gen.go") ||
			strings.HasSuffix(name, "_gen.mjs") || strings.HasSuffix(name, "_gen.d.mts") ||
			strings.HasPrefix(name, "internal/assetbuild/sources/") || strings.HasPrefix(name, "internal/browser/generated/") ||
			name == "internal/docsite/content/catalog.json" || name == "internal/docsite/content/reference_gen.json" {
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
