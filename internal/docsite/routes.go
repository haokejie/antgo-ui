// Package docsite composes public APIs; the component library never imports it.
package docsite

import (
	"context"
	"crypto/rand"
	"embed"
	"encoding/json"
	"fmt"
	"github.com/haokejie/antgo-ui/components/affix"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/card"
	"github.com/haokejie/antgo-ui/components/checkbox"
	"github.com/haokejie/antgo-ui/components/form"
	"github.com/haokejie/antgo-ui/components/grid"
	"github.com/haokejie/antgo-ui/components/input"
	layoutcomponent "github.com/haokejie/antgo-ui/components/layout"
	"github.com/haokejie/antgo-ui/components/message"
	"github.com/haokejie/antgo-ui/components/modal"
	"github.com/haokejie/antgo-ui/components/notification"
	"github.com/haokejie/antgo-ui/components/radio"
	"github.com/haokejie/antgo-ui/components/tabs"
	"github.com/haokejie/antgo-ui/config"
	contentnode "github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/locale"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/state"
	"github.com/haokejie/antgo-ui/theme"
	"github.com/haokejie/antgo-ui/value"
	"net/http"
	"strings"

	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/internal/docsite/demos"
)

//go:embed static/* content/catalog.json content/reference_gen.json demos/buttondemo/*.go
var content embed.FS

func AppOptions() (antgo.Options, error) {
	registry, err := demos.ThemeRegistry()
	if err != nil {
		return antgo.Options{}, err
	}
	semantics, err := demos.SwitchSemanticRegistry()
	if err != nil {
		return antgo.Options{}, err
	}
	contents, err := demos.DocContentRegistry()
	return antgo.Options{Algorithms: registry, Semantics: semantics, Contents: contents, ThemeEndpoint: "/actions/theme-compute"}, err
}

type quickCheck struct {
	File  string `json:"file"`
	Title string `json:"title"`
}

type component struct {
	Proof        string      `json:"proof"`
	Quick        *quickCheck `json:"quickCheck"`
	BrowserTests []string    `json:"browserTests"`
	Review       string      `json:"review"`
	Source       string      `json:"source"`
	Upstream     string      `json:"upstream"`
	Package      string      `json:"package"`
	Status       string      `json:"status"`
	APIRows      []string    `json:"upstreamAPIRows"`
	Gaps         []string    `json:"gaps"`
}
type catalog struct {
	ButtonTokens []apiField      `json:"-"`
	QuickBuild   string          `json:"quickBuild"`
	Components   []component     `json:"components"`
	Coverage     coverageSummary `json:"-"`
}

func New(app *antgo.App, devScript string) (http.Handler, error) {
	data, err := content.ReadFile("content/catalog.json")
	if err != nil {
		return nil, err
	}
	var c catalog
	if err = json.Unmarshal(data, &c); err != nil {
		return nil, err
	}
	c.ButtonTokens, err = buttonTokens()
	if err != nil {
		return nil, err
	}
	c.Coverage, err = summarizeCoverage(c.Components)
	if err != nil {
		return nil, err
	}
	contents, err := demos.DocContentRegistry()
	if err != nil {
		return nil, err
	}
	emptyRef, err := contents.Ref(demos.EmptyContentName)
	if err != nil {
		return nil, err
	}
	mux := http.NewServeMux()
	showcases, err := loadShowcases(mux, app)
	if err != nil {
		return nil, err
	}
	registerImageFixtures(mux)
	if err = registerSelectDataMapping(app, mux); err != nil {
		return nil, err
	}
	mux.Handle(app.AssetPrefix(), app.Assets())
	if app.ThemeEndpoint() != "" {
		mux.Handle(app.ThemeEndpoint(), app.ThemeHandler())
	}
	registry, err := demos.ThemeRegistry()
	if err != nil {
		return nil, err
	}
	preset, err := registry.Resolve(theme.Config{Algorithm: []theme.Algorithm{demos.BrandAlgorithm}, Token: theme.Token{"colorPrimary": "#138752", "borderRadius": 0}}, nil)
	if err != nil {
		return nil, err
	}
	save, err := event.NewEndpoint[button.Click]("/actions/runtime", func(_ context.Context, _ button.Click) (event.Result, error) {
		reply := state.New(demos.ReplyModel, "")
		return event.Result{Commands: []event.Command{event.Send(state.Set(reply, "Go 端点已响应")), event.Send(message.NewRef(demos.RuntimeMessageHolderID).Success("服务端事件成功"))}}, nil
	})
	if err != nil {
		return nil, err
	}
	echo, err := event.NewEndpoint[input.Change]("/actions/echo", func(_ context.Context, e input.Change) (event.Result, error) {
		reply := state.New(demos.ReplyModel, "")
		return event.Result{Commands: []event.Command{event.Send(state.Set(reply, e.Value))}}, nil
	}, event.WithKind(event.Query))
	if err != nil {
		return nil, err
	}
	mux.Handle(save.Path(), app.EventHandler(save))
	mux.Handle(echo.Path(), app.EventHandler(echo))
	exactOrder, err := event.NewEndpoint("/actions/exact-order", demos.SubmitExactOrder, event.WithRegions(demos.ExactRegion))
	if err != nil {
		return nil, err
	}
	mux.Handle(exactOrder.Path(), app.EventHandler(exactOrder))
	regions, err := event.NewEndpoint[input.Change]("/actions/region", func(_ context.Context, e input.Change) (event.Result, error) {
		if version, ok := strings.CutPrefix(e.Value, "child:"); ok {
			return event.Result{Fragments: []event.Fragment{event.Replace("region-child", demos.ChildRegionBody(version))}}, nil
		}
		shared := state.New(demos.RegionShared, "初始共享值")
		fragment := event.Replace("region-editor", demos.RegionBody(e.Value, shared))
		fragment.Reset = e.Value == "reset"
		result := event.Result{Fragments: []event.Fragment{fragment}}
		if e.Value == "set-model" {
			result.Commands = []event.Command{event.Send(state.Set(shared, "服务端共享值"))}
		}
		return result, nil
	}, event.WithRegions("region-editor", "region-child"))
	if err != nil {
		return nil, err
	}
	child, err := event.NewEndpoint[input.Change]("/actions/child", func(_ context.Context, e input.Change) (event.Result, error) {
		return event.Result{Fragments: []event.Fragment{event.Replace("region-child", demos.ChildRegionBody(e.Value))}}, nil
	}, event.WithRegions("region-child"))
	if err != nil {
		return nil, err
	}
	mux.Handle(regions.Path(), app.EventHandler(regions))
	mux.Handle(child.Path(), app.EventHandler(child))
	themeUpdate, err := event.NewEndpoint[input.Change]("/actions/theme-region", func(_ context.Context, value input.Change) (event.Result, error) {
		result := event.Result{Fragments: []event.Fragment{event.Replace("theme-region-editor", demos.ThemeRegionBody(value.Value))}}
		if value.Value == "server-theme" {
			result.Commands = []event.Command{event.Send(config.SetTheme("theme-region", theme.Config{Algorithm: []theme.Algorithm{theme.DarkAlgorithm}}))}
		}
		return result, nil
	}, event.WithRegions("theme-region-editor"))
	if err != nil {
		return nil, err
	}
	mux.Handle(themeUpdate.Path(), app.EventHandler(themeUpdate))
	goThemeUpdate, err := event.NewEndpoint[input.Change]("/actions/go-theme-region", func(_ context.Context, value input.Change) (event.Result, error) {
		return event.Result{Fragments: []event.Fragment{event.Replace("go-editor", demos.GoThemeRegionBody(value.Value))}}, nil
	}, event.WithRegions("go-editor"))
	if err != nil {
		return nil, err
	}
	mux.Handle(goThemeUpdate.Path(), app.EventHandler(goThemeUpdate))
	configurationUpdate, err := event.NewEndpoint[input.Change]("/actions/config-region", func(_ context.Context, value input.Change) (event.Result, error) {
		return event.Result{Fragments: []event.Fragment{event.Replace("config-editor", demos.ConfigurationRegionBody(value.Value))}}, nil
	}, event.WithRegions("config-editor"))
	if err != nil {
		return nil, err
	}
	mux.Handle(configurationUpdate.Path(), app.EventHandler(configurationUpdate))

	rootConfigUpdate, err := event.NewEndpoint[input.Change]("/actions/root-config-region", func(_ context.Context, value input.Change) (event.Result, error) {
		return event.Result{Fragments: []event.Fragment{event.Replace("root-config-editor", demos.RootConfigRegion(value.Value))}}, nil
	}, event.WithRegions("root-config-editor"))
	if err != nil {
		return nil, err
	}
	mux.Handle(rootConfigUpdate.Path(), app.EventHandler(rootConfigUpdate))

	spinDefaultApps := map[string]*antgo.App{}
	spinDefaultBindings := map[string]event.Binding[input.Change]{}
	spinContents, err := demos.SpinDefaultsRegistry()
	if err != nil {
		return nil, err
	}
	for _, variant := range []string{"a", "b", "none", "empty", "false", "owned"} {
		opts, err := AppOptions()
		if err != nil {
			return nil, err
		}
		opts.Contents = spinContents
		opts.AssetPrefix = app.AssetPrefix()
		opts.ThemeEndpoint = app.ThemeEndpoint()
		switch variant {
		case "a", "b", "owned":
			ref, err := spinContents.Ref(demos.SpinDefaultName(variant))
			if err != nil {
				return nil, err
			}
			opts.SpinIndicator = contentnode.Use(ref)
		case "empty":
			opts.EmptySpinIndicator = true
		case "false":
			opts.SpinIndicator = contentnode.Bool(false)
		}
		selected, err := antgo.New(opts)
		if err != nil {
			return nil, err
		}
		spinDefaultApps[variant] = selected
		endpoint, err := event.NewEndpoint[input.Change]("/actions/spin-defaults-"+variant, func(_ context.Context, value input.Change) (event.Result, error) {
			return event.Result{Fragments: []event.Fragment{event.Replace("spin-default-region", demos.SpinDefaultsRegion(value.Value, variant))}}, nil
		}, event.WithRegions("spin-default-region"))
		if err != nil {
			return nil, err
		}
		spinDefaultBindings[variant] = endpoint.Binding()
		mux.Handle(endpoint.Path(), selected.EventHandler(endpoint))
	}

	formFinish, err := event.NewEndpoint[form.Submit[demos.Profile]]("/actions/form-finish", func(_ context.Context, value form.Submit[demos.Profile]) (event.Result, error) {
		reply := state.New(demos.FormReply, "")
		return event.Result{Commands: []event.Command{event.Send(state.Set(reply, "已提交："+value.Values.Name+" · "+value.Values.Email)), message.Success("表单已提交")}}, nil
	})
	if err != nil {
		return nil, err
	}
	formFailed, err := event.NewEndpoint[form.Failed[demos.Profile]]("/actions/form-failed", func(_ context.Context, value form.Failed[demos.Profile]) (event.Result, error) {
		reply := state.New(demos.FormReply, "")
		return event.Result{Commands: []event.Command{event.Send(state.Set(reply, fmt.Sprintf("校验失败：%d 个字段", len(value.ErrorFields))))}}, nil
	})
	if err != nil {
		return nil, err
	}
	formRegion, err := event.NewEndpoint[input.Change]("/actions/form-region", func(_ context.Context, value input.Change) (event.Result, error) {
		return event.Result{Fragments: []event.Fragment{event.Replace("form-editor", demos.FormRegionBody(value.Value))}}, nil
	}, event.WithRegions("form-editor"))
	if err != nil {
		return nil, err
	}
	sparseFinish, err := event.NewEndpoint[form.Submit[demos.SparseValues]]("/actions/form-sparse-finish", func(_ context.Context, value form.Submit[demos.SparseValues]) (event.Result, error) {
		return event.Result{Commands: []event.Command{message.Success(fmt.Sprintf("已收到无损数组：%d / %d", value.Values.Names.Len(), value.Values.Flags.Len()))}}, nil
	})
	if err != nil {
		return nil, err
	}
	mux.Handle(sparseFinish.Path(), app.EventHandler(sparseFinish))
	sparseValidator, err := form.NewValidator[demos.SparseValues]("/actions/form-sparse-check", func(_ context.Context, value form.Validation[demos.SparseValues]) ([]string, error) {
		if item, set := value.Values.Names.At(2).Get(); set && item != nil && *item == "taken" {
			return []string{"此数组值已占用"}, nil
		}
		return nil, nil
	})
	if err != nil {
		return nil, err
	}
	mux.Handle(sparseValidator.Path(), app.EventHandler(sparseValidator))
	sparseRegion, err := event.NewEndpoint[input.Change]("/actions/form-sparse-region", func(_ context.Context, value input.Change) (event.Result, error) {
		return event.Result{Fragments: []event.Fragment{event.Replace("sparse-editor", demos.SparseRegionBody(value.Value, sparseFinish.Binding(), sparseValidator.Binding()))}}, nil
	}, event.WithRegions("sparse-editor"))
	if err != nil {
		return nil, err
	}
	mux.Handle(sparseRegion.Path(), app.EventHandler(sparseRegion))
	projectionFinish, err := event.NewEndpoint[form.Submit[demos.ProjectionValues]]("/actions/form-projection-finish", func(_ context.Context, value form.Submit[demos.ProjectionValues]) (event.Result, error) {
		_, present, err := value.Field(form.Path("rows", 0))
		if err != nil {
			return event.Result{}, err
		}
		return event.Result{Commands: []event.Command{message.Success(fmt.Sprintf("已收到投影：%d / %d · 首行存在 %t", len(value.Values.Names), len(value.Values.Rows), present))}}, nil
	})
	if err != nil {
		return nil, err
	}
	projectionFailed, err := event.NewEndpoint[form.Failed[demos.ProjectionValues]]("/actions/form-projection-failed", func(_ context.Context, value form.Failed[demos.ProjectionValues]) (event.Result, error) {
		return event.Result{Commands: []event.Command{message.Error(fmt.Sprintf("投影校验失败：%d", len(value.ErrorFields)))}}, nil
	})
	if err != nil {
		return nil, err
	}
	projectionValidator, err := form.NewValidator[demos.ProjectionValues]("/actions/form-projection-check", func(_ context.Context, value form.Validation[demos.ProjectionValues]) ([]string, error) {
		raw, present, err := value.Field(form.Path("rows", 0, "private"))
		if err != nil {
			return nil, err
		}
		if !present || string(raw) != `"unregistered"` {
			return nil, fmt.Errorf("projection demo: validation lost the full model snapshot")
		}
		return nil, nil
	})
	if err != nil {
		return nil, err
	}
	mux.Handle(projectionFinish.Path(), app.EventHandler(projectionFinish))
	mux.Handle(projectionFailed.Path(), app.EventHandler(projectionFailed))
	mux.Handle(projectionValidator.Path(), app.EventHandler(projectionValidator))
	listFinish, err := event.NewEndpoint[form.Submit[demos.ListValues]]("/actions/form-list-finish", func(_ context.Context, value form.Submit[demos.ListValues]) (event.Result, error) {
		raw, err := json.Marshal(value.Values)
		if err != nil {
			return event.Result{}, err
		}
		return event.Result{Commands: []event.Command{event.Send(state.Set(state.New("list-reply", ""), string(raw)))}}, nil
	})
	if err != nil {
		return nil, err
	}
	listValidator, err := form.NewValidator[demos.ListValues]("/actions/form-list-check", func(_ context.Context, value form.Validation[demos.ListValues]) ([]string, error) {
		if len(value.Values.Members) == 0 {
			return []string{"至少添加一名成员"}, nil
		}
		for _, member := range value.Values.Members {
			if member.Name == "禁用成员" {
				return []string{"列表包含不可用成员"}, nil
			}
		}
		return nil, nil
	})
	if err != nil {
		return nil, err
	}
	mux.Handle(listValidator.Path(), app.EventHandler(listValidator))
	changeValues, changeFields, err := changeCallbacks(app, mux)
	if err != nil {
		return nil, err
	}
	changeDemo, err := changeScenario(app, mux, changeValues, changeFields)
	if err != nil {
		return nil, err
	}
	listRenderer, listScenario, err := demos.ListForm(listFinish.Binding(), listValidator.Binding(), changeValues, changeFields)
	if err != nil {
		return nil, err
	}
	mux.Handle(listFinish.Path(), app.EventHandler(listFinish))
	mux.Handle(listRenderer.Path(), app.EventHandler(listRenderer))
	defaultsFinish, err := event.NewEndpoint[form.Submit[demos.InitialValues]]("/actions/form-defaults-finish", func(_ context.Context, _ form.Submit[demos.InitialValues]) (event.Result, error) {
		return event.Result{Commands: []event.Command{message.Success("初值提交成功")}}, nil
	})
	if err != nil {
		return nil, err
	}
	defaultsRenderer, defaultsScenario, err := demos.InitialForm(defaultsFinish.Binding())
	if err != nil {
		return nil, err
	}
	mux.Handle(defaultsFinish.Path(), app.EventHandler(defaultsFinish))
	mux.Handle(defaultsRenderer.Path(), app.EventHandler(defaultsRenderer))
	timingValidator := func(path, label string) (*form.Validator[demos.TimingValues], error) {
		return form.NewValidator[demos.TimingValues](path, func(_ context.Context, value form.Validation[demos.TimingValues]) ([]string, error) {
			raw, present, err := value.Field(value.Name)
			if err != nil {
				return nil, err
			}
			if !present {
				return nil, nil
			}
			var text string
			if err = json.Unmarshal(raw, &text); err != nil {
				return nil, err
			}
			if text == "" || text == "valid" {
				return nil, nil
			}
			parts, err := value.Name.Parts()
			if err != nil {
				return nil, err
			}
			if parts[0] == "debounced" && text != "invalid" {
				return nil, nil
			}
			return []string{label}, nil
		})
	}
	timingSlow, err := timingValidator("/actions/form-timing-slow", "慢规则错误")
	if err != nil {
		return nil, err
	}
	timingFast, err := timingValidator("/actions/form-timing-fast", "快规则错误")
	if err != nil {
		return nil, err
	}
	mux.Handle(timingSlow.Path(), app.EventHandler(timingSlow))
	mux.Handle(timingFast.Path(), app.EventHandler(timingFast))
	actionsValidator, err := form.NewValidator[demos.ActionValues]("/actions/form-actions-check", func(_ context.Context, value form.Validation[demos.ActionValues]) ([]string, error) {
		if value.Values.Name == "valid" {
			return nil, nil
		}
		return []string{"异步规则错误"}, nil
	})
	if err != nil {
		return nil, err
	}
	actionsRemote, err := event.NewEndpoint[button.Click]("/actions/form-actions", func(_ context.Context, _ button.Click) (event.Result, error) {
		ref := form.NewRef[demos.ActionValues]("actions-form", option.Value[demos.ActionValues]{})
		return event.Result{Commands: []event.Command{ref.SetFields(form.FieldData{Name: form.Path("name"), Errors: []string{"Go 返回错误"}, Validating: option.Some(false), Touched: option.Some(true)})}}, nil
	})
	if err != nil {
		return nil, err
	}
	mux.Handle(actionsValidator.Path(), app.EventHandler(actionsValidator))
	mux.Handle(actionsRemote.Path(), app.EventHandler(actionsRemote))
	formPreserve, err := event.NewEndpoint[input.Change]("/actions/form-preserve", func(_ context.Context, value input.Change) (event.Result, error) {
		return event.Result{Fragments: []event.Fragment{event.Replace("preserve-editor", demos.PreserveRegionBody(value.Value))}}, nil
	}, event.WithRegions("preserve-editor"))
	if err != nil {
		return nil, err
	}
	mux.Handle(formPreserve.Path(), app.EventHandler(formPreserve))
	formValidator, err := form.NewValidator[demos.Profile]("/actions/form-check", func(_ context.Context, request form.Validation[demos.Profile]) ([]string, error) {
		value, present, err := request.Field(request.Name)
		if err != nil {
			return nil, err
		}
		if !present {
			return nil, fmt.Errorf("missing validation field")
		}
		var name string
		if err = json.Unmarshal(value, &name); err != nil {
			return nil, err
		}
		if name == "broken" {
			return nil, fmt.Errorf("validation service unavailable")
		}
		if name == "taken" {
			return []string{"该名称已被使用"}, nil
		}
		if prefix, _, ok := strings.Cut(request.Values.Email, "@"); ok && prefix == name {
			return []string{"名称不能与邮箱前缀相同"}, nil
		}
		return nil, nil
	})
	if err != nil {
		return nil, err
	}
	formAsyncRegion, err := event.NewEndpoint[input.Change]("/actions/form-async-region", func(_ context.Context, value input.Change) (event.Result, error) {
		return event.Result{Fragments: []event.Fragment{event.Replace("async-form-editor", demos.AsyncFormRegionBody(value.Value, formFinish.Binding(), formFailed.Binding(), formValidator.Binding()))}}, nil
	}, event.WithRegions("async-form-editor"))
	if err != nil {
		return nil, err
	}
	mux.Handle(formValidator.Path(), app.EventHandler(formValidator))
	mux.Handle(formAsyncRegion.Path(), app.EventHandler(formAsyncRegion))

	mux.Handle(formFinish.Path(), app.EventHandler(formFinish))
	mux.Handle(formFailed.Path(), app.EventHandler(formFailed))
	mux.Handle(formRegion.Path(), app.EventHandler(formRegion))

	groupChoice, err := event.NewEndpoint[checkbox.ChoiceChange[string]]("/actions/group-choice", func(_ context.Context, value checkbox.ChoiceChange[string]) (event.Result, error) {
		return event.Result{Commands: []event.Command{event.Send(state.Set(state.New("group-choice-reply", ""), fmt.Sprintf("%s:%t", value.Value, value.Checked)))}}, nil
	})
	if err != nil {
		return nil, err
	}
	mux.Handle(groupChoice.Path(), app.EventHandler(groupChoice))
	groupChange, err := event.NewEndpoint[checkbox.GroupChange[string]]("/actions/group-change", func(_ context.Context, value checkbox.GroupChange[string]) (event.Result, error) {
		raw, err := json.Marshal(value.Values)
		if err != nil {
			return event.Result{}, err
		}
		return event.Result{Commands: []event.Command{event.Send(state.Set(state.New("group-reply", ""), string(raw)))}}, nil
	})
	if err != nil {
		return nil, err
	}
	groupNumber, err := event.NewEndpoint[checkbox.GroupChange[int]]("/actions/group-number", func(_ context.Context, value checkbox.GroupChange[int]) (event.Result, error) {
		raw, err := json.Marshal(value.Values)
		if err != nil {
			return event.Result{}, err
		}
		return event.Result{Commands: []event.Command{event.Send(state.Set(state.New("group-reply", ""), string(raw)))}}, nil
	})
	if err != nil {
		return nil, err
	}
	groupRegion, err := event.NewEndpoint[input.Change]("/actions/group-region", func(_ context.Context, value input.Change) (event.Result, error) {
		return event.Result{Fragments: []event.Fragment{event.Replace("group-editor", demos.CheckboxGroupRegion(value.Value))}}, nil
	}, event.WithRegions("group-editor"), event.WithKind(event.Query))
	if err != nil {
		return nil, err
	}
	arrayValidator, err := form.NewValidator[demos.ArrayRuleValues]("/actions/array-rule-check", func(_ context.Context, value form.Validation[demos.ArrayRuleValues]) ([]string, error) {
		raw, present, err := value.Field(value.Name)
		if err != nil {
			return nil, err
		}
		if !present {
			return nil, fmt.Errorf("array validator: element missing")
		}
		var text string
		if err = json.Unmarshal(raw, &text); err != nil {
			return nil, err
		}
		if strings.HasPrefix(text, "go-") {
			return nil, nil
		}
		name, err := value.Name.MarshalJSON()
		if err != nil {
			return nil, err
		}
		return []string{"拒绝 " + string(name)}, nil
	})
	if err != nil {
		return nil, err
	}
	arrayFinish, err := event.NewEndpoint[form.Submit[demos.ArrayRuleValues]]("/actions/array-rule-finish", func(_ context.Context, value form.Submit[demos.ArrayRuleValues]) (event.Result, error) {
		raw, err := json.Marshal(value.Values)
		if err != nil {
			return event.Result{}, err
		}
		return event.Result{Commands: []event.Command{event.Send(state.Set(state.New("array-rules-reply", ""), string(raw)))}}, nil
	})
	if err != nil {
		return nil, err
	}
	arrayRegion, err := event.NewEndpoint[input.Change]("/actions/array-rule-region", func(_ context.Context, value input.Change) (event.Result, error) {
		return event.Result{Fragments: []event.Fragment{event.Replace("array-rules-editor", demos.ArrayRuleBody(value.Value, arrayValidator.Binding(), arrayFinish.Binding()))}}, nil
	}, event.WithRegions("array-rules-editor"), event.WithKind(event.Query))
	if err != nil {
		return nil, err
	}
	expressionValidator, err := form.NewValidator[demos.ExpressionValues]("/actions/expression-check", func(_ context.Context, request form.Validation[demos.ExpressionValues]) ([]string, error) {
		number, err := request.Value.Float64()
		if err != nil {
			return nil, err
		}
		if number == 99 {
			return []string{"Go 校验拒绝额度 99"}, nil
		}
		return nil, nil
	})
	if err != nil {
		return nil, err
	}
	expressionFinish, err := event.NewEndpoint[form.Submit[demos.ExpressionValues]]("/actions/expression-finish", func(_ context.Context, request form.Submit[demos.ExpressionValues]) (event.Result, error) {
		raw, err := json.Marshal(request.Values)
		if err != nil {
			return event.Result{}, err
		}
		return event.Result{Commands: []event.Command{event.Send(state.Set(state.New("expression-reply", ""), string(raw)))}}, nil
	})
	if err != nil {
		return nil, err
	}
	resetValidator, err := form.NewValidator[demos.ResetValues]("/actions/reset-check", func(_ context.Context, request form.Validation[demos.ResetValues]) ([]string, error) {
		if request.Value.IsUndefined() || request.Value.IsNull() {
			return nil, nil
		}
		var text string
		if err := request.Value.Decode(&text); err != nil {
			return nil, err
		}
		if text == "taken" {
			return []string{"名称已存在"}, nil
		}
		return nil, nil
	})
	if err != nil {
		return nil, err
	}
	mux.Handle(resetValidator.Path(), app.EventHandler(resetValidator))

	explicitSuccess, err := event.NewEndpoint[value.Value]("/actions/explicit-success", func(_ context.Context, request value.Value) (event.Result, error) {
		count, err := request.Len()
		if err != nil {
			return event.Result{}, err
		}
		return event.Result{Commands: []event.Command{event.Send(state.Set(state.New("validate-reply", ""), fmt.Sprintf("显式校验通过：%d 个顶级字段", count)))}}, nil
	}, event.WithKind(event.Query))
	if err != nil {
		return nil, err
	}
	explicitFailure, err := event.NewEndpoint[form.ValidateFailed]("/actions/explicit-failure", func(_ context.Context, request form.ValidateFailed) (event.Result, error) {
		text := fmt.Sprintf("校验未通过：%d 个错误字段", len(request.ErrorFields))
		if request.OutOfDate {
			text = "校验结果已过期，请重新检查"
		}
		return event.Result{Commands: []event.Command{event.Send(state.Set(state.New("validate-reply", ""), text))}}, nil
	}, event.WithKind(event.Query))
	if err != nil {
		return nil, err
	}

	explicitCheck, err := form.NewValidator[demos.ExplicitValues]("/actions/explicit-check", func(_ context.Context, request form.Validation[demos.ExplicitValues]) ([]string, error) {
		if request.Value.IsUndefined() {
			return nil, nil
		}
		var text string
		if err := request.Value.Decode(&text); err != nil {
			return nil, err
		}
		if text == "taken" {
			return []string{"名称已存在"}, nil
		}
		return nil, nil
	})
	if err != nil {
		return nil, err
	}
	explicitRegion, err := event.NewEndpoint[button.Click]("/actions/explicit-region", func(_ context.Context, _ button.Click) (event.Result, error) {
		return event.Result{Fragments: []event.Fragment{event.Replace("validate-editor", demos.ExplicitBody(explicitCheck.Binding(), explicitSuccess.Binding(), explicitFailure.Binding()))}}, nil
	}, event.WithKind(event.Query), event.WithRegions("validate-editor"))
	if err != nil {
		return nil, err
	}
	mux.Handle(explicitSuccess.Path(), app.EventHandler(explicitSuccess))
	mux.Handle(explicitFailure.Path(), app.EventHandler(explicitFailure))
	mux.Handle(explicitCheck.Path(), app.EventHandler(explicitCheck))
	mux.Handle(explicitRegion.Path(), app.EventHandler(explicitRegion))

	providerDemo, err := providerScenario(app, mux)
	if err != nil {
		return nil, err
	}
	itemsDemo, err := itemsScenario(app, mux)
	if err != nil {
		return nil, err
	}

	itemContextDemo, err := itemContextScenario(app, mux)
	if err != nil {
		return nil, err
	}
	listFieldsDemo, err := listFieldsScenario(app, mux)
	if err != nil {
		return nil, err
	}
	submitScenario, err := submissionScenario(app, mux)
	if err != nil {
		return nil, err
	}

	formComponentScenes, err := demos.FormComponentScenarios(mux, app)
	if err != nil {
		return nil, err
	}

	queryChange, err := event.NewEndpoint[value.Value]("/actions/query-watch", func(_ context.Context, request value.Value) (event.Result, error) {
		text := "undefined"
		if !request.IsUndefined() {
			raw, err := request.JSON()
			if err != nil {
				return event.Result{}, err
			}
			text = string(raw)
		}
		return event.Result{Commands: []event.Command{event.Send(state.Set(state.New("query-reply", ""), text))}}, nil
	}, event.WithKind(event.Query))
	if err != nil {
		return nil, err
	}
	queryValidator, err := form.NewValidator[demos.QueryValues]("/actions/query-check", func(_ context.Context, request form.Validation[demos.QueryValues]) ([]string, error) {
		var text string
		if request.Value.IsUndefined() {
			return nil, nil
		}
		if err := request.Value.Decode(&text); err != nil {
			return nil, err
		}
		if text == "taken" {
			return []string{"名称已存在"}, nil
		}
		return nil, nil
	})
	if err != nil {
		return nil, err
	}
	queryRegion, err := event.NewEndpoint[button.Click]("/actions/query-region", func(_ context.Context, _ button.Click) (event.Result, error) {
		return event.Result{Fragments: []event.Fragment{event.Replace("query-editor", demos.QueriesBody(queryChange.Binding(), queryValidator.Binding()))}}, nil
	}, event.WithRegions("query-editor"), event.WithKind(event.Query))
	if err != nil {
		return nil, err
	}
	mux.Handle(queryChange.Path(), app.EventHandler(queryChange))
	mux.Handle(queryRegion.Path(), app.EventHandler(queryRegion))
	mux.Handle(queryValidator.Path(), app.EventHandler(queryValidator))

	feedbackValidator, err := form.NewValidator[demos.FeedbackValues]("/actions/feedback-check", func(_ context.Context, request form.Validation[demos.FeedbackValues]) ([]string, error) {
		var text string
		if err := request.Value.Decode(&text); err != nil {
			if request.Value.IsUndefined() {
				return nil, nil
			}
			return nil, err
		}
		if text == "taken" {
			return []string{"名称已被使用"}, nil
		}
		return nil, nil
	})
	if err != nil {
		return nil, err
	}
	feedbackRegion, err := event.NewEndpoint[input.Change]("/actions/feedback-region", func(_ context.Context, request input.Change) (event.Result, error) {
		return event.Result{Fragments: []event.Fragment{event.Replace("feedback-editor", demos.FeedbackBody(request.Value, feedbackValidator.Binding()))}}, nil
	}, event.WithRegions("feedback-editor"), event.WithKind(event.Query))
	if err != nil {
		return nil, err
	}
	mux.Handle(feedbackValidator.Path(), app.EventHandler(feedbackValidator))
	mux.Handle(feedbackRegion.Path(), app.EventHandler(feedbackRegion))

	mux.Handle(expressionValidator.Path(), app.EventHandler(expressionValidator))
	mux.Handle(expressionFinish.Path(), app.EventHandler(expressionFinish))

	mux.Handle(groupChange.Path(), app.EventHandler(groupChange))
	mux.Handle(groupNumber.Path(), app.EventHandler(groupNumber))
	mux.Handle(groupRegion.Path(), app.EventHandler(groupRegion))
	mux.Handle(arrayValidator.Path(), app.EventHandler(arrayValidator))
	mux.Handle(arrayFinish.Path(), app.EventHandler(arrayFinish))
	mux.Handle(arrayRegion.Path(), app.EventHandler(arrayRegion))

	for _, dir := range []string{"home", "docs", "covers"} {
		mux.Handle("GET /static/"+dir+"/", http.FileServerFS(content))
	}
	mux.HandleFunc("GET /static/card-cover.svg", func(w http.ResponseWriter, r *http.Request) {
		data, err := content.ReadFile("static/card-cover.svg")
		if err != nil {
			http.Error(w, err.Error(), 500)
			return
		}
		w.Header().Set("Content-Type", "image/svg+xml")
		w.Write(data)
	})
	mux.HandleFunc("GET /static/empty-illustration.svg", func(w http.ResponseWriter, r *http.Request) {
		data, err := content.ReadFile("static/empty-illustration.svg")
		if err != nil {
			http.Error(w, err.Error(), 500)
			return
		}
		w.Header().Set("Content-Type", "image/svg+xml")
		_, _ = w.Write(data)
	})
	mux.HandleFunc("GET /static/docs.css", func(w http.ResponseWriter, r *http.Request) {
		data, err := content.ReadFile("static/docs.css")
		if err != nil {
			http.Error(w, err.Error(), 500)
			return
		}
		w.Header().Set("Content-Type", "text/css; charset=utf-8")
		_, _ = w.Write(data)
	})
	switchDemos, err := switchScenarios(app, mux)
	if err != nil {
		return nil, err
	}
	cssvarUpdate, err := cssvarDemo(app, mux)
	if err != nil {
		return nil, err
	}
	tokenWarningDev, tokenWarningProd, tokenWarningScenarios, err := tokenWarningDemo(mux)
	if err != nil {
		return nil, err
	}
	developmentApp, warningScenarios, err := warningDemo(app, mux)
	if err != nil {
		return nil, err
	}
	dividerUpdate, err := event.NewEndpoint[input.Change]("/actions/divider-region", func(_ context.Context, value input.Change) (event.Result, error) {
		return event.Result{Fragments: []event.Fragment{event.Replace("divider-editor-region", demos.DividerRegion(value.Value))}}, nil
	}, event.WithRegions("divider-editor-region"), event.WithKind(event.Query))
	if err != nil {
		return nil, err
	}
	mux.Handle("POST /actions/divider-region", app.EventHandler(dividerUpdate))
	flexUpdate, err := event.NewEndpoint[input.Change]("/actions/flex-region", func(_ context.Context, value input.Change) (event.Result, error) {
		return event.Result{Fragments: []event.Fragment{event.Replace("flex-editor-region", demos.FlexRegion(value.Value))}}, nil
	}, event.WithRegions("flex-editor-region"), event.WithKind(event.Query))
	if err != nil {
		return nil, err
	}
	mux.Handle("POST /actions/flex-region", app.EventHandler(flexUpdate))
	flexDOM, err := event.NewEndpoint[event.DOMEvent]("/actions/flex-dom", func(_ context.Context, value event.DOMEvent) (event.Result, error) {
		data, err := json.Marshal(value)
		if err != nil {
			return event.Result{}, err
		}
		return event.Result{Commands: []event.Command{event.Send(state.Set(state.New("flex-dom-result", ""), string(data)))}}, nil
	})
	if err != nil {
		return nil, err
	}
	mux.Handle("POST /actions/flex-dom", app.EventHandler(flexDOM))
	emptyUpdate, err := event.NewEndpoint[input.Change]("/actions/empty-region", func(_ context.Context, value input.Change) (event.Result, error) {
		return event.Result{Fragments: []event.Fragment{event.Replace("empty-editor-region", demos.EmptyRegion(value.Value))}}, nil
	}, event.WithRegions("empty-editor-region"), event.WithKind(event.Query))
	if err != nil {
		return nil, err
	}
	mux.Handle("POST /actions/empty-region", app.EventHandler(emptyUpdate))
	emptyDOM, err := event.NewEndpoint[event.DOMEvent]("/actions/empty-dom", func(_ context.Context, value event.DOMEvent) (event.Result, error) {
		data, err := json.Marshal(value)
		if err != nil {
			return event.Result{}, err
		}
		return event.Result{Commands: []event.Command{event.Send(state.Set(state.New("empty-dom-result", ""), string(data)))}}, nil
	})
	if err != nil {
		return nil, err
	}
	mux.Handle("POST /actions/empty-dom", app.EventHandler(emptyDOM))
	spaceUpdate, err := event.NewEndpoint[input.Change]("/actions/space-regions", func(_ context.Context, value input.Change) (event.Result, error) {
		return event.Result{Fragments: []event.Fragment{event.Replace("space-region-first", demos.SpaceRegion(value.Value, "first")), event.Replace("space-region-middle", demos.SpaceRegion(value.Value, "middle")), event.Replace("space-region-last", demos.SpaceRegion(value.Value, "last"))}}, nil
	}, event.WithRegions("space-region-first", "space-region-middle", "space-region-last"), event.WithKind(event.Query))
	if err != nil {
		return nil, err
	}
	mux.Handle("POST /actions/space-regions", app.EventHandler(spaceUpdate))
	skeletonUpdate, err := event.NewEndpoint[input.Change]("/actions/skeleton-regions", func(_ context.Context, value input.Change) (event.Result, error) {
		return event.Result{Fragments: []event.Fragment{event.Replace("skeleton-editor-region", demos.SkeletonRegion(value.Value))}}, nil
	}, event.WithRegions("skeleton-editor-region"), event.WithKind(event.Query))
	if err != nil {
		return nil, err
	}
	mux.Handle("POST /actions/skeleton-regions", app.EventHandler(skeletonUpdate))

	var gridChangedBinding event.Binding[grid.Screens]
	gridUpdate, err := event.NewEndpoint[input.Change]("/actions/grid-regions", func(_ context.Context, value input.Change) (event.Result, error) {
		return event.Result{Fragments: []event.Fragment{event.Replace("grid-region-first", demos.GridRegion(value.Value, "first", gridChangedBinding)), event.Replace("grid-region-last", demos.GridRegion(value.Value, "last", gridChangedBinding))}}, nil
	}, event.WithRegions("grid-region-first", "grid-region-last"), event.WithKind(event.Query))
	if err != nil {
		return nil, err
	}
	mux.Handle("POST /actions/grid-regions", app.EventHandler(gridUpdate))
	gridGap, err := event.NewEndpoint[input.Change]("/actions/grid-gap", func(_ context.Context, value input.Change) (event.Result, error) {
		return event.Result{Fragments: []event.Fragment{event.Replace("grid-gap-region", demos.GridGapRegion(value.Value))}}, nil
	}, event.WithRegions("grid-gap-region"), event.WithKind(event.Query))
	if err != nil {
		return nil, err
	}
	mux.Handle("POST /actions/grid-gap", app.EventHandler(gridGap))
	gridPortals := map[string]event.Binding[input.Change]{}
	for _, cell := range []string{"a", "none"} {
		endpoint, err := event.NewEndpoint[input.Change]("/actions/grid-portal-"+cell, func(_ context.Context, value input.Change) (event.Result, error) {
			return event.Result{Fragments: []event.Fragment{event.Replace("grid-portal-region-"+cell, demos.GridPortalRegion(value.Value, cell))}}, nil
		}, event.WithRegions("grid-portal-region-"+cell), event.WithKind(event.Query))
		if err != nil {
			return nil, err
		}
		gridPortals[cell] = endpoint.Binding()
		mux.Handle("POST /actions/grid-portal-"+cell, app.EventHandler(endpoint))
	}
	gridRemount, err := event.NewEndpoint[input.Change]("/actions/grid-remount", func(_ context.Context, value input.Change) (event.Result, error) {
		return event.Result{Fragments: []event.Fragment{event.Replace("grid-cache-region", demos.GridCache(value.Value))}}, nil
	}, event.WithRegions("grid-cache-region"), event.WithKind(event.Query))
	if err != nil {
		return nil, err
	}
	mux.Handle("POST /actions/grid-remount", app.EventHandler(gridRemount))
	gridChanged, err := event.NewEndpoint[grid.Screens]("/actions/grid-breakpoint", func(_ context.Context, screens grid.Screens) (event.Result, error) {
		data, err := json.Marshal(screens)
		if err != nil {
			return event.Result{}, err
		}
		return event.Result{Commands: []event.Command{event.Send(state.Set(state.New(demos.GridReplyModel, ""), string(data)))}}, nil
	}, event.WithKind(event.Query))
	if err != nil {
		return nil, err
	}
	gridChangedBinding = gridChanged.Binding()
	mux.Handle("POST /actions/grid-breakpoint", app.EventHandler(gridChanged))

	layoutCollapse, err := event.NewEndpoint[layoutcomponent.Collapse]("/actions/layout-collapse", func(_ context.Context, v layoutcomponent.Collapse) (event.Result, error) {
		data, e := json.Marshal(v)
		if e != nil {
			return event.Result{}, e
		}
		return event.Result{Commands: []event.Command{event.Send(state.Set(state.New(demos.LayoutReplyModel, ""), string(data)))}}, nil
	})
	if err != nil {
		return nil, err
	}
	mux.Handle("POST /actions/layout-collapse", app.EventHandler(layoutCollapse))
	layoutBreakpoint, err := event.NewEndpoint[bool]("/actions/layout-breakpoint", func(_ context.Context, v bool) (event.Result, error) {
		return event.Result{Commands: []event.Command{event.Send(state.Set(state.New(demos.LayoutReplyModel, ""), fmt.Sprintf("breakpoint:%t", v)))}}, nil
	})
	if err != nil {
		return nil, err
	}
	mux.Handle("POST /actions/layout-breakpoint", app.EventHandler(layoutBreakpoint))
	var layoutChildBinding event.Binding[input.Change]
	layoutUpdate, err := event.NewEndpoint[input.Change]("/actions/layout-regions", func(_ context.Context, v input.Change) (event.Result, error) {
		if v.Value == "prepared" {
			return event.Result{Fragments: []event.Fragment{event.Replace("layout-prepared-parent-region", demos.LayoutPreparedFrame(layoutCollapse.Binding(), layoutBreakpoint.Binding(), layoutChildBinding))}}, nil
		}
		return event.Result{Fragments: []event.Fragment{event.Replace("layout-region-target", demos.LayoutRegion(v.Value, layoutCollapse.Binding(), layoutBreakpoint.Binding()))}}, nil
	}, event.WithRegions("layout-region-target", "layout-prepared-parent-region"), event.WithKind(event.Query))
	if err != nil {
		return nil, err
	}
	mux.Handle("POST /actions/layout-regions", app.EventHandler(layoutUpdate))
	layoutChild, err := event.NewEndpoint[input.Change]("/actions/layout-child", func(_ context.Context, v input.Change) (event.Result, error) {
		return event.Result{Fragments: []event.Fragment{event.Replace("layout-prepared-region", demos.LayoutPreparedChild(layoutChildBinding))}}, nil
	}, event.WithRegions("layout-prepared-region"), event.WithKind(event.Query))
	if err != nil {
		return nil, err
	}
	layoutChildBinding = layoutChild.Binding()
	mux.Handle("POST /actions/layout-child", app.EventHandler(layoutChild))
	tagReply := state.New("tag-events-reply", "")
	tagCheck, err := event.NewEndpoint[bool]("/actions/tag-checkable", func(_ context.Context, v bool) (event.Result, error) {
		raw, _ := json.Marshal(v)
		return event.Result{Commands: []event.Command{event.Send(state.Set(tagReply, string(raw)))}}, nil
	})
	if err != nil {
		return nil, err
	}
	mux.Handle("POST /actions/tag-checkable", app.EventHandler(tagCheck))
	tagSingle, err := event.NewEndpoint[*string]("/actions/tag-single", func(_ context.Context, v *string) (event.Result, error) {
		raw, _ := json.Marshal(v)
		return event.Result{Commands: []event.Command{event.Send(state.Set(tagReply, string(raw)))}}, nil
	})
	if err != nil {
		return nil, err
	}
	mux.Handle("POST /actions/tag-single", app.EventHandler(tagSingle))
	tagMultiple, err := event.NewEndpoint[[]string]("/actions/tag-multiple", func(_ context.Context, v []string) (event.Result, error) {
		raw, _ := json.Marshal(v)
		return event.Result{Commands: []event.Command{event.Send(state.Set(tagReply, string(raw)))}}, nil
	})
	if err != nil {
		return nil, err
	}
	mux.Handle("POST /actions/tag-multiple", app.EventHandler(tagMultiple))
	tagRegion, err := event.NewEndpoint[input.Change]("/actions/tag-region", func(_ context.Context, v input.Change) (event.Result, error) {
		fragment := event.Replace("tag-region-target", demos.TagRegion(v.Value))
		fragment.Reset = v.Value == "reset"
		return event.Result{Fragments: []event.Fragment{fragment}}, nil
	}, event.WithRegions("tag-region-target"))
	if err != nil {
		return nil, err
	}
	mux.Handle("POST /actions/tag-region", app.EventHandler(tagRegion))
	alertFocus, err := event.NewEndpoint[event.DOMEvent]("/actions/alert-child-focus", func(_ context.Context, v event.DOMEvent) (event.Result, error) {
		return event.Result{Commands: []event.Command{event.Send(state.Set(state.New("alert-focus-reply", ""), "focus:"+v.TargetID))}}, nil
	})
	if err != nil {
		return nil, err
	}
	mux.Handle("POST /actions/alert-child-focus", app.EventHandler(alertFocus))
	alertRegion, err := event.NewEndpoint[input.Change]("/actions/alert-region", func(_ context.Context, v input.Change) (event.Result, error) {
		fragment := event.Replace("alert-region-target", demos.AlertRegion(v.Value, alertFocus.Binding()))
		fragment.Reset = v.Value == "reset"
		return event.Result{Fragments: []event.Fragment{fragment}}, nil
	}, event.WithRegions("alert-region-target"))
	if err != nil {
		return nil, err
	}
	mux.Handle("POST /actions/alert-region", app.EventHandler(alertRegion))
	resultExtra, err := event.NewEndpoint[button.Click]("/actions/result-extra", func(_ context.Context, _ button.Click) (event.Result, error) {
		return event.Result{Commands: []event.Command{event.Send(state.Set(state.New("result-action-reply", "等待操作"), "已完成重新生成"))}}, nil
	})
	if err != nil {
		return nil, err
	}
	mux.Handle("POST /actions/result-extra", app.EventHandler(resultExtra))
	resultRegion, err := event.NewEndpoint[input.Change]("/actions/result-region", func(_ context.Context, v input.Change) (event.Result, error) {
		fragment := event.Replace("result-region-target", demos.ResultRegion(v.Value))
		fragment.Reset = v.Value == "reset"
		return event.Result{Fragments: []event.Fragment{fragment}}, nil
	}, event.WithRegions("result-region-target"))
	if err != nil {
		return nil, err
	}
	mux.Handle("POST /actions/result-region", app.EventHandler(resultRegion))

	radioSingle, err := event.NewEndpoint[radio.Change]("/actions/radio-single", func(_ context.Context, v radio.Change) (event.Result, error) {
		return event.Result{Commands: []event.Command{event.Send(state.Set(state.New("radio-single-reply", "等待选择"), fmt.Sprintf("checked=%t", v.Checked)))}}, nil
	})
	if err != nil {
		return nil, err
	}
	mux.Handle("POST /actions/radio-single", app.EventHandler(radioSingle))
	radioGroup, err := event.NewEndpoint[radio.GroupChange[string]]("/actions/radio-group", func(_ context.Context, v radio.GroupChange[string]) (event.Result, error) {
		text := "null"
		if v.Value != nil {
			text = *v.Value
		}
		return event.Result{Commands: []event.Command{event.Send(state.Set(state.New("radio-group-reply", "等待组选择"), "选择："+text))}}, nil
	})
	if err != nil {
		return nil, err
	}
	mux.Handle("POST /actions/radio-group", app.EventHandler(radioGroup))
	radioMember, err := event.NewEndpoint[radio.ChoiceChange[string]]("/actions/radio-member", func(_ context.Context, v radio.ChoiceChange[string]) (event.Result, error) {
		return event.Result{Commands: []event.Command{event.Send(state.Set(state.New("radio-member-reply", "等待成员选择"), "成员："+v.Value))}}, nil
	})
	if err != nil {
		return nil, err
	}
	mux.Handle("POST /actions/radio-member", app.EventHandler(radioMember))
	radioRegion, err := event.NewEndpoint[input.Change]("/actions/radio-region", func(_ context.Context, v input.Change) (event.Result, error) {
		f := event.Replace("radio-region-target", demos.RadioRegion(v.Value))
		f.Reset = v.Value == "reset"
		return event.Result{Fragments: []event.Fragment{f}}, nil
	}, event.WithRegions("radio-region-target"))
	if err != nil {
		return nil, err
	}
	mux.Handle("POST /actions/radio-region", app.EventHandler(radioRegion))
	radioContextGroup, err := event.NewEndpoint[radio.GroupChange[value.Value]]("/actions/radio-context-group", func(_ context.Context, v radio.GroupChange[value.Value]) (event.Result, error) {
		text, err := json.Marshal(v.Value)
		if err != nil {
			return event.Result{}, err
		}
		return event.Result{Commands: []event.Command{event.Send(state.Set(state.New("radio-context-reply", "等待"), string(text)))}}, nil
	})
	if err != nil {
		return nil, err
	}
	mux.Handle("POST /actions/radio-context-group", app.EventHandler(radioContextGroup))
	radioContextMember, err := event.NewEndpoint[radio.ChoiceChange[value.Value]]("/actions/radio-context-member", func(_ context.Context, _ radio.ChoiceChange[value.Value]) (event.Result, error) {
		return event.Result{}, nil
	})
	if err != nil {
		return nil, err
	}
	mux.Handle("POST /actions/radio-context-member", app.EventHandler(radioContextMember))
	radioContextRegion, err := event.NewEndpoint[input.Change]("/actions/radio-context-region", func(_ context.Context, v input.Change) (event.Result, error) {
		fragments := []event.Fragment{}
		for _, entry := range [][2]string{{"radio-context-target", "radio-context"}, {"radio-context-form-target", "radio-context-form"}, {"radio-context-free-target", "radio-context-free"}} {
			f := event.Replace(entry[0], demos.RadioContextMembers(entry[1], v.Value, radioMember.Binding()))
			f.Reset = v.Value == "reset"
			fragments = append(fragments, f)
		}
		return event.Result{Fragments: fragments}, nil
	}, event.WithRegions("radio-context-target", "radio-context-form-target", "radio-context-free-target"))
	if err != nil {
		return nil, err
	}
	mux.Handle("POST /actions/radio-context-region", app.EventHandler(radioContextRegion))
	cardTabChange, err := event.NewEndpoint[card.TabChange]("/actions/card-tab-change", func(_ context.Context, v card.TabChange) (event.Result, error) {
		last := state.New(demos.CardTabsLastModel, "尚未切换")
		return event.Result{Commands: []event.Command{event.Send(state.Set(last, v.Key))}}, nil
	})
	if err != nil {
		return nil, err
	}
	mux.Handle("POST /actions/card-tab-change", app.EventHandler(cardTabChange))
	cardAsyncDemo, err := demos.CardAsyncDemo(mux, app)
	if err != nil {
		return nil, err
	}
	cardTabClick, err := event.NewEndpoint[tabs.TabClick]("/actions/card-tab-click", func(context.Context, tabs.TabClick) (event.Result, error) { return event.Result{}, nil })
	if err != nil {
		return nil, err
	}
	mux.Handle("POST /actions/card-tab-click", app.EventHandler(cardTabClick))
	cardTabsRegion, err := event.NewEndpoint[input.Change]("/actions/card-tabs-region", func(_ context.Context, v input.Change) (event.Result, error) {
		f := event.Replace("card-tabs-region-target", demos.CardTabsRegion(v.Value, cardTabChange.Binding(), cardTabClick.Binding()))
		f.Reset = v.Value == "reset" || strings.HasPrefix(v.Value, "initial-")
		return event.Result{Fragments: []event.Fragment{f}}, nil
	}, event.WithRegions("card-tabs-region-target"))
	if err != nil {
		return nil, err
	}
	mux.Handle("POST /actions/card-tabs-region", app.EventHandler(cardTabsRegion))
	cardRegion, err := event.NewEndpoint[input.Change]("/actions/card-region", func(_ context.Context, v input.Change) (event.Result, error) {
		f := event.Replace("card-region-target", demos.CardRegion(v.Value))
		f.Reset = v.Value == "reset"
		return event.Result{Fragments: []event.Fragment{f}}, nil
	}, event.WithRegions("card-region-target"))
	if err != nil {
		return nil, err
	}
	mux.Handle("POST /actions/card-region", app.EventHandler(cardRegion))
	avatarRegion, err := event.NewEndpoint[input.Change]("/actions/avatar-region", func(_ context.Context, v input.Change) (event.Result, error) {
		f := event.Replace("avatar-region-target", demos.AvatarRegion(v.Value))
		f.Reset = v.Value == "reset"
		return event.Result{Fragments: []event.Fragment{f}}, nil
	}, event.WithRegions("avatar-region-target"))
	if err != nil {
		return nil, err
	}
	mux.Handle("POST /actions/avatar-region", app.EventHandler(avatarRegion))
	popoverRegion, err := event.NewEndpoint[input.Change]("/actions/popover-region", func(_ context.Context, v input.Change) (event.Result, error) {
		f := event.Replace("popover-region-target", demos.PopoverRegion(v.Value))
		f.Reset = v.Value == "reset"
		return event.Result{Fragments: []event.Fragment{f}}, nil
	}, event.WithRegions("popover-region-target"))
	if err != nil {
		return nil, err
	}
	mux.Handle("POST /actions/popover-region", app.EventHandler(popoverRegion))
	progressRegion, err := event.NewEndpoint[input.Change]("/actions/progress-region", func(_ context.Context, v input.Change) (event.Result, error) {
		f := event.Replace("progress-region-target", demos.ProgressRegion(v.Value))
		f.Reset = v.Value == "reset"
		return event.Result{Fragments: []event.Fragment{f}}, nil
	}, event.WithRegions("progress-region-target"))
	if err != nil {
		return nil, err
	}
	mux.Handle("POST /actions/progress-region", app.EventHandler(progressRegion))
	spinRegion, err := event.NewEndpoint[input.Change]("/actions/spin-region", func(_ context.Context, v input.Change) (event.Result, error) {
		f := event.Replace("spin-region-target", demos.SpinRegion(v.Value))
		f.Reset = v.Value == "reset"
		return event.Result{Fragments: []event.Fragment{f}}, nil
	}, event.WithRegions("spin-region-target"))
	if err != nil {
		return nil, err
	}
	mux.Handle("POST /actions/spin-region", app.EventHandler(spinRegion))

	badgeRegion, err := event.NewEndpoint[input.Change]("/actions/badge-region", func(_ context.Context, v input.Change) (event.Result, error) {
		f := event.Replace("badge-region", demos.BadgeRegion(v.Value))
		f.Reset = v.Value == "reset"
		return event.Result{Fragments: []event.Fragment{f}}, nil
	}, event.WithRegions("badge-region"))
	if err != nil {
		return nil, err
	}
	mux.Handle("POST /actions/badge-region", app.EventHandler(badgeRegion))

	tooltipRegion, err := event.NewEndpoint[input.Change]("/actions/tooltip-region", func(_ context.Context, v input.Change) (event.Result, error) {
		if v.Value == "bad" || v.Value == "late" {
			return event.Result{}, fmt.Errorf("tooltip region deliberate failure: %s", v.Value)
		}
		f := event.Replace("tooltip-region", demos.TooltipRegion(v.Value))
		if v.Value == "reset" {
			f = event.Replace("tooltip-region", demos.TooltipRegion("same"))
			f.Reset = true
		}
		return event.Result{Fragments: []event.Fragment{f}}, nil
	}, event.WithRegions("tooltip-region"))
	if err != nil {
		return nil, err
	}
	mux.Handle("POST /actions/tooltip-region", app.EventHandler(tooltipRegion))
	tooltipUniqueRegion, err := event.NewEndpoint[input.Change]("/actions/tooltip-unique-region", func(_ context.Context, v input.Change) (event.Result, error) {
		f := event.Replace("tooltip-unique-region", demos.TooltipUniqueRegion(v.Value))
		if v.Value == "reset" {
			f.Reset = true
		}
		return event.Result{Fragments: []event.Fragment{f}}, nil
	}, event.WithRegions("tooltip-unique-region"))
	if err != nil {
		return nil, err
	}
	mux.Handle("POST /actions/tooltip-unique-region", app.EventHandler(tooltipUniqueRegion))

	tooltipLifetimeRegion, err := event.NewEndpoint[input.Change]("/actions/tooltip-lifetime", func(_ context.Context, v input.Change) (event.Result, error) {
		if strings.HasPrefix(v.Value, "owner") {
			f := event.Replace("tooltip-lifetime-owner", demos.TooltipLifetimeOwner(strings.Contains(v.Value, "implicit"), true))
			f.Reset = strings.Contains(v.Value, "reset")
			return event.Result{Fragments: []event.Fragment{f}}, nil
		}
		return event.Result{Fragments: []event.Fragment{event.Replace("tooltip-lifetime-members", demos.TooltipLifetimeMembers(v.Value))}}, nil
	}, event.WithRegions("tooltip-lifetime-members", "tooltip-lifetime-owner"))
	if err != nil {
		return nil, err
	}
	mux.Handle("POST /actions/tooltip-lifetime", app.EventHandler(tooltipLifetimeRegion))
	tooltipRequestRegion, err := event.NewEndpoint[input.Change]("/actions/tooltip-request", func(_ context.Context, v input.Change) (event.Result, error) {
		return event.Result{Fragments: []event.Fragment{event.Replace("tooltip-request-members", demos.TooltipRequestMembers(v.Value))}}, nil
	}, event.WithRegions("tooltip-request-members"))
	if err != nil {
		return nil, err
	}
	mux.Handle("POST /actions/tooltip-request", app.EventHandler(tooltipRequestRegion))
	actorCallbacks := map[string]event.Binding[bool]{}
	for _, generation := range []string{"g1", "g2"} {
		endpoint, err := event.NewEndpoint[bool]("/actions/tooltip-actor-"+generation, func(_ context.Context, value bool) (event.Result, error) {
			return event.Result{Commands: []event.Command{event.Send(state.Set(demos.TooltipActorReply, fmt.Sprintf("%s:%t", generation, value)))}}, nil
		})
		if err != nil {
			return nil, err
		}
		actorCallbacks[generation] = endpoint.Binding()
		mux.Handle("POST /actions/tooltip-actor-"+generation, app.EventHandler(endpoint))
	}
	actorModes := map[bool]event.Binding[input.Change]{}
	for _, explicit := range []bool{false, true} {
		path := "/actions/tooltip-actor"
		if explicit {
			path += "-z"
		}
		endpoint, err := event.NewEndpoint[input.Change](path, func(_ context.Context, v input.Change) (event.Result, error) {
			switch v.Value {
			case "show", "hide":
				return event.Result{Commands: []event.Command{event.Send(state.Set(demos.TooltipActorOpen, v.Value == "show"))}}, nil
			case "show-a":
				return event.Result{Commands: []event.Command{event.Send(state.Set(demos.TooltipActorA, true))}}, nil
			}
			result := event.Result{Fragments: []event.Fragment{event.Replace("tooltip-actor-members", demos.TooltipActorMembers(v.Value, actorCallbacks["g1"], actorCallbacks["g2"], explicit))}}
			if v.Value == "g2" || v.Value == "pair-g2" {
				result.Commands = []event.Command{event.Send(state.Set(demos.TooltipActorOpen, false))}
			}
			return result, nil
		}, event.WithRegions("tooltip-actor-members"))
		if err != nil {
			return nil, err
		}
		actorModes[explicit] = endpoint.Binding()
		mux.Handle("POST "+path, app.EventHandler(endpoint))
	}

	variantRegion, err := event.NewEndpoint[input.Change]("/actions/variant-region", func(_ context.Context, _ input.Change) (event.Result, error) {
		return event.Result{Fragments: []event.Fragment{event.Replace("variant-region", demos.VariantRegionBody()), event.Replace("variant-unique-region", demos.VariantUniqueBody())}}, nil
	}, event.WithRegions("variant-region", "variant-unique-region"))
	if err != nil {
		return nil, err
	}
	mux.Handle(variantRegion.Path(), app.EventHandler(variantRegion))
	inputUpdate, err := event.NewEndpoint[input.Change]("/actions/input-region", func(_ context.Context, e input.Change) (event.Result, error) {
		regular := event.Replace("input-value-region", demos.InputRegionBody(e.Value, "input-region-value"))
		unique := event.Replace("input-unique-region", demos.InputUniqueBody(e.Value))
		regular.Reset, unique.Reset = e.Value == "reset", e.Value == "reset"
		return event.Result{Fragments: []event.Fragment{regular, unique}}, nil
	}, event.WithRegions("input-value-region", "input-unique-region"))
	if err != nil {
		return nil, err
	}
	mux.Handle(inputUpdate.Path(), app.EventHandler(inputUpdate))
	inputClear, err := event.NewEndpoint[input.Clear]("/actions/input-clear", func(_ context.Context, _ input.Clear) (event.Result, error) {
		return event.Result{Commands: []event.Command{event.Send(state.Set(state.New("input-clear-result", ""), "已收到清除回调"))}}, nil
	})
	if err != nil {
		return nil, err
	}
	mux.Handle(inputClear.Path(), app.EventHandler(inputClear))
	domInput, err := event.NewEndpoint[event.DOMEvent]("/actions/input-dom", func(_ context.Context, e event.DOMEvent) (event.Result, error) {
		raw, err := json.Marshal(e)
		if err != nil {
			return event.Result{}, err
		}
		return event.Result{Commands: []event.Command{event.Send(state.Set(state.New("input-dom-report", ""), string(raw)))}}, nil
	})
	if err != nil {
		return nil, err
	}
	mux.Handle(domInput.Path(), app.EventHandler(domInput))
	enterInput, err := event.NewEndpoint[input.PressEnter]("/actions/input-enter", func(_ context.Context, e input.PressEnter) (event.Result, error) {
		raw, err := json.Marshal(e)
		if err != nil {
			return event.Result{}, err
		}
		return event.Result{Commands: []event.Command{event.Send(state.Set(state.New("input-enter-report", ""), string(raw)))}}, nil
	})
	if err != nil {
		return nil, err
	}
	mux.Handle(enterInput.Path(), app.EventHandler(enterInput))
	methodsRefresh, err := event.NewEndpoint[button.Click]("/actions/input-methods-refresh", func(context.Context, button.Click) (event.Result, error) {
		return event.Result{Fragments: []event.Fragment{event.Replace("input-methods-region", demos.InputMethodsTarget(domInput.Binding(), enterInput.Binding()))}}, nil
	}, event.WithRegions("input-methods-region"))
	if err != nil {
		return nil, err
	}
	mux.Handle(methodsRefresh.Path(), app.EventHandler(methodsRefresh))
	searchInput, err := event.NewEndpoint[input.SearchEvent]("/actions/input-search", func(_ context.Context, e input.SearchEvent) (event.Result, error) {
		raw, err := json.Marshal(e)
		if err != nil {
			return event.Result{}, err
		}
		return event.Result{Commands: []event.Command{event.Send(state.Set(state.New("search-report", ""), string(raw)))}}, nil
	})
	if err != nil {
		return nil, err
	}
	mux.Handle(searchInput.Path(), app.EventHandler(searchInput))
	searchChanged, err := event.NewEndpoint[input.Change]("/actions/input-search-change", func(context.Context, input.Change) (event.Result, error) { return event.Result{}, nil })
	if err != nil {
		return nil, err
	}
	mux.Handle(searchChanged.Path(), app.EventHandler(searchChanged))
	searchCleared, err := event.NewEndpoint[input.Clear]("/actions/input-search-clear", func(context.Context, input.Clear) (event.Result, error) { return event.Result{}, nil })
	if err != nil {
		return nil, err
	}
	mux.Handle(searchCleared.Path(), app.EventHandler(searchCleared))
	searchEntered, err := event.NewEndpoint[input.PressEnter]("/actions/input-search-enter", func(context.Context, input.PressEnter) (event.Result, error) { return event.Result{}, nil })
	if err != nil {
		return nil, err
	}
	mux.Handle(searchEntered.Path(), app.EventHandler(searchEntered))
	searchValues, err := event.NewEndpoint[form.ValuesChange]("/actions/input-search-values", func(context.Context, form.ValuesChange) (event.Result, error) { return event.Result{}, nil })
	if err != nil {
		return nil, err
	}
	mux.Handle(searchValues.Path(), app.EventHandler(searchValues))
	searchRefresh, err := event.NewEndpoint[button.Click]("/actions/input-search-refresh", func(context.Context, button.Click) (event.Result, error) {
		return event.Result{Fragments: []event.Fragment{event.Replace("input-search-region", demos.InputSearchTarget(true, searchInput.Binding()))}}, nil
	}, event.WithRegions("input-search-region"))
	if err != nil {
		return nil, err
	}
	mux.Handle(searchRefresh.Path(), app.EventHandler(searchRefresh))
	affixChanged, err := event.NewEndpoint[affix.Change]("/actions/affix-change", func(_ context.Context, value affix.Change) (event.Result, error) {
		return event.Result{Commands: []event.Command{event.Send(state.Set(state.New("affix79-report", "none"), fmt.Sprint(value.Affixed)))}}, nil
	})
	if err != nil {
		return nil, err
	}
	mux.Handle(affixChanged.Path(), app.EventHandler(affixChanged))
	affixRefresh, err := event.NewEndpoint[button.Click]("/actions/affix-refresh", func(context.Context, button.Click) (event.Result, error) {
		return event.Result{Fragments: []event.Fragment{event.Replace("affix79-doc-region", demos.AffixDocTarget(affixChanged.Binding()))}}, nil
	}, event.WithRegions("affix79-doc-region"))
	if err != nil {
		return nil, err
	}
	mux.Handle(affixRefresh.Path(), app.EventHandler(affixRefresh))
	precisionIDs, err := demos.StylePrecisionIDs()
	if err != nil {
		return nil, err
	}
	precisionRefresh := map[string]event.Binding[button.Click]{}
	precisionSwitch := map[string]event.Binding[button.Click]{}
	precisionPairs, err := demos.StylePrecisionPairs()
	if err != nil {
		return nil, err
	}
	for _, id := range precisionIDs {
		ep, err := event.NewEndpoint[button.Click]("/actions/style-precision-refresh/"+id, func(context.Context, button.Click) (event.Result, error) {
			return event.Result{Fragments: []event.Fragment{event.Replace("precision-region", demos.StylePrecisionTarget(id))}}, nil
		}, event.WithRegions("precision-region"))
		if err != nil {
			return nil, err
		}
		mux.Handle(ep.Path(), app.EventHandler(ep))
		precisionRefresh[id] = ep.Binding()
		if pair, ok := precisionPairs[id]; ok {
			ep, err := event.NewEndpoint[button.Click]("/actions/style-precision-switch/"+id, func(context.Context, button.Click) (event.Result, error) {
				return event.Result{Fragments: []event.Fragment{event.Replace("precision-region", demos.StylePrecisionTarget(pair))}}, nil
			}, event.WithRegions("precision-region"))
			if err != nil {
				return nil, err
			}
			mux.Handle(ep.Path(), app.EventHandler(ep))
			precisionSwitch[id] = ep.Binding()
		}
	}
	buttonProviderRefresh, err := event.NewEndpoint[button.Click]("/actions/button-provider-refresh", func(context.Context, button.Click) (event.Result, error) {
		return event.Result{Fragments: []event.Fragment{event.Replace("button-provider-region", demos.ButtonProviderTarget())}}, nil
	}, event.WithRegions("button-provider-region"))
	if err != nil {
		return nil, err
	}
	mux.Handle(buttonProviderRefresh.Path(), app.EventHandler(buttonProviderRefresh))
	buttonExamples, err := demos.Button(mux, app)
	if err != nil {
		return nil, err
	}
	if err = attachButtonSources(buttonExamples); err != nil {
		return nil, err
	}
	buttonLoading, err := demos.ButtonLoadingEndpoints(mux, app)
	if err != nil {
		return nil, err
	}
	if err = demos.InputSearchConfigEndpoints(mux, app, searchInput.Binding()); err != nil {
		return nil, err
	}
	otps, err := demos.InputOTPEndpoints(mux, app)
	if err != nil {
		return nil, err
	}
	textareaAudit, err := demos.InputTextAreaAuditEndpoints(mux, app)
	if err != nil {
		return nil, err
	}
	otpAudit, err := demos.InputOTPAuditEndpoints(mux, app)
	if err != nil {
		return nil, err
	}

	textAreas, err := demos.InputTextAreaEndpoints(mux, app)
	if err != nil {
		return nil, err
	}
	passwordAudit, err := demos.InputPasswordAuditEndpoints(mux, app)
	if err != nil {
		return nil, err
	}
	passwords, err := demos.InputPasswordEndpoints(mux, app)
	if err != nil {
		return nil, err
	}
	searchClones, err := demos.InputSearchCloneEndpoints(mux, app)
	if err != nil {
		return nil, err
	}
	countChanged, err := event.NewEndpoint[input.Change]("/actions/input-count-change", func(_ context.Context, e input.Change) (event.Result, error) {
		return event.Result{Commands: []event.Command{event.Send(state.Set(state.New("input-count-report", ""), e.Value))}}, nil
	})
	if err != nil {
		return nil, err
	}
	mux.Handle(countChanged.Path(), app.EventHandler(countChanged))
	countRefresh, err := event.NewEndpoint[button.Click]("/actions/input-count-refresh", func(context.Context, button.Click) (event.Result, error) {
		return event.Result{Fragments: []event.Fragment{event.Replace("input-count-region", demos.InputCountTarget(true))}}, nil
	}, event.WithRegions("input-count-region"))
	if err != nil {
		return nil, err
	}
	mux.Handle(countRefresh.Path(), app.EventHandler(countRefresh))
	auditDOM, err := event.NewEndpoint[event.DOMEvent]("/actions/input-audit-dom", func(context.Context, event.DOMEvent) (event.Result, error) { return event.Result{}, nil })
	if err != nil {
		return nil, err
	}
	mux.Handle(auditDOM.Path(), app.EventHandler(auditDOM))
	auditChange, err := event.NewEndpoint[input.Change]("/actions/input-audit-change", func(context.Context, input.Change) (event.Result, error) { return event.Result{}, nil })
	if err != nil {
		return nil, err
	}
	mux.Handle(auditChange.Path(), app.EventHandler(auditChange))
	auditClear, err := event.NewEndpoint[input.Clear]("/actions/input-audit-clear", func(context.Context, input.Clear) (event.Result, error) { return event.Result{}, nil })
	if err != nil {
		return nil, err
	}
	mux.Handle(auditClear.Path(), app.EventHandler(auditClear))
	if err = demos.InputCountAuditEndpoints(mux, app, auditDOM.Binding(), auditChange.Binding(), auditClear.Binding()); err != nil {
		return nil, err
	}
	selectIntegrationRef, err := demos.SelectIntegrationRefEndpoint()
	if err != nil {
		return nil, err
	}
	mux.Handle(selectIntegrationRef.Path(), app.EventHandler(selectIntegrationRef))
	descriptionsAudit, err := demos.DescriptionsAudit(mux, app)
	if err != nil {
		return nil, err
	}
	segmentedAudit, err := demos.SegmentedAudit(mux, app)
	if err != nil {
		return nil, err
	}
	stepsAudit, err := demos.StepsAudit(mux, app)
	if err != nil {
		return nil, err
	}
	timelineAudit, err := demos.TimelineAudit(mux, app)
	if err != nil {
		return nil, err
	}
	statisticAudit, err := demos.StatisticAudit(mux, app)
	if err != nil {
		return nil, err
	}
	watermarkAudit, err := demos.WatermarkAudit(mux, app)
	if err != nil {
		return nil, err
	}
	popconfirmScenes, err := demos.PopconfirmScenarios(mux, app)
	if err != nil {
		return nil, err
	}
	splitterAudit, err := demos.SplitterAudit(mux, app)
	if err != nil {
		return nil, err
	}
	drawerAudit, err := demos.DrawerAudit(mux, app)
	if err != nil {
		return nil, err
	}
	sliderAudit, err := demos.SliderAudit(mux, app)
	if err != nil {
		return nil, err
	}
	queryAndEdit, err := demos.QueryAndEdit(mux, app)
	if err != nil {
		return nil, err
	}
	bookingCapabilities, err := demos.BookingCapabilities(mux, app)
	if err != nil {
		return nil, err
	}
	dateCapabilities, err := demos.DateCapabilities(mux, app)
	if err != nil {
		return nil, err
	}
	transferCapabilities, err := demos.TransferCapabilities(mux, app)
	if err != nil {
		return nil, err
	}
	imageCapabilities, err := demos.ImageCapabilities(mux, app)
	if err != nil {
		return nil, err
	}
	capabilityScenarios := map[string]demos.Scenario{
		"/components/table":       queryAndEdit,
		"/components/form":        bookingCapabilities,
		"/components/date-picker": dateCapabilities,
		"/components/transfer":    transferCapabilities,
		"/components/image":       imageCapabilities,
		"/configuration":          demos.PopupCapabilities(),
	}
	fieldsWorkflow, err := demos.WorkflowFields(mux, app)
	if err != nil {
		return nil, err
	}
	overlayWorkflow, err := demos.WorkflowOverlays(mux, app)
	if err != nil {
		return nil, err
	}
	activationWorkflow, err := demos.WorkflowActivation(mux, app)
	if err != nil {
		return nil, err
	}
	branchWorkflow, err := demos.WorkflowBranches(mux, app)
	if err != nil {
		return nil, err
	}
	displayWorkflow, themeWorkflow := demos.WorkflowDisplay(), demos.WorkflowThemes()
	workflowScenarios := map[string]demos.Scenario{
		"/components/form": fieldsWorkflow, "/components/select": fieldsWorkflow, "/components/autocomplete": fieldsWorkflow,
		"/components/tree": branchWorkflow, "/components/tree-select": branchWorkflow, "/components/cascader": branchWorkflow,
		"/components/modal": overlayWorkflow, "/components/drawer": overlayWorkflow,
		"/components/tabs": activationWorkflow, "/components/menu": activationWorkflow, "/components/tooltip": activationWorkflow, "/components/popover": activationWorkflow,
		"/components/carousel": displayWorkflow, "/components/typography": displayWorkflow,
		"/components/flex": themeWorkflow, "/components/empty": themeWorkflow, "/components/skeleton": themeWorkflow,
	}
	tableAudit, err := demos.TableAudit(mux, app)
	if err != nil {
		return nil, err
	}
	tableScenes, err := demos.TableScenarios(mux, app)
	if err != nil {
		return nil, err
	}
	tableSummaryScenes, err := demos.TableSummaryScenarios(mux, app)
	if err != nil {
		return nil, err
	}
	tableStickyScenes, err := demos.TableStickyScenarios(mux, app)
	if err != nil {
		return nil, err
	}
	tableCellScenes, err := demos.TableCellScenarios(mux, app)
	if err != nil {
		return nil, err
	}
	tableSelectionScenes, err := demos.TableSelectionScenarios(mux, app)
	if err != nil {
		return nil, err
	}
	tableVirtualScenes, err := demos.TableVirtualScenarios(mux, app)
	if err != nil {
		return nil, err
	}
	tableSelectionContentScenes, err := demos.TableSelectionContentScenarios(mux, app)
	if err != nil {
		return nil, err
	}
	tableFilterScenes, err := demos.TableFiltersScenarios(mux, app)
	if err != nil {
		return nil, err
	}
	messageAudit, err := demos.MessageAudit(mux, app)
	if err != nil {
		return nil, err
	}
	messageScenes, err := demos.MessageScenarios(mux, app)
	if err != nil {
		return nil, err
	}
	treeSelectAudit, err := demos.TreeSelectAudit(mux, app)
	if err != nil {
		return nil, err
	}
	treeSelectScenes, err := demos.TreeSelectScenarios(mux, app)
	if err != nil {
		return nil, err
	}
	cascaderAudit, err := demos.CascaderAudit(mux, app)
	if err != nil {
		return nil, err
	}
	cascaderScenes, err := demos.CascaderScenarios(mux, app)
	if err != nil {
		return nil, err
	}
	listyAudit, err := demos.ListyAudit(mux, app)
	if err != nil {
		return nil, err
	}
	listyScenes, err := demos.ListyScenarios(mux, app)
	if err != nil {
		return nil, err
	}
	colorPickerAudit, err := demos.ColorPickerAudit(mux, app)
	if err != nil {
		return nil, err
	}
	colorPickerScenes, err := demos.ColorPickerScenarios(mux, app)
	if err != nil {
		return nil, err
	}
	listAudit, err := demos.ListAudit(mux, app)
	if err != nil {
		return nil, err
	}
	masonryAudit, err := demos.MasonryAudit(mux, app)
	if err != nil {
		return nil, err
	}
	datePickerScenes, err := demos.DatePickerScenarios(mux, app)
	if err != nil {
		return nil, err
	}
	datePickerModeScenes, err := demos.DatePickerModesScenarios(mux, app)
	if err != nil {
		return nil, err
	}
	datePickerScenes = append(datePickerScenes, datePickerModeScenes...)
	datePickerPeriodScenes, err := demos.DatePickerPeriodScenarios(mux, app)
	if err != nil {
		return nil, err
	}
	datePickerScenes = append(datePickerScenes, datePickerPeriodScenes...)
	datePickerMaskScenes, err := demos.DatePickerMaskScenarios(mux, app)
	if err != nil {
		return nil, err
	}
	datePickerScenes = append(datePickerScenes, datePickerMaskScenes...)
	datePickerAudit, err := demos.DatePickerAudit(mux, app)
	if err != nil {
		return nil, err
	}
	datePickerMultipleAudit, err := demos.DatePickerMultipleAudit(mux, app)
	if err != nil {
		return nil, err
	}
	datePickerRangeAudit, err := demos.DatePickerRangeAudit(mux, app)
	if err != nil {
		return nil, err
	}
	timePickerScenes, err := demos.TimePickerScenarios(mux, app)
	if err != nil {
		return nil, err
	}
	timePickerAudit, err := demos.TimePickerAudit(mux, app)
	if err != nil {
		return nil, err
	}
	calendarScenes, err := demos.CalendarScenarios(mux, app)
	if err != nil {
		return nil, err
	}
	calendarAudit, err := demos.CalendarAudit(mux, app)
	if err != nil {
		return nil, err
	}
	tourScenes, err := demos.TourScenarios(mux, app)
	if err != nil {
		return nil, err
	}
	tourAudit, err := demos.TourAudit(mux, app)
	if err != nil {
		return nil, err
	}
	carouselScenes, err := demos.CarouselScenarios(mux, app)
	if err != nil {
		return nil, err
	}
	carouselAudit, err := demos.CarouselAudit(mux, app)
	if err != nil {
		return nil, err
	}
	mentionsScenes, err := demos.MentionsScenarios(mux, app)
	if err != nil {
		return nil, err
	}
	mentionsAudit, err := demos.MentionsAudit(mux, app)
	if err != nil {
		return nil, err
	}
	autocompleteScenes, err := demos.AutoCompleteScenarios(mux, app)
	if err != nil {
		return nil, err
	}
	autocompleteAudit, err := demos.AutoCompleteAudit(mux, app)
	if err != nil {
		return nil, err
	}
	transferScenes, err := demos.TransferScenarios(mux, app)
	if err != nil {
		return nil, err
	}
	transferAudit, err := demos.TransferAudit(mux, app)
	if err != nil {
		return nil, err
	}
	notificationScenes, err := demos.NotificationScenarios(mux, app)
	if err != nil {
		return nil, err
	}
	notificationAudit, err := demos.NotificationAudit(mux, app)
	if err != nil {
		return nil, err
	}
	imageAudit, err := demos.ImageAudit(mux, app)
	if err != nil {
		return nil, err
	}
	imageScenes, err := demos.ImageScenarios(mux, app)
	if err != nil {
		return nil, err
	}
	typographyAudit, err := demos.TypographyAudit(mux, app)
	if err != nil {
		return nil, err
	}
	typographyScenes, err := demos.TypographyScenarios(mux, app)
	if err != nil {
		return nil, err
	}
	masonryScenes, err := demos.MasonryScenarios(mux, app)
	if err != nil {
		return nil, err
	}
	listScenes, err := demos.ListScenarios(mux, app)
	if err != nil {
		return nil, err
	}
	treeAudit, err := demos.TreeAudit(mux, app)
	if err != nil {
		return nil, err
	}
	inputNumberAudit, err := demos.InputNumberAudit(mux, app)
	if err != nil {
		return nil, err
	}
	modalAudit, err := demos.ModalAudit(mux, app)
	if err != nil {
		return nil, err
	}
	modalScenes, err := demos.ModalScenarios(mux, app)
	if err != nil {
		return nil, err
	}
	modalMethodScenes, err := demos.ModalMethodScenarios(mux, app)
	if err != nil {
		return nil, err
	}
	modalMethodAudit, err := demos.ModalMethodAudit(mux, app)
	if err != nil {
		return nil, err
	}
	appScenes, err := demos.AppScenarios(mux, app)
	if err != nil {
		return nil, err
	}
	appAudit, err := demos.AppAudit(mux, app)
	if err != nil {
		return nil, err
	}
	uploadScenes, err := demos.UploadScenarios(mux, app)
	if err != nil {
		return nil, err
	}
	uploadInputScenes, err := demos.UploadInputScenarios(mux, app)
	if err != nil {
		return nil, err
	}
	uploadPictureScenes, err := demos.UploadPictureScenarios(mux, app)
	if err != nil {
		return nil, err
	}
	uploadContentScenes, err := demos.UploadContentScenarios(mux, app)
	if err != nil {
		return nil, err
	}
	uploadAsyncScenes, err := demos.UploadAsyncScenarios(mux, app)
	if err != nil {
		return nil, err
	}
	uploadRequestScenes, err := demos.UploadRequestScenarios(mux, app)
	if err != nil {
		return nil, err
	}
	uploadTransformScenes, err := demos.UploadTransformScenarios(mux, app)
	if err != nil {
		return nil, err
	}
	uploadCustomRequestScenes, err := demos.UploadCustomRequestScenarios(mux, app)
	if err != nil {
		return nil, err
	}
	uploadPreviewScenes, err := demos.UploadPreviewScenarios(mux, app)
	if err != nil {
		return nil, err
	}
	uploadRefScenes, err := demos.UploadRefScenarios(mux, app)
	if err != nil {
		return nil, err
	}
	uploadProgressScenes, err := demos.UploadProgressScenarios(mux, app)
	if err != nil {
		return nil, err
	}
	uploadDefaultOptionsScenes, err := demos.UploadDefaultOptionsScenarios(mux, app)
	if err != nil {
		return nil, err
	}
	uploadAudit, err := demos.UploadAudit(mux, app)
	if err != nil {
		return nil, err
	}
	paginationAudit, err := demos.PaginationAudit(mux, app)
	if err != nil {
		return nil, err
	}
	paginationScenes, err := demos.PaginationScenarios(mux, app)
	if err != nil {
		return nil, err
	}
	popconfirmAudit, err := demos.PopconfirmAudit(mux, app)
	if err != nil {
		return nil, err
	}
	breadcrumbAudit, err := demos.BreadcrumbAudit(mux, app)
	if err != nil {
		return nil, err
	}
	dropdownAudit, err := demos.DropdownAudit(mux, app)
	if err != nil {
		return nil, err
	}
	backTopAudit, err := demos.BackTopAudit(mux, app)
	if err != nil {
		return nil, err
	}
	menuAudit, err := demos.MenuAudit(mux, app)
	if err != nil {
		return nil, err
	}
	rateScenes, err := demos.RateScenarios(mux, app)
	if err != nil {
		return nil, err
	}
	rateAudit, err := demos.RateAudit(mux, app)
	if err != nil {
		return nil, err
	}
	anchorAudit, err := demos.AnchorAudit(mux, app)
	if err != nil {
		return nil, err
	}
	collapseAudit, err := demos.CollapseAudit(mux, app)
	if err != nil {
		return nil, err
	}
	borderBeamAudit, err := demos.BorderBeamAudit(mux, app)
	if err != nil {
		return nil, err
	}
	qrcodeAudit, err := demos.QRCodeAudit(mux, app)
	if err != nil {
		return nil, err
	}
	qrcodeNormal, err := demos.QRCodeScenarios(mux, app)
	if err != nil {
		return nil, err
	}
	floatButtonAudit, err := demos.FloatButtonAudit(mux, app)
	if err != nil {
		return nil, err
	}
	selectContentScenarios, err := demos.SelectContentScenarios(mux, app)
	if err != nil {
		return nil, err
	}
	selectSearchAudit, selectSearchNormal, err := demos.SelectSearchScenarios(mux, app)
	if err != nil {
		return nil, err
	}
	selectModelEvents, err := demos.SelectModelEventsAudit(mux, app)
	if err != nil {
		return nil, err
	}
	selectRendererScenes, err := demos.SelectRendererScenarios(mux, app)
	if err != nil {
		return nil, err
	}
	selectRendererAudit, err := demos.SelectRendererAudit(mux, app)
	if err != nil {
		return nil, err
	}
	selectContentEntryAudit, err := demos.SelectContentEntryAudit(mux, app)
	if err != nil {
		return nil, err
	}
	selectThemeWidthAudit, err := demos.SelectContentThemeWidthAudit(mux, app)
	if err != nil {
		return nil, err
	}
	selectContentEntryAudit = append(selectContentEntryAudit, selectThemeWidthAudit...)
	selectThemeRollbackAudit, err := demos.SelectContentThemeRollbackAudit(mux, app)
	if err != nil {
		return nil, err
	}
	selectContentEntryAudit = append(selectContentEntryAudit, selectThemeRollbackAudit...)
	mux.HandleFunc("GET /audit/select-content-entry", func(w http.ResponseWriter, r *http.Request) {
		var body templ.Component
		for _, scene := range selectContentEntryAudit {
			if scene.ID == "select90-"+r.URL.Query().Get("profile")+"-demo" {
				body = scene.Content
				break
			}
		}
		if body == nil {
			http.NotFound(w, r)
			return
		}
		nonce := rand.Text()
		w.Header().Set("Content-Security-Policy", "default-src 'self'; script-src 'nonce-"+nonce+"' 'strict-dynamic'; style-src 'self' 'nonce-"+nonce+"'; style-src-attr 'none'; connect-src 'self'; img-src 'self' data:; base-uri 'self'")
		templ.Handler(app.Document(antgo.PageProps{Title: "Select content entry audit · AntGo UI", Lang: "zh-CN", Nonce: nonce, Config: config.Props{Locale: locale.ZhCN()}}, body)).ServeHTTP(w, r)
	})
	mux.HandleFunc("GET /audit/select-renderer", func(w http.ResponseWriter, r *http.Request) {
		var body templ.Component
		for _, scene := range selectRendererAudit {
			if scene.ID == "select89-renderer-"+r.URL.Query().Get("profile")+"-demo" {
				body = scene.Content
				break
			}
		}
		if body == nil {
			http.NotFound(w, r)
			return
		}
		nonce := rand.Text()
		w.Header().Set("Content-Security-Policy", "default-src 'self'; script-src 'nonce-"+nonce+"' 'strict-dynamic'; style-src 'self' 'nonce-"+nonce+"'; style-src-attr 'none'; connect-src 'self'; img-src 'self' data:; base-uri 'self'")
		templ.Handler(app.Document(antgo.PageProps{Title: "Select Go renderer audit · AntGo UI", Lang: "zh-CN", Nonce: nonce, Config: config.Props{Locale: locale.ZhCN()}}, body)).ServeHTTP(w, r)
	})
	mux.HandleFunc("GET /audit/select-model-events", func(w http.ResponseWriter, r *http.Request) {
		var body templ.Component
		for _, scene := range selectModelEvents {
			if scene.ID == "select89-"+r.URL.Query().Get("profile")+"-demo" {
				body = scene.Content
				break
			}
		}
		if body == nil {
			http.NotFound(w, r)
			return
		}
		nonce := rand.Text()
		w.Header().Set("Content-Security-Policy", "default-src 'self'; script-src 'nonce-"+nonce+"' 'strict-dynamic'; style-src 'self' 'nonce-"+nonce+"'; style-src-attr 'none'; connect-src 'self'; img-src 'self' data:; base-uri 'self'")
		templ.Handler(app.Document(antgo.PageProps{Title: "Select model and event audit · AntGo UI", Lang: "zh-CN", Nonce: nonce, Config: config.Props{Locale: locale.ZhCN()}}, body)).ServeHTTP(w, r)
	})
	mux.HandleFunc("GET /audit/select-search", func(w http.ResponseWriter, r *http.Request) {
		scene, ok := selectSearchAudit[r.URL.Query().Get("profile")]
		if !ok {
			http.NotFound(w, r)
			return
		}
		nonce := rand.Text()
		w.Header().Set("Content-Security-Policy", "default-src 'self'; script-src 'nonce-"+nonce+"' 'strict-dynamic'; style-src 'self' 'nonce-"+nonce+"'; style-src-attr 'none'; connect-src 'self'; img-src 'self' data:; base-uri 'self'")
		templ.Handler(app.Document(antgo.PageProps{Title: "Select search audit · AntGo UI", Lang: "zh-CN", Nonce: nonce, Config: config.Props{Locale: locale.ZhCN()}}, scene.Content)).ServeHTTP(w, r)
	})
	for _, route := range documentRoutes() {
		pattern := "GET " + route
		if route == "/" {
			pattern = "GET /{$}"
		}
		mux.HandleFunc(pattern, func(w http.ResponseWriter, r *http.Request) {
			if r.URL.Path != route {
				http.NotFound(w, r)
				return
			}
			query := r.URL.Query()
			if query.Has("theme") {
				// Keep bookmarks and shared demo links usable without changing the visitor's preference.
				query.Del("theme")
				target := route
				if len(query) != 0 {
					target += "?" + query.Encode()
				}
				http.Redirect(w, r, target, http.StatusFound)
				return
			}
			w.Header().Set("Accept-CH", colorSchemeHint)
			w.Header().Set("Vary", "Cookie, "+colorSchemeHint)
			w.Header().Set("Cache-Control", "private, no-cache")
			if page := showcases[route]; page.public(query) {
				scenes := page.examples(query.Get("example"))
				if len(scenes) == 0 {
					http.NotFound(w, r)
					return
				}
				nav, props := documentProps(w, r, page.Name, config.Props{Locale: locale.ZhCN()}, page)
				serveDocument(w, r, app, props, layout(documentation(nav), page.Name, c, scenes), devScript)
				return
			}
			title := map[string]string{"/": "概览", overviewRoute: "组件总览", "/getting-started": "快速开始", "/rendering": "渲染模式", "/components/button": "Button 按钮", "/runtime": "状态与事件", "/regions": "局部更新", "/themes": "主题与配置", "/themes/region": "主题与区域更新", "/conformance": "兼容性覆盖"}[route]
			var scenarios []demos.Scenario
			if route == "/components/button" {
				selected := query.Get("example")
				scenarios = buttonExamples
				// Keep old single-example links, but expose test fixtures only on audit pages.
				_, found := componentExample(route, selected, scenarios)
				switch {
				case query.Get("audit") == "provider" || strings.HasPrefix(selected, "button-provider-") || strings.HasPrefix(selected, "provider-"):
					title = "Button 样式回归测试"
					providerScenarios, err := demos.ButtonProvider(buttonProviderRefresh.Binding())
					if err != nil {
						http.Error(w, err.Error(), 500)
						return
					}
					scenarios = providerScenarios
				case query.Get("audit") == "appearance" || (selected != "" && !found):
					scenarios = demos.ButtonFixtures()
					scenarios = append(scenarios, demos.ButtonAppearance()...)
					scenarios = append(scenarios, demos.ButtonLoadingDemo(buttonLoading))
				}
			}
			if route == "/components/descriptions" {
				title = "Descriptions"
				scenarios = demos.DescriptionsScenarios()
				if r.URL.Query().Get("audit") == "descriptions" {
					scenarios = nil
					for _, scene := range descriptionsAudit {
						if scene.ID == "descriptions-"+r.URL.Query().Get("profile")+"-demo" {
							scenarios = []demos.Scenario{scene}
							break
						}
					}
					if len(scenarios) == 0 {
						http.NotFound(w, r)
						return
					}
				}
			}
			if route == "/components/segmented" {
				title = "Segmented"
				scenarios = demos.SegmentedScenarios()
				if r.URL.Query().Get("audit") == "segmented" {
					scenarios = nil
					for _, scene := range segmentedAudit {
						if scene.ID == "segmented-"+r.URL.Query().Get("profile")+"-demo" {
							scenarios = []demos.Scenario{scene}
							break
						}
					}
					if len(scenarios) == 0 {
						http.NotFound(w, r)
						return
					}
				}
			}
			if route == "/components/steps" {
				title = "Steps"
				scenarios = demos.StepsScenarios()
				if r.URL.Query().Get("audit") == "steps" {
					scenarios = nil
					for _, scene := range stepsAudit {
						if scene.ID == "steps-"+r.URL.Query().Get("profile")+"-demo" {
							scenarios = []demos.Scenario{scene}
							break
						}
					}
					if len(scenarios) == 0 {
						http.NotFound(w, r)
						return
					}
				}
			}
			if route == "/components/timeline" {
				title = "Timeline"
				scenarios = demos.TimelineScenarios()
				if r.URL.Query().Get("audit") == "timeline" {
					scenarios = nil
					for _, scene := range timelineAudit {
						if scene.ID == "timeline-"+r.URL.Query().Get("profile")+"-demo" {
							scenarios = []demos.Scenario{scene}
							break
						}
					}
					if len(scenarios) == 0 {
						http.NotFound(w, r)
						return
					}
				}
			}
			if route == "/components/statistic" {
				title = "Statistic"
				scenarios = demos.StatisticScenarios()
				if r.URL.Query().Get("audit") == "statistic" {
					scenarios = nil
					for _, scene := range statisticAudit {
						if scene.ID == "statistic-"+r.URL.Query().Get("profile")+"-demo" {
							scenarios = []demos.Scenario{scene}
							break
						}
					}
					if len(scenarios) == 0 {
						http.NotFound(w, r)
						return
					}
				}
			}
			if route == "/components/watermark" {
				title = "Watermark"
				scenarios = demos.WatermarkScenarios()
				if r.URL.Query().Get("audit") == "watermark" {
					scenarios = nil
					for _, scene := range watermarkAudit {
						if scene.ID == "watermark-"+r.URL.Query().Get("profile")+"-demo" {
							scenarios = []demos.Scenario{scene}
							break
						}
					}
					if len(scenarios) == 0 {
						http.NotFound(w, r)
						return
					}
				}
			}
			if route == "/components/qr-code" {
				title = "QRCode"
				scenarios = qrcodeNormal
				if r.URL.Query().Get("audit") == "qrcode" {
					scenarios = nil
					for _, scene := range qrcodeAudit {
						if scene.ID == "qrcode-"+r.URL.Query().Get("profile")+"-demo" {
							scenarios = []demos.Scenario{scene}
							break
						}
					}
					if len(scenarios) == 0 {
						http.NotFound(w, r)
						return
					}
				}
			}
			if route == "/components/border-beam" {
				title = "BorderBeam"
				scenarios = demos.BorderBeamScenarios()
				if r.URL.Query().Get("audit") == "borderbeam" {
					scenarios = nil
					for _, scene := range borderBeamAudit {
						if scene.ID == "borderbeam-"+r.URL.Query().Get("profile")+"-demo" {
							scenarios = []demos.Scenario{scene}
							break
						}
					}
					if len(scenarios) == 0 {
						http.NotFound(w, r)
						return
					}
				}
			}
			if route == "/components/slider" {
				title = "Slider"
				scenarios = demos.SliderScenarios()
				if r.URL.Query().Get("audit") == "slider" {
					scenarios = nil
					for _, scene := range sliderAudit {
						if scene.ID == "slider-"+r.URL.Query().Get("profile")+"-demo" {
							scenarios = append(scenarios, scene)
						}
					}
					if len(scenarios) == 0 {
						http.NotFound(w, r)
						return
					}
				}
			}
			if route == "/components/date-picker" {
				title = "DatePicker"
				scenarios = datePickerScenes
				if examples := r.URL.Query().Get("examples"); examples == "range" || examples == "multiple" {
					scenarios = nil
					for _, scene := range datePickerScenes {
						if strings.HasPrefix(scene.ID, "datepicker-"+examples+"-") {
							scenarios = append(scenarios, scene)
						}
					}
				}
				if selected := r.URL.Query().Get("modes"); selected != "" {
					scenarios = nil
					for _, scene := range datePickerModeScenes {
						if selected == "normal" || scene.ID == "datepicker-modes-"+selected {
							scenarios = append(scenarios, scene)
						}
					}
					if len(scenarios) == 0 {
						http.NotFound(w, r)
						return
					}
				}
				if selected := r.URL.Query().Get("periods"); selected != "" {
					scenarios = nil
					for _, scene := range datePickerPeriodScenes {
						if selected == "normal" || scene.ID == "datepicker-period-"+selected {
							scenarios = append(scenarios, scene)
						}
					}
					if len(scenarios) == 0 {
						http.NotFound(w, r)
						return
					}
				}
				if selected := r.URL.Query().Get("masks"); selected != "" {
					scenarios = nil
					for _, scene := range datePickerMaskScenes {
						if selected == "normal" || scene.ID == "datepicker-mask-"+selected {
							scenarios = append(scenarios, scene)
						}
					}
					if len(scenarios) == 0 {
						http.NotFound(w, r)
						return
					}
				}
				if r.URL.Query().Get("audit") == "datepicker" {
					scenarios = nil
					for _, scene := range datePickerAudit {
						if scene.ID == "datepicker-"+r.URL.Query().Get("profile")+"-demo" {
							scenarios = append(scenarios, scene)
						}
					}
					if len(scenarios) == 0 {
						http.NotFound(w, r)
						return
					}
				}
				if r.URL.Query().Get("audit") == "datepicker-multiple" {
					scenarios = nil
					for _, scene := range datePickerMultipleAudit {
						if scene.ID == "datepicker-multiple-"+r.URL.Query().Get("profile")+"-demo" {
							scenarios = append(scenarios, scene)
						}
					}
					if len(scenarios) == 0 {
						http.NotFound(w, r)
						return
					}
				}
				if r.URL.Query().Get("audit") == "datepicker-range" {
					scenarios = nil
					for _, scene := range datePickerRangeAudit {
						if scene.ID == "datepicker-range-"+r.URL.Query().Get("profile")+"-demo" {
							scenarios = append(scenarios, scene)
						}
					}
					if len(scenarios) == 0 {
						http.NotFound(w, r)
						return
					}
				}
			}
			if route == "/components/time-picker" {
				title = "TimePicker"
				scenarios = timePickerScenes
				if r.URL.Query().Get("audit") == "timepicker" {
					scenarios = nil
					for _, scene := range timePickerAudit {
						if scene.ID == "timepicker-"+r.URL.Query().Get("profile")+"-demo" {
							scenarios = append(scenarios, scene)
						}
					}
					if len(scenarios) == 0 {
						http.NotFound(w, r)
						return
					}
				}
			}
			if route == "/components/calendar" {
				title = "Calendar"
				scenarios = calendarScenes
				if r.URL.Query().Get("audit") == "calendar" {
					scenarios = nil
					for _, scene := range calendarAudit {
						if scene.ID == "calendar-"+r.URL.Query().Get("profile")+"-demo" {
							scenarios = append(scenarios, scene)
						}
					}
					if len(scenarios) == 0 {
						http.NotFound(w, r)
						return
					}
				}
			}
			if route == "/components/tour" {
				title = "Tour"
				scenarios = tourScenes
				if r.URL.Query().Get("audit") == "tour" {
					scenarios = nil
					for _, scene := range tourAudit {
						if scene.ID == "tour-"+r.URL.Query().Get("profile")+"-demo" {
							scenarios = append(scenarios, scene)
						}
					}
					if len(scenarios) == 0 {
						http.NotFound(w, r)
						return
					}
				}
			}
			if route == "/components/carousel" {
				title = "Carousel"
				scenarios = carouselScenes
				if r.URL.Query().Get("audit") == "carousel" {
					scenarios = nil
					for _, scene := range carouselAudit {
						if scene.ID == "carousel-"+r.URL.Query().Get("profile")+"-demo" {
							scenarios = append(scenarios, scene)
						}
					}
					if len(scenarios) == 0 {
						http.NotFound(w, r)
						return
					}
				}
			}
			if route == "/components/mentions" {
				title = "Mentions"
				scenarios = mentionsScenes
				if r.URL.Query().Get("audit") == "mentions" {
					scenarios = nil
					for _, scene := range mentionsAudit {
						if scene.ID == "mentions-"+r.URL.Query().Get("profile")+"-demo" {
							scenarios = append(scenarios, scene)
						}
					}
					if len(scenarios) == 0 {
						http.NotFound(w, r)
						return
					}
				}
			}
			if route == "/components/autocomplete" {
				title = "AutoComplete"
				scenarios = autocompleteScenes
				if r.URL.Query().Get("audit") == "autocomplete" {
					scenarios = nil
					for _, scene := range autocompleteAudit {
						if scene.ID == "autocomplete-"+r.URL.Query().Get("profile")+"-demo" {
							scenarios = append(scenarios, scene)
						}
					}
					if len(scenarios) == 0 {
						http.NotFound(w, r)
						return
					}
				}
			}
			if route == "/components/transfer" {
				title = "Transfer"
				scenarios = transferScenes
				if r.URL.Query().Get("audit") == "transfer" {
					scenarios = nil
					for _, scene := range transferAudit {
						if scene.ID == "transfer-"+r.URL.Query().Get("profile")+"-demo" {
							scenarios = append(scenarios, scene)
						}
					}
					if len(scenarios) == 0 {
						http.NotFound(w, r)
						return
					}
				}
			}
			if route == "/components/notification" {
				title = "Notification"
				scenarios = notificationScenes
				if r.URL.Query().Get("audit") == "notification" {
					scenarios = nil
					for _, scene := range notificationAudit {
						if scene.ID == "notification-"+r.URL.Query().Get("profile")+"-demo" {
							scenarios = append(scenarios, scene)
						}
					}
					if len(scenarios) == 0 {
						http.NotFound(w, r)
						return
					}
				}
			}
			if route == "/components/image" {
				title = "Image"
				scenarios = imageScenes
				if r.URL.Query().Get("audit") == "image" {
					scenarios = nil
					for _, scene := range imageAudit {
						if scene.ID == "image-"+r.URL.Query().Get("profile")+"-demo" {
							scenarios = append(scenarios, scene)
						}
					}
					if len(scenarios) == 0 {
						http.NotFound(w, r)
						return
					}
				}
			}
			if route == "/components/typography" {
				title = "Typography"
				scenarios = typographyScenes
				if r.URL.Query().Get("audit") == "typography" {
					scenarios = nil
					for _, scene := range typographyAudit {
						if scene.ID == "typography-"+r.URL.Query().Get("profile")+"-demo" {
							scenarios = append(scenarios, scene)
						}
					}
					if len(scenarios) == 0 {
						http.NotFound(w, r)
						return
					}
				} else if profile := r.URL.Query().Get("copy"); profile != "" {
					scenarios = nil
					for _, scene := range typographyScenes {
						if strings.HasPrefix(scene.ID, "typography-copy-") && (profile == "normal" || scene.ID == "typography-copy-"+profile) {
							scenarios = append(scenarios, scene)
						}
					}
					if len(scenarios) == 0 {
						http.NotFound(w, r)
						return
					}
				}
			}
			if route == "/components/masonry" {
				title = "Masonry"
				scenarios = masonryScenes
				if r.URL.Query().Get("audit") == "masonry" {
					scenarios = nil
					for _, scene := range masonryAudit {
						if scene.ID == "masonry-"+r.URL.Query().Get("profile")+"-demo" {
							scenarios = append(scenarios, scene)
						}
					}
					if len(scenarios) == 0 {
						http.NotFound(w, r)
						return
					}
				}
			}
			if route == "/components/table" {
				title = "Table"
				scenarios = append(append([]demos.Scenario{}, tableScenes...), tableSummaryScenes...)
				scenarios = append(scenarios, tableStickyScenes...)
				scenarios = append(scenarios, tableCellScenes...)
				scenarios = append(scenarios, tableSelectionScenes...)
				scenarios = append(scenarios, tableVirtualScenes...)
				scenarios = append(scenarios, tableSelectionContentScenes...)
				scenarios = append(scenarios, tableFilterScenes...)
				if r.URL.Query().Get("examples") == "normal" {
					scenarios = tableScenes
				}
				if selected := r.URL.Query().Get("summary"); selected != "" {
					scenarios = nil
					for _, scene := range tableSummaryScenes {
						if selected == "normal" || scene.ID == "table-summary-"+selected {
							scenarios = append(scenarios, scene)
						}
					}
					if len(scenarios) == 0 {
						http.NotFound(w, r)
						return
					}
				}
				if selected := r.URL.Query().Get("sticky"); selected != "" {
					scenarios = nil
					for _, scene := range tableStickyScenes {
						if selected == "normal" || scene.ID == "table-sticky-"+selected {
							scenarios = append(scenarios, scene)
						}
					}
					if len(scenarios) == 0 {
						http.NotFound(w, r)
						return
					}
				}
				if selected := r.URL.Query().Get("cells"); selected != "" {
					scenarios = nil
					for _, scene := range tableCellScenes {
						if selected == "normal" || scene.ID == "table-cells-"+selected {
							scenarios = append(scenarios, scene)
						}
					}
					if len(scenarios) == 0 {
						http.NotFound(w, r)
						return
					}
				}
				if selected := r.URL.Query().Get("selection"); selected != "" {
					scenarios = nil
					for _, scene := range tableSelectionScenes {
						if selected == "normal" || scene.ID == "table-selection-"+selected {
							scenarios = append(scenarios, scene)
						}
					}
					if len(scenarios) == 0 {
						http.NotFound(w, r)
						return
					}
				}
				if selected := r.URL.Query().Get("virtual"); selected != "" {
					scenarios = nil
					for _, scene := range tableVirtualScenes {
						if selected == "normal" || scene.ID == "table-virtual-"+selected {
							scenarios = append(scenarios, scene)
						}
					}
					if len(scenarios) == 0 {
						http.NotFound(w, r)
						return
					}
				}
				if selected := r.URL.Query().Get("selectionContent"); selected != "" {
					scenarios = nil
					for _, scene := range tableSelectionContentScenes {
						if selected == "normal" || scene.ID == "table-selection-content-"+selected {
							scenarios = append(scenarios, scene)
						}
					}
					if len(scenarios) == 0 {
						http.NotFound(w, r)
						return
					}
				}
				if selected := r.URL.Query().Get("filters"); selected != "" {
					scenarios = nil
					for _, scene := range tableFilterScenes {
						if selected == "normal" || scene.ID == "table-filters-"+selected {
							scenarios = append(scenarios, scene)
						}
					}
					if len(scenarios) == 0 {
						http.NotFound(w, r)
						return
					}
				}
				if r.URL.Query().Get("audit") == "table" {
					scenarios = nil
					for _, scene := range tableAudit {
						if scene.ID == "table-"+r.URL.Query().Get("profile")+"-demo" {
							scenarios = append(scenarios, scene)
						}
					}
					if len(scenarios) == 0 {
						http.NotFound(w, r)
						return
					}
				}
			}
			if route == "/components/message" {
				title = "Message"
				scenarios = messageScenes
				if r.URL.Query().Get("audit") == "message" {
					scenarios = nil
					for _, scene := range messageAudit {
						if scene.ID == "message-"+r.URL.Query().Get("profile")+"-demo" {
							scenarios = append(scenarios, scene)
						}
					}
					if len(scenarios) == 0 {
						http.NotFound(w, r)
						return
					}
				}
			}
			if route == "/components/tree-select" {
				title = "TreeSelect"
				scenarios = treeSelectScenes
				if r.URL.Query().Get("audit") == "treeselect" {
					scenarios = nil
					for _, scene := range treeSelectAudit {
						if scene.ID == "treeselect-"+r.URL.Query().Get("profile")+"-demo" {
							scenarios = append(scenarios, scene)
						}
					}
					if len(scenarios) == 0 {
						http.NotFound(w, r)
						return
					}
				}
			}
			if route == "/components/cascader" {
				title = "Cascader"
				scenarios = cascaderScenes
				if r.URL.Query().Get("audit") == "cascader" {
					scenarios = nil
					for _, scene := range cascaderAudit {
						if scene.ID == "cascader-"+r.URL.Query().Get("profile")+"-demo" {
							scenarios = append(scenarios, scene)
						}
					}
					if len(scenarios) == 0 {
						http.NotFound(w, r)
						return
					}
				}
			}
			if route == "/components/listy" {
				title = "Listy"
				scenarios = listyScenes
				if r.URL.Query().Get("audit") == "listy" {
					scenarios = nil
					for _, scene := range listyAudit {
						if scene.ID == "listy-"+r.URL.Query().Get("profile")+"-demo" {
							scenarios = append(scenarios, scene)
						}
					}
					if len(scenarios) == 0 {
						http.NotFound(w, r)
						return
					}
				}
			}
			if route == "/components/color-picker" {
				title = "ColorPicker"
				scenarios = colorPickerScenes
				if r.URL.Query().Get("audit") == "colorpicker" {
					scenarios = nil
					for _, scene := range colorPickerAudit {
						if scene.ID == "colorpicker-"+r.URL.Query().Get("profile")+"-demo" {
							scenarios = append(scenarios, scene)
						}
					}
					if len(scenarios) == 0 {
						http.NotFound(w, r)
						return
					}
				}
			}
			if route == "/components/list" {
				title = "List"
				scenarios = listScenes
				if r.URL.Query().Get("audit") == "list" {
					scenarios = nil
					for _, scene := range listAudit {
						if scene.ID == "list-"+r.URL.Query().Get("profile")+"-demo" {
							scenarios = append(scenarios, scene)
						}
					}
					if len(scenarios) == 0 {
						http.NotFound(w, r)
						return
					}
				}
			}
			if route == "/components/tree" {
				title = "Tree"
				scenarios = demos.TreeScenarios()
				if r.URL.Query().Get("audit") == "tree" {
					scenarios = nil
					for _, scene := range treeAudit {
						if scene.ID == "tree-"+r.URL.Query().Get("profile")+"-demo" {
							scenarios = append(scenarios, scene)
						}
					}
					if len(scenarios) == 0 {
						http.NotFound(w, r)
						return
					}
				}
			}
			if route == "/components/input-number" {
				title = "InputNumber"
				scenarios = demos.InputNumberScenarios()
				if r.URL.Query().Get("audit") == "inputnumber" {
					scenarios = nil
					for _, scene := range inputNumberAudit {
						if scene.ID == "inputnumber-"+r.URL.Query().Get("profile")+"-demo" {
							scenarios = append(scenarios, scene)
						}
					}
					if len(scenarios) == 0 {
						http.NotFound(w, r)
						return
					}
				}
			}
			if route == "/components/app" {
				title = "App"
				scenarios = appScenes
				if r.URL.Query().Get("audit") == "app" {
					scenarios = nil
					for _, scene := range appAudit {
						if scene.ID == "app-"+r.URL.Query().Get("profile")+"-demo" {
							scenarios = []demos.Scenario{scene}
						}
					}
					if len(scenarios) == 0 {
						http.NotFound(w, r)
						return
					}
				}
			}
			if route == "/components/upload" {
				title = "Upload"
				scenarios = append(append(append([]demos.Scenario{}, uploadScenes...), uploadInputScenes...), uploadPictureScenes...)
				scenarios = append(scenarios, uploadContentScenes...)
				scenarios = append(scenarios, uploadAsyncScenes...)
				scenarios = append(scenarios, uploadRequestScenes...)
				scenarios = append(scenarios, uploadTransformScenes...)
				scenarios = append(scenarios, uploadCustomRequestScenes...)
				scenarios = append(scenarios, uploadPreviewScenes...)
				scenarios = append(scenarios, uploadRefScenes...)
				scenarios = append(scenarios, uploadProgressScenes...)
				scenarios = append(scenarios, uploadDefaultOptionsScenes...)
				if inputs := r.URL.Query().Get("inputs"); inputs != "" {
					scenarios = nil
					for _, scene := range uploadInputScenes {
						if inputs == "normal" || scene.ID == "upload-"+inputs {
							scenarios = append(scenarios, scene)
						}
					}
					if len(scenarios) == 0 {
						http.NotFound(w, r)
						return
					}
				}
				if pictures := r.URL.Query().Get("pictures"); pictures != "" {
					scenarios = nil
					for _, scene := range uploadPictureScenes {
						if pictures == "normal" || scene.ID == "upload-picture-"+pictures {
							scenarios = append(scenarios, scene)
						}
					}
					if len(scenarios) == 0 {
						http.NotFound(w, r)
						return
					}
				}
				if selected := r.URL.Query().Get("content"); selected != "" {
					scenarios = nil
					for _, scene := range uploadContentScenes {
						if selected == "normal" || scene.ID == "upload-content-"+selected {
							scenarios = append(scenarios, scene)
						}
					}
					if len(scenarios) == 0 {
						http.NotFound(w, r)
						return
					}
				}
				if selected := r.URL.Query().Get("async"); selected != "" {
					scenarios = nil
					for _, scene := range uploadAsyncScenes {
						if selected == "normal" || scene.ID == "upload-async-"+selected {
							scenarios = append(scenarios, scene)
						}
					}
					if len(scenarios) == 0 {
						http.NotFound(w, r)
						return
					}
				}
				if selected := r.URL.Query().Get("request"); selected != "" {
					scenarios = nil
					for _, scene := range uploadRequestScenes {
						if selected == "normal" || scene.ID == "upload-request-"+selected {
							scenarios = append(scenarios, scene)
						}
					}
					if len(scenarios) == 0 {
						http.NotFound(w, r)
						return
					}
				}
				if selected := r.URL.Query().Get("transform"); selected != "" {
					scenarios = nil
					for _, scene := range uploadTransformScenes {
						if selected == "normal" || scene.ID == "upload-transform-"+selected {
							scenarios = append(scenarios, scene)
						}
					}
					if len(scenarios) == 0 {
						http.NotFound(w, r)
						return
					}
				}
				if selected := r.URL.Query().Get("custom"); selected != "" {
					scenarios = nil
					for _, scene := range uploadCustomRequestScenes {
						if selected == "normal" || scene.ID == "upload-custom-request-"+selected {
							scenarios = append(scenarios, scene)
						}
					}
					if len(scenarios) == 0 {
						http.NotFound(w, r)
						return
					}
				}
				if selected := r.URL.Query().Get("preview"); selected != "" {
					scenarios = nil
					for _, scene := range uploadPreviewScenes {
						if selected == "normal" || scene.ID == "upload-preview-"+selected {
							scenarios = append(scenarios, scene)
						}
					}
					if len(scenarios) == 0 {
						http.NotFound(w, r)
						return
					}
				}
				if selected := r.URL.Query().Get("ref"); selected != "" {
					scenarios = nil
					for _, scene := range uploadRefScenes {
						if selected == "normal" || scene.ID == "upload-ref-"+selected {
							scenarios = append(scenarios, scene)
						}
					}
					if len(scenarios) == 0 {
						http.NotFound(w, r)
						return
					}
				}
				if selected := r.URL.Query().Get("progress"); selected != "" {
					scenarios = nil
					for _, scene := range uploadProgressScenes {
						if selected == "normal" || scene.ID == "upload-progress-"+selected {
							scenarios = append(scenarios, scene)
						}
					}
					if len(scenarios) == 0 {
						http.NotFound(w, r)
						return
					}
				}
				if selected := r.URL.Query().Get("default"); selected != "" {
					if selected != "normal" && selected != "options" {
						http.NotFound(w, r)
						return
					}
					scenarios = uploadDefaultOptionsScenes
				}
				if r.URL.Query().Get("audit") == "upload" {
					scenarios = nil
					for _, scene := range uploadAudit {
						if scene.ID == "upload-"+r.URL.Query().Get("profile")+"-demo" {
							scenarios = []demos.Scenario{scene}
						}
					}
					if len(scenarios) == 0 {
						http.NotFound(w, r)
						return
					}
				}
			}
			if route == "/components/modal" {
				title = "Modal"
				scenarios = modalScenes
				if r.URL.Query().Get("method") == "normal" {
					scenarios = modalMethodScenes
				}
				if r.URL.Query().Get("audit") == "modal-method" {
					scenarios = nil
					for _, scene := range modalMethodAudit {
						if scene.ID == "modal-method-"+r.URL.Query().Get("profile")+"-demo" {
							scenarios = []demos.Scenario{scene}
						}
					}
					if len(scenarios) == 0 {
						http.NotFound(w, r)
						return
					}
				}
				if r.URL.Query().Get("audit") == "modal" {
					scenarios = nil
					for _, scene := range modalAudit {
						if scene.ID == "modal-"+r.URL.Query().Get("profile")+"-demo" {
							scenarios = append(scenarios, scene)
						}
					}
					if len(scenarios) == 0 {
						http.NotFound(w, r)
						return
					}
				}
			}
			if route == "/components/pagination" {
				title = "Pagination"
				scenarios = paginationScenes
				if r.URL.Query().Get("audit") == "pagination" {
					scenarios = nil
					for _, scene := range paginationAudit {
						if scene.ID == "pagination-"+r.URL.Query().Get("profile")+"-demo" {
							scenarios = append(scenarios, scene)
						}
					}
					if len(scenarios) == 0 {
						http.NotFound(w, r)
						return
					}
				}
			}
			if route == "/components/drawer" {
				title = "Drawer"
				scenarios = demos.DrawerScenarios()
				if r.URL.Query().Get("audit") == "drawer" {
					scenarios = nil
					for _, scene := range drawerAudit {
						if scene.ID == "drawer-"+r.URL.Query().Get("profile")+"-demo" {
							scenarios = append(scenarios, scene)
						}
					}
					if len(scenarios) == 0 {
						http.NotFound(w, r)
						return
					}
				}
			}
			if route == "/components/splitter" {
				title = "Splitter"
				scenarios = demos.SplitterScenarios()
				if r.URL.Query().Get("audit") == "splitter" {
					scenarios = nil
					for _, scene := range splitterAudit {
						if scene.ID == "splitter-"+r.URL.Query().Get("profile")+"-demo" {
							scenarios = append(scenarios, scene)
						}
					}
					if len(scenarios) == 0 {
						http.NotFound(w, r)
						return
					}
				}
			}
			if route == "/components/popconfirm" {
				title = "Popconfirm"
				scenarios = popconfirmScenes
				if r.URL.Query().Get("audit") == "popconfirm" {
					scenarios = nil
					for _, scene := range popconfirmAudit {
						if scene.ID == "popconfirm-"+r.URL.Query().Get("profile")+"-demo" {
							scenarios = append(scenarios, scene)
						}
					}
					if len(scenarios) == 0 {
						http.NotFound(w, r)
						return
					}
				}
			}
			if route == "/components/breadcrumb" {
				title = "Breadcrumb"
				scenarios = demos.BreadcrumbScenarios()
				if r.URL.Query().Get("audit") == "breadcrumb" {
					scenarios = nil
					for _, scene := range breadcrumbAudit {
						if scene.ID == "breadcrumb-"+r.URL.Query().Get("profile")+"-demo" {
							scenarios = append(scenarios, scene)
						}
					}
					if len(scenarios) == 0 {
						http.NotFound(w, r)
						return
					}
				}
			}
			if route == "/components/dropdown" {
				title = "Dropdown"
				scenarios = demos.DropdownScenarios()
				if r.URL.Query().Get("audit") == "dropdown" {
					scenarios = nil
					for _, scene := range dropdownAudit {
						if scene.ID == "dropdown-"+r.URL.Query().Get("profile")+"-demo" {
							scenarios = append(scenarios, scene)
						}
					}
					if len(scenarios) == 0 {
						http.NotFound(w, r)
						return
					}
				}
			}
			if route == "/components/back-top" {
				title = "BackTop"
				scenarios = demos.BackTopScenarios()
				if r.URL.Query().Get("audit") == "backtop" {
					scenarios = nil
					for _, scene := range backTopAudit {
						if scene.ID == "backtop-"+r.URL.Query().Get("profile")+"-demo" {
							scenarios = append(scenarios, scene)
						}
					}
					if len(scenarios) == 0 {
						http.NotFound(w, r)
						return
					}
				}
			}
			if route == "/components/menu" {
				title = "Menu"
				scenarios = demos.MenuScenarios()
				if r.URL.Query().Get("audit") == "menu" {
					scenarios = nil
					for _, scene := range menuAudit {
						if scene.ID == "menu-"+r.URL.Query().Get("profile")+"-demo" {
							scenarios = append(scenarios, scene)
						}
					}
					if len(scenarios) == 0 {
						http.NotFound(w, r)
						return
					}
				}
			}
			if route == "/components/rate" {
				title = "Rate"
				scenarios = rateScenes
				if r.URL.Query().Get("audit") == "rate" {
					scenarios = nil
					for _, scene := range rateAudit {
						if scene.ID == "rate-"+r.URL.Query().Get("profile")+"-demo" {
							scenarios = append(scenarios, scene)
						}
					}
				}
			}
			if route == "/components/anchor" {
				title = "Anchor"
				scenarios = demos.AnchorScenarios()
				if r.URL.Query().Get("audit") == "anchor" {
					scenarios = nil
					for _, scene := range anchorAudit {
						if scene.ID == "anchor-"+r.URL.Query().Get("profile")+"-demo" {
							scenarios = append(scenarios, scene)
						}
					}
				}
			}
			if route == "/components/collapse" {
				title = "Collapse"
				scenarios = demos.CollapseScenarios()
				if r.URL.Query().Get("audit") == "collapse" {
					scenarios = nil
					for _, scene := range collapseAudit {
						if scene.ID == "collapse-"+r.URL.Query().Get("profile")+"-demo" {
							scenarios = []demos.Scenario{scene}
							break
						}
					}
					if len(scenarios) == 0 {
						http.NotFound(w, r)
						return
					}
				}
			}
			if route == "/components/float-button" {
				title = "FloatButton"
				scenarios = demos.FloatButtonScenarios()
				if r.URL.Query().Get("audit") == "floatbutton" {
					scenarios = nil
					for _, scene := range floatButtonAudit {
						if scene.ID == "floatbutton-"+r.URL.Query().Get("profile")+"-demo" {
							scenarios = []demos.Scenario{scene}
							break
						}
					}
					if len(scenarios) == 0 {
						http.NotFound(w, r)
						return
					}
				}
			}
			if route == "/components/select" {
				title = "Select 选择器"
				scenarios = append(demos.SelectBoxes(), demos.SelectDataMapping())
				scenarios = append(scenarios, selectRendererScenes...)
				scenarios = append(scenarios, demos.SelectPlaceholderScenarios()...)
				scenarios = append(scenarios, selectSearchNormal...)
				scenarios = append(scenarios, selectContentScenarios...)
				scenarios = append(scenarios, demos.SelectPresentation(false)...)
				scenarios = append(scenarios, demos.SelectIntegration("", false)...)
				if r.URL.Query().Get("fixture") == "integration" {
					scenarios = demos.SelectIntegration(r.URL.Query().Get("profile"), true)
				}
				if r.URL.Query().Get("fixture") == "presentation" {
					scenarios = demos.SelectPresentation(true)
				}
			}

			if route == "/components/affix" {
				title = "Affix 固钉"
				scenarios = demos.AffixDocumentation(affixChanged.Binding(), affixRefresh.Binding())
				if r.URL.Query().Get("fixture") == "lifecycle" {
					scenarios = demos.Affixes(affixChanged.Binding(), affixRefresh.Binding())
				}
			}
			pageApp := app
			if route == "/themes/css-vars" {
				title = "CSS 变量命名空间"
				scenarios = demos.CSSVars(cssvarUpdate.Binding())
			}
			if route == "/configuration/token-warnings" {
				title = "主题 token 诊断"
				development := r.URL.Query().Get("mode") != "production"
				pageApp = tokenWarningProd
				if development {
					pageApp = tokenWarningDev
				}
				scenarios = tokenWarningScenarios(development, r.URL.Query().Get("initial"), r.URL.Query().Get("view"))
			}
			if route == "/configuration/csp" {
				title = "CSP 接入"
				if r.URL.Query().Get("mode") != "production" {
					pageApp = developmentApp
				}
			}
			if route == "/configuration/warnings" {
				title = "开发诊断"
				development := r.URL.Query().Get("mode") != "production"
				if development {
					pageApp = developmentApp
				}
				initial := r.URL.Query().Get("initial")
				if initial != "medium" {
					initial = "aggregate"
				}
				scenarios = warningScenarios(development, initial)
			}
			if route == "/components/spin/defaults" {
				variant := r.URL.Query().Get("app")
				if variant == "" {
					variant = "a"
				}
				selected, ok := spinDefaultApps[variant]
				if !ok {
					http.Error(w, "unknown Spin App variant", 400)
					return
				}
				pageApp = selected
				title = "Spin App 默认指示器"
				var err error
				scenarios, err = demos.SpinDefaults(variant, spinDefaultBindings[variant])
				if err != nil {
					http.Error(w, err.Error(), 500)
					return
				}
			}

			if route == "/components/tooltip" {
				title = "Tooltip 文字提示"
				scenarios = demos.Tooltips(tooltipRegion.Binding())
				scenarios = append(scenarios, demos.TooltipUniqueScenarios(tooltipUniqueRegion.Binding())...)
				scenarios = append(scenarios, demos.TooltipLifetimeScenario(tooltipLifetimeRegion.Binding(), r.URL.Query().Get("lifetime") == "implicit"))
				explicit := r.URL.Query().Get("actorz") == "explicit"
				scenarios = append(scenarios, demos.TooltipRequestScenarios(tooltipRequestRegion.Binding(), actorModes[explicit], actorCallbacks["g1"], actorCallbacks["g2"], explicit)...)
				if audit := r.URL.Query().Get("audit"); audit != "" {
					scenarios = []demos.Scenario{{ID: "tooltip-audit-demo", Title: "固定上游独立向量", Wide: true, Content: demos.TooltipNativeAudit(audit)}}
				}
			}

			if route == "/components/badge" {
				title = "Badge 徽标数"
				scenarios = demos.Badges(badgeRegion.Binding())
				if audit := r.URL.Query().Get("audit"); audit != "" {
					scenarios = []demos.Scenario{{ID: "badge-audit-demo", Title: "固定上游独立向量", Wide: true, Content: demos.BadgeNativeAudit(audit)}}
				}
			}

			if route == "/components/tabs" {
				title = "Tabs 标签页"
				scenarios = demos.Tabs()
			}
			if route == "/components/card" {
				title = "Card 卡片"
				scenarios = demos.Cards(cardRegion.Binding())
				scenarios = append(scenarios, demos.CardTabsDemos(cardTabChange.Binding(), cardTabClick.Binding(), cardTabsRegion.Binding())...)
				scenarios = append(scenarios, cardAsyncDemo)
			}
			if route == "/components/avatar" {
				title = "Avatar 头像"
				scenarios = demos.Avatars(avatarRegion.Binding())
				if audit := r.URL.Query().Get("audit"); audit != "" {
					scenarios = []demos.Scenario{{ID: "avatar-audit-demo", Title: "固定上游独立向量", Wide: true, Content: demos.AvatarNativeAudit(audit)}}
				}
			}
			if route == "/components/popover" {
				title = "Popover 气泡卡片"
				scenarios = demos.Popovers(popoverRegion.Binding())
				if mode := r.URL.Query().Get("tokens"); mode == "development" || mode == "production" {
					pageApp = tokenWarningProd
					if mode == "development" {
						pageApp = tokenWarningDev
					}
					scenarios = demos.PopoverTokenWarnings(r.URL.Query().Get("legacy") == "1", r.URL.Query().Get("prepared"))
				}
				if audit := r.URL.Query().Get("audit"); audit != "" {
					scenarios = []demos.Scenario{{ID: "popover-audit-demo", Title: "固定上游独立向量", Wide: true, Content: demos.PopoverNativeAudit(audit)}}
				}
			}
			if route == "/components/progress" {
				title = "Progress 进度条"
				scenarios = demos.Progresses(progressRegion.Binding())
				if audit := r.URL.Query().Get("audit"); audit != "" {
					scenarios = []demos.Scenario{{ID: "progress-audit-demo", Title: "固定上游独立向量", Wide: true, Content: demos.ProgressNativeAudit(audit)}}
				}
			}
			if route == "/components/spin" {
				title = "Spin 加载中"
				scenarios = demos.Spins(spinRegion.Binding())
				if audit := r.URL.Query().Get("audit"); audit != "" {
					scenarios = []demos.Scenario{{ID: "spin-audit-demo", Title: "固定上游独立向量", Wide: true, Content: demos.SpinNativeAudit(audit)}}
				}
			}
			if route == "/components/radio" {
				title = "Radio 单选框"
				scenarios = demos.Radios(radioSingle.Binding(), radioGroup.Binding(), radioMember.Binding(), radioRegion.Binding())
				scenarios = append(scenarios, demos.RadioContexts(radioContextRegion.Binding(), radioContextGroup.Binding(), radioContextMember.Binding(), radioGroup.Binding(), radioMember.Binding())...)
				if id := r.URL.Query().Get("context"); id != "" {
					scenarios = []demos.Scenario{{ID: "radio-context-audit-demo", Title: "选择存在性原生对照", Wide: true, Content: demos.RadioSelectionAudit(id, radioContextGroup.Binding(), radioContextMember.Binding())}}
				}
				if audit := r.URL.Query().Get("audit"); audit != "" {
					scenarios = []demos.Scenario{{ID: "radio-audit-demo", Title: "固定上游独立向量", Wide: true, Content: demos.RadioNativeAudit(audit)}}
				}
				if prefix := r.URL.Query().Get("prefix"); prefix != "" {
					scenarios = []demos.Scenario{{ID: "radio-prefix-demo", Title: "字面前缀", Wide: true, Content: demos.RadioPrefixAudit(prefix, r.URL.Query().Get("ant-prefix"))}}
				}
			}
			if route == "/components/result" {
				title = "Result 结果页"
				scenarios = demos.Results(resultRegion.Binding(), resultExtra.Binding())
				if prefix := r.URL.Query().Get("prefix"); prefix != "" {
					scenarios = []demos.Scenario{{ID: "result-prefix-demo", Title: "字面前缀", Wide: true, Content: demos.ResultPrefixAudit(prefix, r.URL.Query().Get("icon-prefix"))}}
				}
				if audit := r.URL.Query().Get("audit"); audit != "" {
					scenarios = []demos.Scenario{{ID: "result-audit-demo", Title: "固定上游独立样式向量", Wide: true, Content: demos.ResultNativeAudit(audit)}}
				}
			}
			if route == "/components/alert" {
				title = "Alert 警告提示"
				scenarios = demos.Alerts(alertRegion.Binding(), alertFocus.Binding())
				if audit := r.URL.Query().Get("audit"); audit != "" {
					scenarios = []demos.Scenario{{ID: "alert-audit-demo", Title: "固定上游独立样式向量", Wide: true, Content: demos.AlertNativeAudit(audit)}}
				}
			}
			if route == "/components/tag" {
				title = "Tag 标签"
				scenarios = demos.Tags(tagCheck.Binding(), tagSingle.Binding(), tagMultiple.Binding(), tagRegion.Binding())
				if audit := r.URL.Query().Get("audit"); audit != "" {
					scenarios = []demos.Scenario{{ID: "tag-audit-demo", Title: "固定上游独立样式向量", Wide: true, Content: demos.TagNativeAudit(audit)}}
				}
			}
			if route == "/components/layout" {
				title = "Layout 布局"
				scenarios = demos.Layouts(layoutUpdate.Binding(), layoutCollapse.Binding(), layoutBreakpoint.Binding(), layoutChild.Binding())
				if audit := r.URL.Query().Get("audit"); audit != "" {
					if node := demos.LayoutNativeAudit(audit); node != nil {
						scenarios = []demos.Scenario{{ID: "layout-audit-demo", Title: "固定上游独立作用域", Wide: true, Content: demos.LayoutAuditHost(node)}}
					}
				}
			}
			if route == "/components/grid" {
				title = "Grid 栅格"
				scenarios = demos.Grids(gridUpdate.Binding(), gridRemount.Binding(), gridPortals["a"], gridPortals["none"], gridGap.Binding(), gridChanged.Binding())
				if audit := r.URL.Query().Get("audit"); audit != "" {
					if audit == "reset" {
						scenarios = []demos.Scenario{{ID: "grid-reset-demo", Title: "盒模型压力向量", Description: "固定 40px 宽度与伪元素，用于独立比较盒模型，不作为常规排版示例。", Wide: true, Content: demos.GridResetAudit()}}
					} else if node := demos.GridNativeAudit(audit); node != nil {
						scenarios = []demos.Scenario{{ID: "grid-audit-demo", Title: "固定上游独立作用域", Wide: true, Content: node}}
					}
				}
			}
			if route == "/components/skeleton" {
				title = "Skeleton 骨架屏"
				scenarios = demos.Skeleton(skeletonUpdate.Binding())
			}
			if route == "/components/space" {
				title = "Space 间距"
				scenarios = demos.Spaces(spaceUpdate.Binding())
			}
			if route == "/components/empty" {
				title = "Empty 空状态"
				scenarios = demos.Empty(emptyRef, emptyUpdate.Binding(), emptyDOM.Binding())
			}
			if route == "/components/flex" {
				title = "Flex 弹性布局"
				scenarios = demos.Flex(flexUpdate.Binding(), flexDOM.Binding())
			}
			if route == "/components/divider" {
				title = "Divider 分割线"
				scenarios = demos.Dividers(dividerUpdate.Binding())
			}
			if route == "/components/switch" {
				title = "Switch 开关"
				scenarios = switchDemos
				if focus := r.URL.Query().Get("autofocus"); focus != "" {
					scenarios = append(append([]demos.Scenario{}, scenarios...), demos.SwitchFocusDemo(focus))
				}
			}
			if route == "/components/checkbox" {
				title = "Checkbox 多选框"
				scenarios = demos.CheckboxGroups(groupChange.Binding(), groupNumber.Binding(), groupRegion.Binding(), groupChoice.Binding())
			}
			if route == "/runtime" {
				exact, err := demos.ExactRuntime(exactOrder.Binding())
				if err != nil {
					http.Error(w, err.Error(), 500)
					return
				}
				scenarios = append(demos.Runtime(save.Binding(), echo.Binding()), exact)
			}
			if route == "/regions" {
				scenarios = demos.Regions(regions.Binding(), child.Binding())
			}
			if route == "/themes" {
				scenarios = demos.Themes(themeUpdate.Binding())
			}
			if route == "/themes/region" {
				scenarios = []demos.Scenario{demos.ThemeRegion(themeUpdate.Binding())}
			}
			if route == "/themes/go" {
				title = "Go 自定义主题"
				scenarios = []demos.Scenario{demos.GoTheme(goThemeUpdate.Binding(), preset)}
			}
			if route == "/configuration" {
				title = "通用配置"
				var scenarioErr error
				scenarios, scenarioErr = demos.Configuration(configurationUpdate.Binding())
				if scenarioErr != nil {
					http.Error(w, scenarioErr.Error(), 500)
					return
				}
			}
			if route == "/components/form" {
				title = "Form 表单"
				scenarios = demos.Forms(formFinish.Binding(), formFailed.Binding(), formRegion.Binding(), formValidator.Binding(), formAsyncRegion.Binding(), formPreserve.Binding())
				scenarios = append(scenarios, demos.SparseForm(sparseFinish.Binding(), sparseRegion.Binding(), sparseValidator.Binding()))
				scenarios = append(scenarios, demos.ProjectionForm(projectionFinish.Binding(), projectionFailed.Binding(), projectionValidator.Binding()))
				scenarios = append(scenarios, listScenario)
				scenarios = append(scenarios, defaultsScenario)
				scenarios = append(scenarios, demos.TimingForm(timingSlow.Binding(), timingFast.Binding()))
				scenarios = append(scenarios, demos.MessageForm())
				scenarios = append(scenarios, demos.ActionsForm(actionsValidator.Binding(), actionsRemote.Binding()))
				scenarios = append(scenarios, demos.ArrayRuleForm(arrayValidator.Binding(), arrayFinish.Binding(), arrayRegion.Binding()))
				scenarios = append(scenarios, demos.ExpressionForm(expressionValidator.Binding(), expressionFinish.Binding()))
				scenarios = append(scenarios, demos.FeedbackForm(feedbackValidator.Binding(), feedbackRegion.Binding()))
				scenarios = append(scenarios, demos.QueriesForm(queryChange.Binding(), queryRegion.Binding(), queryValidator.Binding()))
				scenarios = append(scenarios, demos.ExplicitValidation(explicitCheck.Binding(), explicitSuccess.Binding(), explicitFailure.Binding(), explicitRegion.Binding()))
				scenarios = append(scenarios, demos.ResetForm(resetValidator.Binding()))
				scenarios = append(scenarios, submitScenario)
				scenarios = append(scenarios, changeDemo)
				scenarios = append(scenarios, providerDemo, itemsDemo, itemContextDemo, listFieldsDemo)
				scenarios = append(scenarios, formComponentScenes...)
				if selected := r.URL.Query().Get("formComponent"); selected != "" {
					scenarios = nil
					for _, scene := range formComponentScenes {
						if selected == "normal" || scene.ID == "form-component-"+selected {
							scenarios = append(scenarios, scene)
						}
					}
					if len(scenarios) == 0 {
						http.NotFound(w, r)
						return
					}
				}
			}

			if route == "/configuration/variants" {
				title = "Variant 外观与继承"
				scenarios = demos.Variants(variantRegion.Binding())
			}
			if route == "/components/input" {
				title = "Input 输入框"
				scenarios = demos.Inputs(inputUpdate.Binding(), inputClear.Binding())
				scenarios = append(scenarios, demos.InputEvents(domInput.Binding(), enterInput.Binding(), methodsRefresh.Binding()), demos.InputCounts(countChanged.Binding(), countRefresh.Binding()), demos.InputSearches(searchInput.Binding(), searchChanged.Binding(), searchCleared.Binding(), searchEntered.Binding(), searchRefresh.Binding()), demos.InputSearchConfiguration(searchInput.Binding()), demos.InputSearchClones(searchClones), demos.InputPasswords(passwords), demos.InputTextAreas(textAreas), demos.InputOTPs(otps))
			}
			pageConfig := config.Props{Locale: locale.ZhCN()}
			if route == "/configuration/components" {
				title = "根组件配置"
				scenarios = demos.RootConfiguration(rootConfigUpdate.Binding())
				pageConfig = demos.RootComponentConfig()
				pageConfig.Locale = locale.ZhCN()
			}
			selected := query.Get("example")
			ordinary := len(query) == 0 || (len(query) == 1 && query.Get("fixtures") == "1")
			if scene, ok := capabilityScenarios[route]; ok {
				if r.URL.Query().Get("capabilities") == "1" {
					scenarios = []demos.Scenario{scene}
				} else if ordinary || selected == scene.ID {
					scenarios = append(scenarios[:len(scenarios):len(scenarios)], scene)
				}
			}
			if scene, ok := workflowScenarios[route]; ok {
				if r.URL.Query().Get("workflow") == "1" {
					scenarios = []demos.Scenario{scene}
				} else if ordinary || selected == scene.ID {
					scenarios = append(scenarios[:len(scenarios):len(scenarios)], scene)
				}
			}
			if selected != "" && strings.HasPrefix(route, "/components/") {
				scene, found := componentExample(route, selected, scenarios)
				if !found {
					http.NotFound(w, r)
					return
				}
				scenarios = []demos.Scenario{scene}
			}
			nav, pageProps := documentProps(w, r, title, pageConfig, nil)
			nonce := pageProps.Nonce
			var pageBody templ.Component
			if route == "/" {
				pageProps.Head = homeHead(nonce, nav)
				pageBody = homePage(nav)
			} else {
				pageBody = layout(documentation(nav), title, c, scenarios)
			}
			if route == "/components/affix" && r.URL.Query().Get("frame") != "" {
				kind := r.URL.Query().Get("frame")
				if kind != "container" && kind != "bottom" {
					http.Error(w, "unknown Affix documentation frame", http.StatusBadRequest)
					return
				}
				pageBody = demos.AffixFrame(kind, affixChanged.Binding(), affixRefresh.Binding())
			}
			if route == "/components/button" && r.URL.Query().Get("loading-audit") != "" {
				pageProps.Title = "Button loading · AntGo UI"
				pageProps.Lang = "en"
				pageProps.Head = demos.ButtonLoadingHead(nonce)
				pageProps.Config = config.Props{}
				pageBody = demos.ButtonLoading(r.URL.Query().Get("loading-audit"), buttonLoading)
			}
			if route == "/components/affix" && r.URL.Query().Get("audit") != "" {
				pageBody = demos.AffixAudit(r.URL.Query().Get("audit"), affixChanged.Binding())
				pageProps.Head = demos.AffixAuditHead(nonce)
				pageProps.Lang = "en"
				pageProps.Config = config.Props{}
			}

			if route == "/configuration/style-precision" {
				id := r.URL.Query().Get("profile")
				if id == "" {
					id = "affix-original"
				}
				pageProps.Title = "Style precision · AntGo UI"
				pageProps.Lang = "en"
				pageProps.Head = demos.StylePrecisionHead(nonce)
				pageProps.Config = config.Props{Theme: &theme.Config{CSSVar: &theme.CSSVar{Key: "style-precision"}}}
				pageBody = demos.StylePrecision(id, precisionRefresh[id], precisionSwitch[id])
			}

			if route == "/components/input" && r.URL.Query().Get("otp-audit") != "" {
				pageBody = demos.InputOTPAudit(r.URL.Query().Get("otp-audit"), otpAudit)
				pageProps.Head = demos.InputOTPAuditHead(nonce)
				pageProps.Lang = "en"
				pageProps.Config = config.Props{}
			}
			if route == "/components/input" && r.URL.Query().Get("textarea-audit") != "" {
				pageBody = demos.InputTextAreaAudit(r.URL.Query().Get("textarea-audit"), textareaAudit)
				pageProps.Head = demos.InputTextAreaAuditHead(nonce)
				pageProps.Lang = "en"
				pageProps.Config = config.Props{}
			}
			if route == "/components/input" && r.URL.Query().Get("password-audit") != "" {
				pageBody = demos.InputPasswordAudit(r.URL.Query().Get("password-audit"), passwordAudit)
				pageProps.Head = demos.InputPasswordAuditHead(nonce)
				pageProps.Lang = "en"
				pageProps.Config = config.Props{}
			}
			if route == "/components/input" && r.URL.Query().Get("search-clone-audit") != "" {
				pageBody = demos.InputSearchCloneAudit(r.URL.Query().Get("search-clone-audit"), searchClones)
				pageProps.Head = demos.InputSearchAuditHead(nonce)
				pageProps.Lang = "en"
				pageProps.Config = config.Props{}
			}
			if route == "/components/input" && r.URL.Query().Get("search-config-audit") != "" {
				pageBody = demos.InputSearchConfigAudit(r.URL.Query().Get("search-config-audit"), searchInput.Binding())
				pageProps.Head = demos.InputSearchAuditHead(nonce)
				pageProps.Lang = "en"
				pageProps.Config = config.Props{}
			}
			if route == "/components/input" && r.URL.Query().Get("search-audit") != "" {
				legacy := r.URL.Query().Get("search-audit")
				switch legacy {
				case "custom-antd", "custom-native", "custom-native-loading", "provider-search":
					pageBody = demos.InputSearchCloneAudit("legacy-"+legacy, searchClones)
				default:
					pageBody = demos.InputSearchAudit(legacy, searchInput.Binding(), searchChanged.Binding(), searchCleared.Binding(), searchEntered.Binding(), searchValues.Binding())
				}
				pageProps.Head = demos.InputSearchAuditHead(nonce)
				pageProps.Lang = "en"
				pageProps.Config = config.Props{}
			}
			if route == "/components/input" && r.URL.Query().Get("count-audit") != "" {
				pageBody = demos.InputCountNativeAudit(r.URL.Query().Get("count-audit"), auditDOM.Binding(), auditChange.Binding(), auditClear.Binding())
				pageProps.Head = demos.InputCountAuditHead(nonce)
				pageProps.Lang = "en"
				pageProps.Config = config.Props{}
			}
			if route == "/components/input" && r.URL.Query().Get("events-audit") != "" {
				pageBody = demos.InputEventsNativeAudit(r.URL.Query().Get("events-audit"), auditDOM.Binding(), auditChange.Binding(), auditClear.Binding())
				pageProps.Head = demos.InputEventsAuditHead(nonce)
				pageProps.Lang = "en"
				pageProps.Config = config.Props{}
			}
			if route == "/components/input" && r.URL.Query().Get("audit") != "" {
				pageBody = demos.InputNativeAudit(r.URL.Query().Get("audit"))
				pageProps.Head = demos.InputAuditHead(nonce)
				pageProps.Lang = "en"
				pageProps.Config = config.Props{}
			}
			if route == "/configuration/variants" && (r.URL.Query().Get("audit") != "" || r.URL.Query().Get("profile") != "") {
				pageBody = demos.VariantNativeAudit(r.URL.Query().Get("audit"), r.URL.Query().Get("profile"))
				pageProps.Head = demos.VariantAuditHead(nonce)
				pageProps.Lang = "en"
				pageProps.Config = config.Props{}
			}
			// Independent audit geometry has no documentation layout/scroll ancestors.
			if route == "/components/transfer" && query.Get("audit") == "transfer" {
				pageBody = scenarios[0].Content
				pageProps.Head = nil
				pageProps.Config.Theme = nil
			}
			if route == "/components/tabs" && r.URL.Query().Get("audit") != "" {
				pageBody = demos.TabsNativeAudit(r.URL.Query().Get("audit"))
				pageProps.Head = nil
				pageProps.Lang = "en"
			}
			if route == "/components/card" && r.URL.Query().Get("tabs-audit") != "" {
				pageBody = demos.CardTabsNativeAudit(r.URL.Query().Get("tabs-audit"))
			}
			if route == "/components/card" && r.URL.Query().Get("audit") != "" {
				pageBody = demos.CardNativeAudit(r.URL.Query().Get("audit"))
				pageProps.Head = nil
				pageProps.Lang = "en"
			}
			if route == "/components/avatar" && r.URL.Query().Get("audit") != "" {
				pageBody = demos.AvatarNativeAudit(r.URL.Query().Get("audit"))
				pageProps.Head = nil
				pageProps.Lang = "en"
			}
			if route == "/components/popover" && r.URL.Query().Get("audit") != "" {
				pageBody = demos.PopoverNativeAudit(r.URL.Query().Get("audit"))
				pageProps.Head = nil
				pageProps.Lang = "en"
			}
			serveDocument(w, r, pageApp, pageProps, pageBody, devScript)
		})
	}
	return mux, nil
}

func documentProps(w http.ResponseWriter, r *http.Request, title string, pageConfig config.Props, page *showcase) (siteNav, antgo.PageProps) {
	route := r.URL.Path
	nonce := ""
	if csp := r.URL.Query().Get("csp"); route == "/configuration/csp" || csp == "1" || csp == "strict" {
		nonce = rand.Text()
		w.Header().Set("Cache-Control", "no-store")
		imageSources := "'self' data:"
		if route == "/components/upload" {
			imageSources += " blob:"
		}
		w.Header().Set("Content-Security-Policy", "default-src 'self'; script-src 'nonce-"+nonce+"' 'strict-dynamic'; style-src 'self' 'nonce-"+nonce+"'; style-src-attr 'none'; connect-src 'self'; img-src "+imageSources+"; base-uri 'self'")
	}
	nav := navigation(r)
	nav.Showcase = page
	if nav.Dark && pageConfig.Theme == nil {
		pageConfig.Theme = &theme.Config{Algorithm: []theme.Algorithm{theme.DarkAlgorithm}}
	}
	return nav, antgo.PageProps{Title: title + " · AntGo UI", Lang: "zh-CN", Head: docsHead(nonce, nav), Nonce: nonce, Config: pageConfig}
}

func serveDocument(w http.ResponseWriter, r *http.Request, pageApp *antgo.App, pageProps antgo.PageProps, pageBody templ.Component, devScript string) {
	route := r.URL.Path
	if route == "/components/notification" && r.URL.Query().Get("audit") == "" {
		pageBody = antgo.Group(pageBody, notification.NewGlobalHolder())
	}
	if route == "/components/modal" {
		pageBody = antgo.Group(pageBody, modal.NewGlobalHolder())
	}
	if devScript != "" {
		pageBody = antgo.Group(pageBody, developmentScript(devScript, pageProps.Nonce))
	}
	templ.Handler(pageApp.Document(pageProps, antgo.Group(pageBody, message.NewGlobalHolder())), templ.WithErrorHandler(func(_ *http.Request, err error) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) { http.Error(w, fmt.Sprintf("render error: %v", err), 500) })
	})).ServeHTTP(w, r)
}
