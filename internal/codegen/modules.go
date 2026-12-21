package codegen

import (
	"fmt"
	"os"
	"path/filepath"
	"strings"

	"github.com/evanw/esbuild/pkg/api"

	"github.com/haokejie/antgo-ui/internal/webdeps"
)

func generateRules(root, module string, deps *webdeps.Sources) error {
	if err := generateIcons(root); err != nil {
		return err
	}
	if err := generateLocales(root); err != nil {
		return err
	}
	if err := generateTheme(root, module); err != nil {
		return err
	}
	if err := generateCalendar(root, deps); err != nil {
		return err
	}
	// These three entry points are imported by standalone JS consumers as well
	// as TS and SSR. Resolve their TS and JSON imports once for plain ESM.
	for _, entry := range []struct{ dir, file string }{
		{"internal/colorengine", "adapter.mjs"}, {"internal/datevalue", "source.ts"}, {"components/upload", "model.mjs"},
	} {
		opts := api.BuildOptions{AbsWorkingDir: root, EntryPoints: []string{entry.dir + "/" + entry.file}, Bundle: true, Format: api.FormatESModule, Target: api.ES2022}
		if entry.dir == "components/upload" {
			opts.External = []string{"../message/model.mjs"}
		}
		js, err := bundle(opts)
		if err != nil {
			return err
		}
		if err = write(root, entry.dir+"/native_gen.mjs", []byte(generated+js)); err != nil {
			return err
		}
		types, err := os.ReadFile(filepath.Join(root, entry.dir, "interface.d.mts.in"))
		if err != nil {
			return err
		}
		if err = write(root, entry.dir+"/native_gen.d.mts", append([]byte(generated), types...)); err != nil {
			return err
		}
	}
	layouts, err := modelData(api.BuildOptions{AbsWorkingDir: root, Bundle: true}, "components/colorpicker/layout-model.mjs", "shapes")
	if err != nil {
		return err
	}
	if err = write(root, "components/colorpicker/layouts_gen.mjs", []byte(generated+"export const stateShapes = new Set("+layouts["shapes"]+");\n")); err != nil {
		return err
	}
	controls, err := modelData(api.BuildOptions{AbsWorkingDir: root, Bundle: true}, "components/colorpicker/control-model.mjs", "banks")
	if err != nil {
		return err
	}
	if err = emitGo(root, "components/colorpicker/controls_gen.go", fmt.Sprintf("package colorpicker\nconst channelControls = %q\n", controls["banks"])); err != nil {
		return err
	}
	return generatePrograms(root, deps)
}

// Day.js maintains plugin and locale state at module scope. Scope the whole
// library to a single date engine and load only the requested locale. The
// caller supplies its own civil clock without modifying globalThis.Date.
func generateCalendar(root string, deps *webdeps.Sources) error {
	locales := deps.CalendarLocales()
	if len(locales) == 0 {
		return fmt.Errorf("Day.js package has no ESM locales")
	}
	var src strings.Builder
	src.WriteString(`export {default as base} from "dayjs/esm/index.js";
`)
	for _, plugin := range strings.Fields("utc weekday localeData weekOfYear weekYear advancedFormat customParseFormat") {
		fmt.Fprintf(&src, "export {default as %s} from %q;\n", plugin, "dayjs/esm/plugin/"+plugin+"/index.js")
	}
	src.WriteString("export function loadLocale(name){switch(name){\n")
	for _, name := range locales {
		fmt.Fprintf(&src, "case %q: require(%q); return;\n", strings.TrimSuffix(name, ".js"), "dayjs/esm/locale/"+name)
	}
	src.WriteString(`default:throw Error("date engine: unsupported locale "+name)}}`)
	code, err := bundle(api.BuildOptions{
		AbsWorkingDir: root, Bundle: true, Target: api.ES2020, Format: api.FormatIIFE, GlobalName: "library",
		Plugins: []api.Plugin{deps.Plugin()},
		Stdin:   &api.StdinOptions{Contents: src.String(), Sourcefile: "calendar.js"},
	})
	if err != nil {
		return err
	}
	return write(root, "internal/dateengine/calendar_gen.mjs", []byte(generated+"export function calendarLibrary(Date){\n"+code+"\nreturn library;\n}\n"))
}
