package codegen

import (
	"fmt"
	"path"
	"strconv"
	"strings"

	"github.com/evanw/esbuild/pkg/api"

	"github.com/haokejie/antgo-ui/internal/webdeps"
)

// These are the entry points shared by the browser and the server-side evaluators.
type program struct {
	output, global, entry, stdin, sourcefile string
	production, es2022, neutral              bool
}

var programs = []program{
	{output: "internal/inputeval/program_gen.go", global: "AntgoCount", sourcefile: "antgo-count-ssr.ts", stdin: "export { countSSR } from \"./internal/browser/shared/input-count.ts\"; export { otpSSR } from \"./internal/browser/shared/input-otp-value.ts\"; export { prepareFormControl } from \"./components/form/custom-control.ts\";"},
	{output: "internal/selecteval/program_gen.go", global: "AntgoSelectSearch", sourcefile: "antgo-select-search-ssr.ts", stdin: "export { searchSSR } from \"./components/selectbox/search.ts\"; export { prepareSSR } from \"./components/selectbox/ssr.ts\"; export { suffixSSR } from \"./components/selectbox/suffix.ts\";"},
	{output: "internal/stepseval/program_gen.go", global: "AntgoSteps", sourcefile: "antgo-steps-ssr.ts", stdin: "export {plan} from \"./components/steps/logic.ts\";"},
	{output: "internal/splittereval/program_gen.go", global: "AntgoSplitter", sourcefile: "antgo-splitter-ssr.ts", stdin: "export {prepareSSR} from \"./components/splitter/logic.ts\";"},
	{output: "components/inputnumber/program_gen.go", global: "AntgoInputNumber", entry: "components/inputnumber/logic.ts"},
	{output: "components/upload/program_gen.go", global: "AntgoUpload", entry: "components/upload/ssr.ts"},
	{output: "components/app/program_gen.go", global: "AntgoApp", entry: "components/app/ssr.ts"},
	{output: "components/modal/method_program_gen.go", global: "AntgoModalMethod", entry: "components/modal/method-ssr.ts"},
	{output: "components/slider/program_gen.go", global: "AntgoSlider", entry: "components/slider/logic.ts"},
	{output: "components/tree/program_gen.go", global: "AntgoTree", entry: "components/tree/ssr.ts", production: true},
	{output: "components/treeselect/program_gen.go", global: "AntgoTreeSelect", entry: "components/treeselect/logic.ts"},
	{output: "components/list/program_gen.go", global: "AntgoList", entry: "components/list/logic.ts", production: true},
	{output: "components/masonry/program_gen.go", global: "AntgoMasonry", entry: "components/masonry/logic.ts", production: true},
	{output: "components/typography/program_gen.go", global: "AntgoTypography", entry: "components/typography/logic.ts", production: true},
	{output: "components/image/program_gen.go", global: "AntgoImage", entry: "components/image/logic.ts", neutral: true},
	{output: "components/notification/program_gen.go", global: "AntgoNotification", entry: "components/notification/ssr.ts"},
	{output: "components/message/program_gen.go", global: "AntgoMessage", entry: "components/message/ssr.ts"},
	{output: "components/transfer/program_gen.go", global: "AntgoTransfer", entry: "components/transfer/logic.ts"},
	{output: "components/mentions/program_gen.go", global: "AntgoMentions", entry: "components/mentions/logic.ts"},
	{output: "components/carousel/program_gen.go", global: "AntgoCarousel", entry: "components/carousel/logic.ts"},
	{output: "components/tour/program_gen.go", global: "AntgoTour", entry: "components/tour/logic.ts"},
	{output: "internal/datevalue/program_gen.go", global: "AntgoDateValue", entry: "internal/datevalue/source.ts", es2022: true},
	{output: "internal/dateengine/program_gen.go", global: "AntgoDateEngine", entry: "internal/dateengine/source.ts", es2022: true},
	{output: "components/calendar/program_gen.go", global: "AntgoCalendar", entry: "components/calendar/logic.ts"},
	{output: "components/datepicker/program_gen.go", global: "AntgoDatePicker", entry: "components/datepicker/logic.ts"},
	{output: "components/table/program_gen.go", global: "AntgoTable", entry: "components/table/logic.ts"},
	{output: "internal/colorengine/program_gen.go", global: "AntgoColorEngine", entry: "internal/colorengine/native_gen.mjs"},
	{output: "components/colorpicker/program_gen.go", global: "AntgoColorPicker", entry: "components/colorpicker/logic.ts"},
	{output: "components/listy/program_gen.go", global: "AntgoListy", entry: "components/listy/logic.ts"},
	{output: "components/cascader/program_gen.go", global: "AntgoCascader", entry: "components/cascader/logic.ts"},
	{output: "internal/qrcodeeval/program_gen.go", global: "AntgoQRCode", sourcefile: "antgo-qrcode-ssr.ts", stdin: "export {plan} from \"./components/qrcode/logic.ts\";"},
}

func bundle(opts api.BuildOptions) (string, error) {
	r := api.Build(opts)
	if len(r.Errors) != 0 {
		return "", fmt.Errorf("esbuild: %s", strings.Join(api.FormatMessages(r.Errors, api.FormatMessagesOptions{Kind: api.ErrorMessage}), "\n"))
	}
	if len(r.OutputFiles) != 1 {
		return "", fmt.Errorf("expected one bundle, got %d", len(r.OutputFiles))
	}
	return string(r.OutputFiles[0].Contents), nil
}

func generatePrograms(root string, deps *webdeps.Sources) error {
	for _, s := range programs {
		opt := api.BuildOptions{AbsWorkingDir: root, Plugins: []api.Plugin{deps.Plugin()}, Bundle: true, Format: api.FormatIIFE, GlobalName: s.global, Target: api.ES2020, MinifyIdentifiers: !s.neutral, MinifySyntax: !s.neutral, MinifyWhitespace: !s.neutral, LegalComments: api.LegalCommentsInline}
		if s.neutral {
			opt.Platform = api.PlatformNeutral
			opt.LegalComments = api.LegalCommentsDefault
		}
		if s.es2022 {
			opt.Target = api.ES2022
		}
		if s.production {
			opt.Define = map[string]string{"process.env.NODE_ENV": `"production"`}
		}
		if s.entry != "" {
			opt.EntryPoints = []string{s.entry}
		} else {
			opt.Stdin = &api.StdinOptions{Contents: s.stdin, Sourcefile: s.sourcefile, ResolveDir: root}
		}
		js, err := bundle(opt)
		if err != nil {
			return fmt.Errorf("%s: %w", s.output, err)
		}
		name := "program"
		if path.Base(s.output) == "method_program_gen.go" {
			name = "methodProgram"
		}
		code := fmt.Sprintf("// Code generated by go tool antgo generate. DO NOT EDIT.\npackage %s\n\nconst %s = %s\n", path.Base(path.Dir(s.output)), name, strconv.Quote(js))
		if err = write(root, s.output, []byte(code)); err != nil {
			return err
		}
	}
	return nil
}
