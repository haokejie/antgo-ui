package upload

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/components/progress"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/internal/configuration"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/render"
	"github.com/haokejie/antgo-ui/internal/semanticstyles"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
	"github.com/haokejie/antgo-ui/theme"
	htmlnode "golang.org/x/net/html"
	"io"
	"math"
	"strings"
	"testing"
)

func uploadProgressConfig(t *testing.T, body, id string) protocol.ProgressConfig {
	t.Helper()
	doc, err := htmlnode.Parse(strings.NewReader(body))
	if err != nil {
		t.Fatal(err)
	}
	node := findHTML(doc, "id", id)
	if node == nil {
		t.Fatal("missing actual Progress", id)
	}
	wire, err := protocol.Decode[protocol.ProgressConfig]("ProgressConfig", []byte(htmlAttribute(node, "data-antgo-props")))
	if err != nil {
		t.Fatal(err)
	}
	return wire
}

func TestUploadProgressStaticPropsUseRealProgressAndSnapshot(t *testing.T) {
	success := state.New("upload-success", float64(13))
	p := progress.Props{PrefixCls: "own-progress", Class: "declared-class", RootClass: "declared-root", Percent: option.Some(float64(23)), Type: progress.Line, ShowInfo: option.Some(true),
		Size: progress.SizePair{Width: "80%", Height: option.Some(float64(6))}, StrokeWidth: option.Some(float64(4)), StrokeLinecap: "butt", StrokeColor: progress.Gradient{{Position: "100%", Color: "red"}, {Position: "0%", Color: "blue"}}, RailColor: option.Some("gray"), TrailColor: option.Some("silver"), Width: option.Some(float64(92)), GapDegree: option.Some(float64(77)), GapPlacement: "end", GapPosition: option.Some("right"), Success: &progress.SuccessOptions{Bind: state.Bind(success), StrokeColor: "green"}, PercentPosition: progress.PercentPosition{Align: "center", Type: "inner"}, FormatTemplate: option.Some("{percent}/{successPercent}"), RoundingMode: progress.Floor,
		Attrs: templ.Attributes{"aria-label": "declared-meter"}, ClassNames: semantic.ClassNames{"root": "declared-semantic"}, Styles: semantic.Styles{"track": {"opacity": ".7"}}, Style: semantic.Style{"margin-top": "3px"}}
	c := New(Props{ID: "progress-static", Progress: &p})
	p.Class = "changed"
	p.Attrs["aria-label"] = "changed"
	p.ClassNames["root"] = "changed"
	p.Styles["track"]["opacity"] = ".1"
	p.Success.StrokeColor = "changed"
	p.StrokeColor.(progress.Gradient)[0].Color = "changed"
	body, scope, err := renderUpload(t, c)
	if err != nil {
		t.Fatal(err)
	}
	wire := uploadProgressConfig(t, body, "progress-static-prototype-progress")
	v := wire.Parameters
	if v.Percent != 23 || v.Type != "line" || v.Linecap != "butt" || v.SizeKind != "pair" || v.SizeWidthText != "80%" || v.SizeHeight != 6 || v.StrokeWidth != 4 || v.RailColor != "gray" || v.LegacyWidth != 92 || v.GapDegree != 77 || v.GapPlacement != "end" || v.InfoAlign != "center" || v.InfoPosition != "inner" || !v.HasSuccess || v.SuccessPercent != 13 || v.SuccessColor != "green" || v.Rounding != "floor" {
		t.Fatal("native child lost Progress data", v)
	}
	if len(v.Stops) != 2 || v.Stops[0].Color != "red" || v.Stops[0].Key != "100%" || wire.FormatTemplate == nil || *wire.FormatTemplate != "{percent}/{successPercent}" || wire.SuccessBinding == nil || wire.SuccessBinding.Model != "upload-success" || !strings.Contains(body, "declared-class declared-root") || !strings.Contains(body, "declared-meter") || wire.Semantics[0].ClassNames["root"] != "declared-semantic" {
		t.Fatal("typed Progress shape or immutable declaration was lost", wire)
	}
	if len(scope.Models()) != 1 {
		t.Fatal("Progress created another fileList/percent model")
	}
	for _, style := range wire.Semantics[0].Styles {
		if style.Part == "track" && style.Properties["opacity"] != ".7" {
			t.Fatal("nested semantic map was not frozen")
		}
	}
	steps := progress.Props{StepOptions: &progress.StepOptions{Count: 7, Gap: option.Some(float64(3))}, StrokeColor: []string{"red", "blue"}, RoundingMode: progress.Ceil, Type: progress.Circle, Percent: option.Some(float64(42))}
	body, _, err = renderUpload(t, New(Props{ID: "progress-steps", Progress: &steps}))
	if err != nil {
		t.Fatal(err)
	}
	v = uploadProgressConfig(t, body, "progress-steps-prototype-progress").Parameters
	if v.Type != "circle" || v.Percent != 42 || v.StepsKind != "object" || v.StepsCount != 7 || v.StepsGap != 3 || len(v.Colors) != 2 {
		t.Fatal("runtime Type/Percent spread or step shape changed", v)
	}
}

func TestUploadProgressRendererSkipsPrototypeAndResolvesActualInputs(t *testing.T) {
	formats, roundings, semantics, renders := 0, 0, 0, 0
	p := progress.Props{ShowInfo: option.Some(true), Steps: option.Some(float64(7)), Success: &progress.SuccessOptions{Percent: option.Some(float64(10))},
		Rounding: func(v float64) float64 { roundings++; return math.Floor(v) + 1 },
		ResolveSemantic: func(info semantic.Info) semantic.Slots {
			semantics++
			v := info.Props.(progress.Props)
			return semantic.Slots{ClassNames: semantic.ClassNames{"root": fmt.Sprintf("percent-%.1f", v.Percent.Or(0))}}
		},
		Format: func(p, s float64) content.Node {
			formats++
			return content.View(templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
				renders++
				role, ok := ContentRole(ctx)
				if !ok || role.Part != "progressFormat" {
					return fmt.Errorf("missing Progress content role")
				}
				_, err := io.WriteString(w, fmt.Sprintf("%.1f/%.1f", p, s))
				if err != nil {
					return err
				}
				return input.New(input.Props{ID: role.PhysicalOwner + "-input", Bind: state.Bind(state.New(role.PhysicalOwner+"-model", "draft"))}).Render(ctx, w)
			}))
		}}
	if _, _, err := renderUpload(t, New(Props{ID: "implicit-progress", Progress: &p})); err == nil || !strings.Contains(err.Error(), "NewRenderer") {
		t.Fatal("Go callbacks accepted without an explicit source", err)
	}
	r, err := NewRenderer("/progress-renderer", Props{ID: "progress-callback", Progress: &p}, RendererConfig{Version: "v1"})
	if err != nil {
		t.Fatal(err)
	}
	body, _, err := renderUpload(t, r.Upload())
	if err != nil {
		t.Fatal(err)
	}
	if formats+roundings+semantics+renders != 0 {
		t.Fatal("an inert prototype executed Go callbacks")
	}
	if wire := uploadConfig(t, body); wire.Renderer == nil || !wire.Renderer.Progress {
		t.Fatal("Renderer did not declare derived Progress capability")
	}
	params := uploadProgressConfig(t, body, "progress-callback-prototype-progress").Parameters
	params.Percent = 31.4
	params.SuccessPercent = 18
	params.HasSuccess = true
	file, err := NewFile(FileInfo{UID: "current", Name: "current.txt", Percent: option.Some(float64(31.4)), Status: option.Some(Uploading)})
	if err != nil {
		t.Fatal(err)
	}
	ctx := render.WithScope(t.Context(), render.NewScope())
	ctx, _, err = configuration.Initialize(ctx, theme.Config{}, protocol.ConfigSpec{})
	if err != nil {
		t.Fatal(err)
	}
	ctx = render.WithApplication(ctx, render.Application{FragmentThemes: configuration.FragmentThemes})
	raw, err := (renderContentAction{props: r.props, request: "current-query", files: []File{file}, listType: Text, progress: []progressInput{{UID: "current", Parameters: params}}}).JSON(ctx)
	if err != nil {
		t.Fatal(err)
	}
	command, err := protocol.Decode[protocol.Command]("Command", raw)
	if err != nil {
		t.Fatal(err)
	}
	result, err := protocol.Decode[protocol.UploadRender]("UploadRender", command.Data)
	if err != nil {
		t.Fatal(err)
	}
	if formats != 1 || roundings != 1 || semantics != 1 || renders != 1 || result.Progress == nil || len(*result.Progress) != 1 {
		t.Fatal("actual input was sampled, duplicated or omitted", formats, roundings, semantics, renders)
	}
	derived := (*result.Progress)[0]
	if derived.Parameters.CustomRounded != 3 || derived.Parameters.Percent != 31.4 || derived.Parameters.SuccessPercent != 18 || derived.Semantics.ClassNames["root"] != "percent-31.4" || len(result.Contents) != 1 || result.Contents[0].Role != "progressFormat" || result.Contents[0].Prepared == nil || !strings.Contains(result.Contents[0].Prepared.Html, "31.4/18.0") {
		t.Fatal("derived state or real Go content was not returned", derived, result.Contents)
	}
	// The original Progress gates callbacks: no format while showInfo=false,
	// and no custom rounding for a circle even if steps are present.
	params.Type = "circle"
	params.ShowInfo = false
	_, plans, calls, err := resolveProgress(ctx, r.props, []File{file}, []progressInput{{UID: "current", Parameters: params}})
	if err != nil {
		t.Fatal(err)
	}
	if formats != 1 || roundings != 1 || semantics != 2 || len(calls) != 0 || len(plans) != 1 {
		t.Fatal("Progress callback gates diverged from the real component")
	}
}

func TestUploadProgressRejectsSeparatePercentOwnerAndMalformedInputs(t *testing.T) {
	value := state.New("separate-percent", float64(5))
	if _, _, err := renderUpload(t, New(Props{ID: "invalid-progress-owner", Progress: &progress.Props{Bind: state.Bind(value)}})); err == nil {
		t.Fatal("a second percent owner was accepted")
	}
	for _, fields := range []map[string]any{{"progress": nil}, {"progress": "invalid"}} {
		v, err := encodeValue(fields)
		if err != nil {
			t.Fatal(err)
		}
		if _, err = readProgressInputs(v); err == nil {
			t.Fatal("invalid Progress input array accepted")
		}
	}
	r, err := NewRenderer("/progress-bad-input", Props{ID: "progress-bad-input", Progress: &progress.Props{Rounding: math.Floor}}, RendererConfig{Version: "v1"})
	if err != nil {
		t.Fatal(err)
	}
	body, _, err := renderUpload(t, r.Upload())
	if err != nil {
		t.Fatal(err)
	}
	params := uploadProgressConfig(t, body, "progress-bad-input-prototype-progress").Parameters
	ctx := render.WithScope(t.Context(), render.NewScope())
	ctx, _, err = configuration.Initialize(ctx, theme.Config{}, protocol.ConfigSpec{})
	if err != nil {
		t.Fatal(err)
	}
	if _, _, _, err = resolveProgress(ctx, r.props, nil, []progressInput{{UID: "missing", Parameters: params}}); err == nil {
		t.Fatal("a Progress input without a current File was accepted")
	}
	// The descriptor is ordinary protocol data, not an embedded computed wrapper.
	encoded, err := json.Marshal(progressInput{UID: "current", Parameters: params})
	if err != nil || bytes.Contains(encoded, []byte(`"kind":"object"`)) {
		t.Fatal("Progress inputs were double-encoded")
	}
}

func TestUploadProgressProviderResolverUsesActualParentInput(t *testing.T) {
	calls := 0
	registry, err := semantic.NewRegistry(semantic.Definition{Name: "go:upload-progress@1", Component: "Progress", Resolve: func(info semantic.Info) semantic.Slots {
		calls++
		p := info.Props.(progress.Props)
		return semantic.Slots{ClassNames: semantic.ClassNames{"indicator": fmt.Sprintf("provider-%.1f", p.Percent.Or(0))}}
	}})
	if err != nil {
		t.Fatal(err)
	}
	ref, err := registry.Ref("go:upload-progress@1")
	if err != nil {
		t.Fatal(err)
	}
	r, err := NewRenderer("/provider-progress", Props{ID: "provider-progress", Progress: &progress.Props{ShowInfo: option.Some(true)}}, RendererConfig{Version: "v1"})
	if err != nil {
		t.Fatal(err)
	}
	var actual context.Context
	provider := config.Provider(config.Props{Progress: &semantic.Config{Resolve: ref}}, templ.ComponentFunc(func(ctx context.Context, w io.Writer) error { actual = ctx; return r.Upload().Render(ctx, w) }))
	body, _, err := renderUpload(t, templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		return provider.Render(semanticstyles.WithRegistry(ctx, registry), w)
	}))
	if err != nil {
		t.Fatal(err)
	}
	if calls != 0 || actual == nil {
		t.Fatal("Provider callback was executed by an inert prototype")
	}
	if c := uploadConfig(t, body); c.Renderer == nil || !c.Renderer.Progress {
		t.Fatal("Provider resolver was not routed through Renderer")
	}
	params := uploadProgressConfig(t, body, "provider-progress-prototype-progress").Parameters
	params.Percent = 68.6
	file, err := NewFile(FileInfo{UID: "current", Name: "current.txt"})
	if err != nil {
		t.Fatal(err)
	}
	_, plans, _, err := resolveProgress(actual, r.props, []File{file}, []progressInput{{UID: "current", Parameters: params}})
	if err != nil {
		t.Fatal(err)
	}
	if calls != 1 || len(plans) != 1 || plans[0].Semantics.ClassNames["indicator"] != "provider-68.6" {
		t.Fatal("Provider callback received a sampled or stale percent")
	}
}
