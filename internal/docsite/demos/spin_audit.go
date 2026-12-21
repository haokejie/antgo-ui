package demos

import (
	"context"
	_ "embed"
	"encoding/json"
	"fmt"
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/spin"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/theme"
	"io"
	"regexp"
	"strings"
)

//go:embed spin-audit.json
var spinAuditJSON []byte

const spinRootName = "go:spin-indicator@1"

func SpinRegisteredIndicator(attrs templ.Attributes, _ templ.Component) templ.Component {
	attrs["class"] = "original-indicator " + fmt.Sprint(attrs["class"])
	attrs["id"] = "custom-indicator"
	return element.HTML("em")(attrs, antgo.Text("custom"))
}

type spinSlot struct {
	Kind  string          `json:"kind"`
	Value json.RawMessage `json:"value"`
}
type spinAuditInput struct {
	ID, Theme string
	Props     struct {
		Size                                                  string
		Spinning                                              *bool
		Delay                                                 int
		Percent                                               json.RawMessage
		Fullscreen                                            bool
		PrefixCls, ClassName, RootClassName, WrapperClassName string
		Style                                                 map[string]any
		AriaLive                                              string `json:"aria-live"`
		AriaBusy                                              *bool  `json:"aria-busy"`
		Role                                                  string
		DataKind                                              string `json:"data-kind"`
	}
	Children, Indicator, Description, Tip, ProviderIndicator spinSlot
	Provider                                                 struct {
		Direction, ComponentSize string
		Spin                     *struct {
			Style      map[string]any
			ClassName  string
			ClassNames map[string]string
			Styles     map[string]map[string]any
		}
	}
	Semantic, ProviderSemantic *struct {
		Classes map[string]string
		Styles  map[string]map[string]any
	}
	ThemeConfig struct {
		Token      theme.Token
		Components map[string]map[string]any
	}
}

func spinNode(s spinSlot) content.Node {
	switch s.Kind {
	case "", "undefined":
		return content.Node{}
	case "null":
		return content.Null()
	case "boolean":
		var v bool
		_ = json.Unmarshal(s.Value, &v)
		return content.Bool(v)
	case "number":
		var v float64
		_ = json.Unmarshal(s.Value, &v)
		return content.Number(v)
	case "text":
		var v string
		_ = json.Unmarshal(s.Value, &v)
		return content.Text(v)
	case "emptyFragment":
		return content.View(templ.NopComponent)
	case "box":
		return content.View(element.HTML("div")(templ.Attributes{"id": "child"}, antgo.Text("child body")))
	}
	return content.Node{}
}

var spinCamel = regexp.MustCompile(`[A-Z]`)

func spinStyle(s map[string]any) semantic.Style {
	out := semantic.Style{}
	for k, v := range s {
		key := spinCamel.ReplaceAllStringFunc(k, func(s string) string { return "-" + strings.ToLower(s) })
		switch x := v.(type) {
		case string:
			out[key] = x
		case float64:
			out[key] = fmt.Sprint(x)
			if x != 0 && key != "opacity" && key != "font-weight" && key != "z-index" && key != "line-height" {
				out[key] += "px"
			}
		}
	}
	return out
}
func spinStyles(s map[string]map[string]any) semantic.Styles {
	out := semantic.Styles{}
	for k, v := range s {
		out[k] = spinStyle(v)
	}
	return out
}
func SpinNativeAudit(id string) templ.Component {
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		inputs := map[string]json.RawMessage{}
		if err := json.Unmarshal(spinAuditJSON, &inputs); err != nil {
			return err
		}
		raw, ok := inputs[id]
		if !ok {
			return fmt.Errorf("spin audit: unknown case %q", id)
		}
		var in spinAuditInput
		if err := json.Unmarshal(raw, &in); err != nil {
			return err
		}
		p := spin.Props{ID: "native-spin-root", Size: spin.Size(in.Props.Size), Delay: in.Props.Delay, Fullscreen: in.Props.Fullscreen, PrefixCls: in.Props.PrefixCls, Class: in.Props.ClassName, RootClass: in.Props.RootClassName, WrapperClass: in.Props.WrapperClassName, Style: spinStyle(in.Props.Style), Body: spinNode(in.Children), Description: spinNode(in.Description), Tip: spinNode(in.Tip), Attrs: templ.Attributes{}}
		if in.Props.Spinning != nil {
			p.Spinning = option.Some(*in.Props.Spinning)
		}
		if len(in.Props.Percent) > 0 {
			var n float64
			if string(in.Props.Percent) == `"auto"` {
				p.AutoPercent = true
			} else if err := json.Unmarshal(in.Props.Percent, &n); err != nil {
				return err
			} else {
				p.Percent = option.Some(n)
			}
		}
		if in.Props.AriaLive != "" {
			p.Attrs["aria-live"] = in.Props.AriaLive
		}
		if in.Props.AriaBusy != nil {
			p.Attrs["aria-busy"] = fmt.Sprint(*in.Props.AriaBusy)
		}
		if in.Props.Role != "" {
			p.Attrs["role"] = in.Props.Role
		}
		if in.Props.DataKind != "" {
			p.Attrs["data-kind"] = in.Props.DataKind
		}
		if in.Semantic != nil {
			p.ClassNames = semantic.ClassNames(in.Semantic.Classes)
			p.Styles = spinStyles(in.Semantic.Styles)
		}
		rootIndicator := in.Indicator.Kind == "indicatorSpan" || in.Indicator.Kind == "indicatorFn"
		if rootIndicator {
			p.RenderIndicator = SpinRegisteredIndicator
		} else if in.Indicator.Kind == "emptyFragment" {
			p.EmptyIndicator = true
		} else {
			p.Indicator = spinNode(in.Indicator)
		}
		defaults := &config.SpinConfig{}
		if in.Provider.Spin != nil {
			d := in.Provider.Spin
			defaults.Config = semantic.Config{Class: d.ClassName, Style: spinStyle(d.Style), ClassNames: semantic.ClassNames(d.ClassNames), Styles: spinStyles(d.Styles)}
		}
		if in.ProviderSemantic != nil {
			defaults.ClassNames = semantic.ClassNames(in.ProviderSemantic.Classes)
			defaults.Styles = spinStyles(in.ProviderSemantic.Styles)
		}
		if in.ProviderIndicator.Kind == "indicatorSpan" {
			r, err := DocContentRegistry()
			if err != nil {
				return err
			}
			ref, err := r.Ref(spinRootName)
			if err != nil {
				return err
			}
			defaults.Indicator = content.Use(ref)
		}
		if in.Indicator.Kind == "indicatorSpan" || p.Indicator.IsNullish() && in.ProviderIndicator.Kind == "indicatorSpan" {
			p.IndicatorStyle = semantic.Style{"color": "red", "font-size": "24px"}
		}
		if in.Indicator.Kind == "indicatorFn" {
			p.RenderIndicator = func(attrs templ.Attributes, _ templ.Component) templ.Component {
				v := attrs["percent"]
				attrs["data-percent"] = v
				delete(attrs, "percent")
				attrs["id"] = "custom-indicator"
				return element.HTML("em")(attrs, antgo.Text(fmt.Sprint(v)))
			}
		}
		t := theme.Config{CSSVar: &theme.CSSVar{Key: "native-spin"}, Token: in.ThemeConfig.Token, Components: map[string]theme.Component{}}
		if in.Theme == "dark" {
			t.Algorithm = []theme.Algorithm{theme.DarkAlgorithm}
		} else if in.Theme == "compact" {
			t.Algorithm = []theme.Algorithm{theme.CompactAlgorithm}
		}
		for name, v := range in.ThemeConfig.Components {
			t.Components[name] = theme.Component{Token: theme.Token(v)}
		}
		return element.HTML("div")(templ.Attributes{"id": "spin-audit-host"}, config.Provider(config.Props{ID: "spin-audit-scope", Theme: &t, Direction: config.Direction(in.Provider.Direction), ComponentSize: config.Middle, Spin: defaults}, spin.New(p))).Render(ctx, w)
	})
}
