package demos

import (
	"bytes"
	"context"
	_ "embed"
	"encoding/json"
	"fmt"
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/progress"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/internal/themeengine"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/theme"
	"io"
	"math"
)

// Input descriptors contain no expected output; native observations live in tests/conformance.
//
//go:embed progress-audit.json
var progressAuditJSON []byte

type progressAuditInput struct {
	Props                      map[string]json.RawMessage
	Theme, Direction, Rounding string
	RoundingConstant           float64
	StrokeColorEntries         [][2]string
	Format                     *struct {
		Kind  string
		Value json.RawMessage
		Props map[string]json.RawMessage
	}
	SemanticCallback, ChildrenProbe, ReferenceOnly bool
	Provider, LocalProvider                        map[string]json.RawMessage
	ThemeConfig                                    json.RawMessage
	Host                                           map[string]any
}

func progressAuditProps(m map[string]json.RawMessage, id string) progress.Props {
	p := progress.Props{ID: id, Type: progress.Type(tooltipGet[string](m, "type")), Percent: tooltipOpt[float64](m, "percent"), Status: progress.Status(tooltipGet[string](m, "status")), ShowInfo: tooltipOpt[bool](m, "showInfo"), StrokeWidth: tooltipOpt[float64](m, "strokeWidth"), Width: tooltipOpt[float64](m, "width"), GapDegree: tooltipOpt[float64](m, "gapDegree"), StrokeLinecap: tooltipGet[string](m, "strokeLinecap"), GapPlacement: tooltipGet[string](m, "gapPlacement"), GapPosition: tooltipOpt[string](m, "gapPosition"), RailColor: tooltipOpt[string](m, "railColor"), TrailColor: tooltipOpt[string](m, "trailColor"), Class: tooltipGet[string](m, "className"), RootClass: tooltipGet[string](m, "rootClassName"), PrefixCls: tooltipGet[string](m, "prefixCls"), Style: spinStyle(tooltipGet[map[string]any](m, "style")), Styles: spinStyles(tooltipGet[map[string]map[string]any](m, "styles")), ClassNames: semantic.ClassNames(tooltipGet[map[string]string](m, "classNames")), Attrs: templ.Attributes{}}
	for k, v := range m {
		if k == "role" || len(k) > 5 && (k[:5] == "aria-" || k[:5] == "data-") {
			var x any
			if e := json.Unmarshal(v, &x); e != nil {
				panic(e)
			}
			p.Attrs[k] = fmt.Sprint(x)
		}
	}
	if raw, ok := m["percentPosition"]; ok {
		if e := json.Unmarshal(raw, &p.PercentPosition); e != nil {
			panic(e)
		}
	}
	if raw, ok := m["success"]; ok {
		var s map[string]json.RawMessage
		if e := json.Unmarshal(raw, &s); e != nil {
			panic(e)
		}
		p.Success = &progress.SuccessOptions{StrokeColor: tooltipGet[string](s, "strokeColor")}
		if v, ok := s["percent"]; ok {
			if string(v) == "null" {
				p.Success.Percent = option.Some(float64(0))
			} else {
				p.Success.Percent = tooltipOpt[float64](s, "percent")
			}
		}
	}
	if raw, ok := m["size"]; ok {
		var s any
		if e := json.Unmarshal(raw, &s); e != nil {
			panic(e)
		}
		if x, ok := s.(map[string]any); ok {
			b := progress.SizeBox{}
			if w, ok := x["width"].(float64); ok {
				b.Width = option.Some(w)
			}
			if h, ok := x["height"].(float64); ok {
				b.Height = option.Some(h)
			}
			p.Size = b
		} else {
			p.Size = s
		}
	}
	if raw, ok := m["steps"]; ok {
		if len(raw) > 0 && raw[0] == '{' {
			var s struct {
				Count float64
				Gap   *float64
			}
			if e := json.Unmarshal(raw, &s); e != nil {
				panic(e)
			}
			p.StepOptions = &progress.StepOptions{Count: s.Count}
			if s.Gap != nil {
				p.StepOptions.Gap = option.Some(*s.Gap)
			}
		} else {
			p.Steps = tooltipOpt[float64](m, "steps")
		}
	}
	if raw, ok := m["strokeColor"]; ok {
		if len(raw) > 0 && raw[0] == '{' {
			var pairs progress.Gradient
			d := json.NewDecoder(bytes.NewReader(raw))
			d.Token()
			for d.More() {
				k, e := d.Token()
				if e != nil {
					panic(e)
				}
				var v string
				if e = d.Decode(&v); e != nil {
					panic(e)
				}
				pairs = append(pairs, progress.ColorStop{Position: k.(string), Color: v})
			}
			p.StrokeColor = pairs
		} else {
			var s any
			if e := json.Unmarshal(raw, &s); e != nil {
				panic(e)
			}
			if a, ok := s.([]any); ok {
				colors := []string{}
				for _, v := range a {
					colors = append(colors, v.(string))
				}
				p.StrokeColor = colors
			} else {
				p.StrokeColor = s
			}
		}
	}
	return p
}
func progressAuditProvider(m map[string]json.RawMessage) config.Props {
	p := config.Props{PrefixCls: tooltipGet[string](m, "prefixCls"), IconPrefixCls: tooltipGet[string](m, "iconPrefixCls"), Direction: config.Direction(tooltipGet[string](m, "direction")), ComponentSize: config.Size(tooltipGet[string](m, "componentSize"))}
	if raw, ok := m["progress"]; ok {
		var s map[string]json.RawMessage
		if e := json.Unmarshal(raw, &s); e != nil {
			panic(e)
		}
		p.Progress = &semantic.Config{Class: tooltipGet[string](s, "className"), Style: spinStyle(tooltipGet[map[string]any](s, "style")), ClassNames: semantic.ClassNames(tooltipGet[map[string]string](s, "classNames")), Styles: spinStyles(tooltipGet[map[string]map[string]any](s, "styles"))}
	}
	if raw, ok := m["theme"]; ok {
		p.Theme = progressAuditTheme(raw, "")
	}
	return p
}
func progressAuditTheme(raw json.RawMessage, algorithm string) *theme.Config {
	var cfg struct {
		Token      theme.Token
		Components map[string]map[string]json.RawMessage
		Inherit    *bool
		CSSVar     *struct {
			Prefix *string
			Key    string
		}
	}
	if len(raw) > 0 {
		if e := json.Unmarshal(raw, &cfg); e != nil {
			panic(e)
		}
	}
	p := &theme.Config{Token: cfg.Token, Components: map[string]theme.Component{}}
	if cfg.CSSVar != nil {
		p.CSSVar = &theme.CSSVar{Key: cfg.CSSVar.Key}
		if cfg.CSSVar.Prefix != nil {
			p.CSSVar.Prefix = option.Some(*cfg.CSSVar.Prefix)
		}
	}
	if cfg.Inherit != nil {
		p.Inherit = option.Some(*cfg.Inherit)
	}
	switch algorithm {
	case "", "default":
	case "dark":
		p.Algorithm = []theme.Algorithm{theme.DarkAlgorithm}
	case "compact":
		p.Algorithm = []theme.Algorithm{theme.CompactAlgorithm}
	default:
		panic("progress audit: algorithm " + algorithm)
	}
	for name, m := range cfg.Components {
		c := theme.Component{Token: theme.Token{}}
		for k, v := range m {
			if k == "algorithm" {
				if string(v) == "true" {
					c.Algorithm = option.Some(true)
				} else if string(v) == "false" {
					c.Algorithm = option.Some(false)
				} else {
					var a []string
					if e := json.Unmarshal(v, &a); e != nil {
						panic(e)
					}
					for _, n := range a {
						if n == "dark" {
							c.Algorithms = append(c.Algorithms, theme.DarkAlgorithm)
						} else if n == "compact" {
							c.Algorithms = append(c.Algorithms, theme.CompactAlgorithm)
						} else {
							c.Algorithms = append(c.Algorithms, theme.DefaultAlgorithm)
						}
					}
				}
				continue
			}
			var x any
			if e := json.Unmarshal(v, &x); e != nil {
				panic(e)
			}
			c.Token[k] = x
		}
		p.Components[name] = c
	}
	return p
}
func ProgressAuditComponent(raw json.RawMessage) (templ.Component, error) {
	var in progressAuditInput
	if e := json.Unmarshal(raw, &in); e != nil {
		return nil, e
	}
	if in.ReferenceOnly {
		return nil, fmt.Errorf("progress audit: raw JavaScript reference-only input")
	}
	p := progressAuditProps(in.Props, "native-progress-root")
	if in.StrokeColorEntries != nil {
		g := progress.Gradient{}
		for _, row := range in.StrokeColorEntries {
			g = append(g, progress.ColorStop{Position: row[0], Color: row[1]})
		}
		p.StrokeColor = g
	}
	switch in.Rounding {
	case "":
	case "floor":
		p.Rounding = math.Floor
	case "ceil":
		p.Rounding = math.Ceil
	case "round":
		p.Rounding = math.Round
	case "trunc":
		p.Rounding = math.Trunc
	case "identity":
		p.Rounding = func(v float64) float64 { return v }
	case "constant":
		p.Rounding = func(float64) float64 { return in.RoundingConstant }
	default:
		return nil, fmt.Errorf("progress audit rounding")
	}
	if in.Format != nil {
		f := *in.Format
		p.Format = func(percent, success float64) content.Node {
			switch f.Kind {
			case "string":
				var s string
				if len(f.Value) > 0 {
					json.Unmarshal(f.Value, &s)
				} else {
					s = "完成"
				}
				return content.Text(s)
			case "number":
				var n float64
				json.Unmarshal(f.Value, &n)
				return content.Number(n)
			case "false":
				return content.Bool(false)
			case "true":
				return content.Bool(true)
			case "null":
				return content.Null()
			case "empty-string":
				return content.Text("")
			case "empty-fragment":
				return content.View(templ.NopComponent)
			case "fragment":
				return content.View(antgo.Group(antgo.Text("前"), element.HTML("b")(templ.Attributes{"data-format": "fragment"}, antgo.Text("后"))))
			case "svg":
				return content.View(progressAuditSVG())
			case "params":
				return content.Text(fmt.Sprintf(`{"percent":%s,"successPercent":%s}`, themeengine.NumberString(percent), themeengine.NumberString(success)))
			case "nested":
				return content.View(progress.New(progressAuditProps(f.Props, "native-progress-inner")))
			default:
				panic("progress audit format " + f.Kind)
			}
		}
	}
	if in.SemanticCallback {
		p.ResolveSemantic = func(semantic.Info) semantic.Slots {
			return semantic.Slots{ClassNames: semantic.ClassNames{"root": "callback-root", "body": "callback-body"}, Styles: semantic.Styles{"root": {"color": "#123456"}}}
		}
	}
	child := templ.NopComponent
	if in.ChildrenProbe {
		child = templ.ComponentFunc(func(context.Context, io.Writer) error { return fmt.Errorf("Progress must ignore children") })
	}
	var node templ.Component = progress.New(p, child)
	if in.LocalProvider != nil {
		node = config.Provider(progressAuditProvider(in.LocalProvider), node)
	}
	provider := progressAuditProvider(in.Provider)
	provider.Theme = progressAuditTheme(in.ThemeConfig, in.Theme)
	if provider.Theme.CSSVar == nil {
		provider.Theme.CSSVar = &theme.CSSVar{Key: "native-progress-scope"}
	}
	if in.Direction != "" {
		provider.Direction = config.Direction(in.Direction)
	}
	node = config.Provider(provider, node)
	host := semantic.Style{"width": "600px", "max-width": "none", "flex-shrink": "0", "font-family": "Courier", "font-size": "27px", "line-height": "2", "color": "rgb(1,2,3)"}
	for k, v := range spinStyle(in.Host) {
		host[k] = v
	}
	return tooltipAuditStyled("progress-native-host-style", host, element.HTML("div"), templ.Attributes{"id": "native-progress-host", "lang": "en"}, node), nil
}
func ProgressNativeAudit(id string) templ.Component {
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		var v map[string]json.RawMessage
		if e := json.Unmarshal(progressAuditJSON, &v); e != nil {
			return e
		}
		raw, ok := v[id]
		if !ok {
			return fmt.Errorf("progress audit: unknown %s", id)
		}
		n, e := ProgressAuditComponent(raw)
		if e != nil {
			return e
		}
		return n.Render(ctx, w)
	})
}
