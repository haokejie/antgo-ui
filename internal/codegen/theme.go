package codegen

import (
	"encoding/json"
	"fmt"
	"go/format"
	"os"
	"path/filepath"
	"strings"

	"github.com/dop251/goja"
	"github.com/evanw/esbuild/pkg/api"
)

const themeDir = "internal/schema/theme/source/"

func emitGo(root, path, source string) error {
	data, err := format.Source([]byte(generated + source))
	if err != nil {
		return fmt.Errorf("%s: %w", path, err)
	}
	return write(root, path, data)
}

// The browser implements color operations in the local color module. The
// server binds the same two primitives to the Go evaluator and Go callbacks.
func themeOptions(root string, portable bool) api.BuildOptions {
	opts := api.BuildOptions{AbsWorkingDir: root, EntryPoints: []string{themeDir + "entry.ts"}, Bundle: true, Format: api.FormatESModule, Target: api.ES2022, LegalComments: api.LegalCommentsNone}
	if portable {
		opts.Plugins = []api.Plugin{{Name: "theme-primitives", Setup: func(b api.PluginBuild) {
			b.OnResolve(api.OnResolveOptions{Filter: "/primitives/(color|go)$"}, func(a api.OnResolveArgs) (api.OnResolveResult, error) {
				return api.OnResolveResult{Path: a.Path, Namespace: "theme"}, nil
			})
			b.OnLoad(api.OnLoadOptions{Filter: ".*", Namespace: "theme"}, func(a api.OnLoadArgs) (api.OnLoadResult, error) {
				src := "export const FastColor = $color;"
				if strings.HasSuffix(a.Path, "/go") {
					src = "export const run = $go;"
				}
				return api.OnLoadResult{Contents: &src, Loader: api.LoaderJS}, nil
			})
		}}}
	}
	return opts
}

// Read JSON exports of local sources in an isolated VM without host bindings.
// Go and the browser consume the same names, property order and numeric types.
func modelData(opts api.BuildOptions, entry string, fields ...string) (map[string]string, error) {
	opts.EntryPoints = []string{entry}
	opts.Target = api.ES2020
	opts.Format = api.FormatIIFE
	opts.GlobalName = "model"
	data, err := bundle(opts)
	if err != nil {
		return nil, err
	}
	vm := goja.New()
	if _, err = vm.RunScript(entry, data); err != nil {
		return nil, err
	}
	result := make(map[string]string, len(fields))
	for _, name := range fields {
		v, err := vm.RunString("JSON.stringify(model." + name + ")")
		if err != nil {
			return nil, err
		}
		if goja.IsUndefined(v) {
			return nil, fmt.Errorf("%s: missing export %s", entry, name)
		}
		result[name] = v.String()
	}
	return result, nil
}

func generateTheme(root, module string) error {
	src, err := bundle(themeOptions(root, true))
	if err != nil {
		return err
	}
	program, err := compileTheme(src)
	if err != nil {
		return err
	}
	if err = emitGo(root, "internal/themeengine/program_gen.go", fmt.Sprintf("package themeengine\nconst programJSON=%q\n", program)); err != nil {
		return err
	}
	opts := themeOptions(root, false)
	browser, err := bundle(opts)
	if err != nil {
		return err
	}
	if err = write(root, "internal/browser/generated/theme.mjs", []byte(generated+browser)); err != nil {
		return err
	}
	types, err := os.ReadFile(filepath.Join(root, themeDir, "browser.d.mts.in"))
	if err != nil {
		return err
	}
	if err = write(root, "internal/browser/generated/theme.d.mts", append([]byte(generated), types...)); err != nil {
		return err
	}
	meta, err := modelData(opts, themeDir+"metadata.ts", "kinds", "mapKinds", "componentKinds", "componentOptionalDefaults", "cssMetadata")
	if err != nil {
		return err
	}
	algorithms := fmt.Sprintf(`package theme
import %q
const tokenKindsJSON = %q
const mapKindsJSON = %q
const componentKindsJSON = %q
const componentOptionalDefaultsJSON = %q
func computeBuiltin(token Token, names []string) (Token,error) {return themeengine.Compute(token,names)}
`, module+"/internal/themeengine", meta["kinds"], meta["mapKinds"], meta["componentKinds"], meta["componentOptionalDefaults"])
	if err = emitGo(root, "theme/algorithms_gen.go", algorithms); err != nil {
		return err
	}
	if err = emitGo(root, "internal/themecss/metadata_gen.go", fmt.Sprintf("package themecss\nconst metadataJSON = %q\n", meta["cssMetadata"])); err != nil {
		return err
	}
	kinds := fmt.Sprintf(`export const tokenKinds: Record<string,string> = %s;
export const componentKinds:Record<string,Record<string,string[]>> = %s;
export const componentOptionalDefaults:Record<string,string[]> = %s;
`, meta["kinds"], meta["componentKinds"], meta["componentOptionalDefaults"])
	if err = write(root, "internal/browser/generated/theme-kinds.ts", []byte(generated+kinds)); err != nil {
		return err
	}
	css := `export type CSSVariable = {name:string;css:string;unitless:boolean};
export const cssMetadata: {global:CSSVariable[];components:Record<string,{selectors:string[];resource:string;variables:CSSVariable[]}>} = ` + meta["cssMetadata"] + ";\n"
	if err = write(root, "internal/browser/generated/theme-css.ts", []byte(generated+css)); err != nil {
		return err
	}
	raw, err := os.ReadFile(filepath.Join(root, "internal/colorengine/names.json"))
	if err != nil {
		return err
	}
	var names map[string]string
	if err = json.Unmarshal(raw, &names); err != nil {
		return err
	}
	raw, err = json.Marshal(names)
	if err != nil {
		return err
	}
	patterns, err := os.ReadFile(filepath.Join(root, themeDir, "primitives/formats.json"))
	if err != nil {
		return err
	}
	var formats struct{ Hex, Functional string }
	if err = json.Unmarshal(patterns, &formats); err != nil {
		return err
	}
	if len(names) == 0 || formats.Hex == "" || formats.Functional == "" {
		return fmt.Errorf("incomplete color definitions")
	}
	return emitGo(root, "internal/themeengine/colors_gen.go", fmt.Sprintf("package themeengine\nconst colorNamesJSON=%q\nconst colorHexPattern=%q\nconst colorFunctionalPattern=%q\n", raw, formats.Hex, formats.Functional))
}
