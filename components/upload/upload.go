package upload

import (
	"context"
	"encoding/json"
	"fmt"
	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/internal/codec"
	"github.com/haokejie/antgo-ui/internal/configuration"
	"github.com/haokejie/antgo-ui/internal/control"
	"github.com/haokejie/antgo-ui/internal/devwarning"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/render"
	"github.com/haokejie/antgo-ui/internal/schema/uploadstyles"
	"github.com/haokejie/antgo-ui/internal/semanticstyles"
	"github.com/haokejie/antgo-ui/internal/themestyle"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/value"
	"io"
	"maps"
	"slices"
	"strings"
)

func Styles() templ.Component {
	return templ.ComponentFunc(func(ctx context.Context, _ io.Writer) error {
		scope, err := render.FromContext(ctx)
		if err == nil {
			scope.Require("upload-static")
		}
		return err
	})
}
func New(p Props, children ...templ.Component) templ.Component {
	return newUpload(p, false, option.Value[float64]{}, children)
}
func NewDragger(p DraggerProps, children ...templ.Component) templ.Component {
	return newUpload(p.Props, true, p.Height, children)
}
func newUpload(props Props, dragger bool, height option.Value[float64], children []templ.Component) templ.Component {
	p := cloneProps(props)
	// Snapshot JSON declarations when New is called, before the first render.
	var frozen value.Value
	var prepareErr, freezeErr error
	if p.renderer != nil {
		frozen = p.renderer.declaration
	} else {
		var declared map[string]any
		declared, prepareErr = rawProps(p)
		frozen, freezeErr = encodeValue(declared)
	}
	nodes := slices.Clone(children)
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		if prepareErr != nil {
			return prepareErr
		}
		if freezeErr != nil {
			return freezeErr
		}
		if err := render.Attributes(p.Attrs, "id", "class", "style", "type", "name", "value", "disabled", "multiple", "accept"); err != nil {
			return err
		}
		ctx, actual := render.Children(ctx, nodes)
		scope, err := render.FromContext(ctx)
		if err != nil {
			return err
		}
		settings, err := config.CurrentConfig(ctx)
		if err != nil {
			return err
		}
		if settings.Progress != nil && settings.Progress.Resolve.IsSet() && p.renderer == nil {
			return fmt.Errorf("upload: Progress Provider resolver requires NewRenderer")
		}
		resolved, err := config.Current(ctx)
		if err != nil {
			return err
		}
		defaults := settings.Upload
		if defaults == nil {
			defaults = &config.UploadConfig{}
		}
		stable := p.ID
		if p.Ref.ID() != "" {
			if stable != "" && stable != p.Ref.ID() {
				return fmt.Errorf("upload: ID and Ref disagree")
			}
			stable = p.Ref.ID()
		}
		stable, err = control.FieldID(ctx, stable)
		if err != nil {
			return err
		}
		id, err := scope.InstanceID(ctx, stable, "upload", p.Key)
		if err != nil {
			return err
		}
		rootID := id + "-root"
		if err = scope.ClaimID(rootID); err != nil {
			return err
		}
		initial, controlled, binding, err := control.Resolve(ctx, p.FileList, p.DefaultFileList, p.Bind, []File{})
		if err != nil {
			return err
		}
		valueCodec, _, err := codec.Encode(initial)
		if err != nil {
			return err
		}
		if binding != nil {
			_, raw, e := control.BoundValue(scope, binding, valueCodec, "upload")
			if e != nil {
				return e
			}
			if raw != nil {
				if e = json.Unmarshal(raw, &initial); e != nil {
					return e
				}
			}
		}
		listValue, err := fileListValue(initial)
		if err != nil {
			return err
		}
		condition, conditionValue, err := control.Condition(ctx, p.DisabledWhen)
		if err != nil {
			return err
		}
		baseDisabled := p.Disabled.Or(settings.ComponentDisabled)
		disabled := baseDisabled || conditionValue
		states, err := semanticStates(ctx, p, defaults)
		if err != nil {
			return err
		}
		state := states[0]
		if disabled {
			state = states[1]
		}
		prefix, err := config.Prefix(ctx, "upload", p.PrefixCls)
		if err != nil {
			return err
		}
		theme, err := render.ThemeID(ctx)
		if err != nil {
			return err
		}
		hash := themestyle.HashClass(settings.CSSVar.Prefix, resolved.Effective.Hashed.Or(true), devwarning.Enabled(ctx))
		local := map[string]any{}
		fields, err := valueFields(frozen)
		if err != nil {
			return err
		}
		for name, v := range fields {
			local[name] = v
		}
		local["id"] = id
		local["disabled"] = baseDisabled
		local["classNames"] = state.ClassNames
		styleMap := semantic.Styles{}
		for _, style := range state.Styles {
			styleMap[style.Part] = maps.Clone(style.Properties)
		}
		local["styles"] = styleMap
		for name, v := range p.Attrs {
			local[name] = v
		}
		if len(actual) > 0 {
			local["children"] = map[string]any{"__uploadNode": true, "type": "AntgoUploadChildren", "props": map[string]any{}}
		}
		if height.IsNull() {
			return fmt.Errorf("upload: Dragger Height cannot be null")
		}
		if v, ok := height.Get(); ok {
			local["height"] = v
		}
		if p.OnPreview.IsSet() {
			local["hasPreview"] = true
		}
		locale := map[string]string{}
		for _, name := range []string{"uploading", "removeFile", "downloadFile", "uploadError", "previewFile"} {
			text, e := settings.Locale.Text("Upload", name)
			if e != nil {
				return e
			}
			locale[name] = text
		}
		for name, text := range p.Locale {
			locale[name] = text
		}
		local["locale"] = locale
		component := map[string]any{"className": defaults.Class}
		var providerAccept any = defaults.Accept
		if defaults.AcceptConfig != nil {
			providerAccept = defaults.AcceptConfig
		}
		accept, providerFilter, err := configuration.EncodeUploadAccept(providerAccept)
		if err != nil {
			return err
		}
		if accept != nil {
			component["accept"] = *accept
		}
		localAccept, acceptFilter, err := configuration.EncodeUploadAccept(p.Accept)
		if err != nil {
			return err
		}
		if localAccept == nil {
			acceptFilter = providerFilter
		}
		if !defaults.Progress.IsUndefined() {
			component["progress"] = defaults.Progress
		}
		listType := p.ListType
		if listType == "" {
			listType = Text
		}
		contextProps := map[string]any{"component": component, "disabled": settings.ComponentDisabled, "direction": settings.Direction, "prefixCls": prefix, "rootPrefixCls": settings.PrefixCls, "hashClass": hash, "cssVarClass": settings.CSSVar.Key, "locale": locale, "dragger": dragger}
		contextValue, err := encodeComputed(contextProps)
		if err != nil {
			return err
		}
		propsValue, err := encodeComputed(local)
		if err != nil {
			return err
		}
		ssrProps, err := contentSSRProps(p, local)
		if err != nil {
			return err
		}
		ssrProps["disabled"] = disabled
		ssrValue, err := encodeComputed(ssrProps)
		if err != nil {
			return err
		}
		calls, err := nativeRenderCalls(ctx, p, ssrValue, contextValue, listValue)
		if err != nil {
			return err
		}
		prepared, err := prepareContents(ctx, p, id, initial, listType, calls, "")
		if err != nil {
			return err
		}
		contextProps["contents"] = prepared.nativeContents()
		contextValue, err = encodeComputed(contextProps)
		if err != nil {
			return err
		}
		var plan value.Value
		if err = run(ctx, map[string]any{"props": ssrValue, "context": contextValue, "fileList": listValue}, &plan); err != nil {
			return err
		}
		before, remove, err := rules(p)
		if err != nil {
			return err
		}
		events, err := control.DOMEvents(ctx, p.Events)
		if err != nil {
			return err
		}
		actionResolve, err := expressionWire(p.ActionResolve)
		if err != nil {
			return err
		}
		dataResolve, err := expressionWire(p.DataResolve)
		if err != nil {
			return err
		}
		wire := protocol.UploadConfig{Props: propsValue, Context: contextValue, FileList: listValue, ValueCodec: valueCodec, Controlled: controlled, Binding: binding, DisabledWhen: condition, BeforeUpload: before, Remove: remove, AcceptFilter: acceptFilter, ActionResolve: actionResolve, DataResolve: dataResolve, Semantics: states, Events: events, Locale: locale, RootPrefix: settings.PrefixCls, IconPrefix: settings.IconPrefixCls, HashClass: hash, ZeroRuntime: resolved.Effective.ZeroRuntime.Or(false)}
		wire.Contents = prepared.records()
		if p.PreviewFile != nil {
			source, err := requestSourceWire(RequestStreamSource{URL: p.PreviewFile.URL, Headers: p.PreviewFile.Headers, WithCredentials: p.PreviewFile.WithCredentials}, "previewFile")
			if err != nil {
				return err
			}
			wire.PreviewFile = &protocol.UploadPreviewFileSource{Url: source.Url, Headers: source.Headers, WithCredentials: source.WithCredentials}
		}
		if p.Processor != nil {
			wire.Processor, err = p.Processor.wire(ctx)
			if err != nil {
				return err
			}
		}
		if wire.Processor != nil && wire.Processor.Request {
			wire.RequestProcessor = wire.Processor
		} else {
			wire.RequestProcessor, err = configuration.EncodeUploadRequest(defaults.CustomRequest)
			if err != nil {
				return err
			}
		}
		if p.renderer != nil {
			wire.Renderer, err = p.renderer.wire(ctx, p)
			if err != nil {
				return err
			}
		}
		if list := p.ShowUploadListConfig; list != nil {
			if wire.ShowRemoveIconResolve, err = expressionWire(list.ShowRemoveIconResolve); err != nil {
				return err
			}
			if wire.ShowPreviewIconResolve, err = expressionWire(list.ShowPreviewIconResolve); err != nil {
				return err
			}
			if wire.ShowDownloadIconResolve, err = expressionWire(list.ShowDownloadIconResolve); err != nil {
				return err
			}
		}
		if wire.OnChange, err = control.Event(ctx, p.OnChange); err != nil {
			return err
		}
		if wire.OnDrop, err = control.Event(ctx, p.OnDrop); err != nil {
			return err
		}
		if wire.OnPreview, err = control.Event(ctx, p.OnPreview); err != nil {
			return err
		}
		if wire.OnDownload, err = control.Event(ctx, p.OnDownload); err != nil {
			return err
		}
		if !wire.ZeroRuntime && render.FragmentID(ctx) == "" && !scope.StylesDeferred() {
			if err = scope.RegisterSharedStyle(uploadstyles.IDWithIcon(prefix, hash, settings.CSSVar.Prefix, settings.PrefixCls, settings.IconPrefixCls), uploadstyles.CSSWithIcon(prefix, hash, settings.CSSVar.Prefix, settings.PrefixCls, settings.IconPrefixCls)); err != nil {
				return err
			}
		}
		scope.Require("upload")
		consumer, err := configuration.TokenConsumer(ctx, "Upload")
		if err != nil {
			return err
		}
		view := renderView{ctx: control.WithoutField(ctx), scope: scope, id: id, rootID: rootID, prefix: prefix, plan: plan, children: render.Group(actual...), state: state.Key, styles: []protocol.SemanticStyle{}, contents: prepared, progress: p.Progress}
		root, err := view.element("root")
		if err != nil {
			return err
		}
		root.attrs["id"] = rootID
		root.attrs["data-antgo-component"] = "upload"
		root.attrs["data-antgo-upload-style"] = ""
		root.attrs["data-antgo-prefix"] = prefix
		root.attrs["data-antgo-theme"] = theme
		root.attrs["data-antgo-css-var"] = settings.CSSVar.Key
		root.attrs["data-antgo-state-key"] = render.StateKey(stable, p.Key)
		root.attrs["data-antgo-reset"] = "false"
		root.attrs["data-antgo-semantic-owner"] = rootID
		root.attrs["data-antgo-semantic-state"] = state.Key
		if consumer {
			root.attrs["data-antgo-token-consumer"] = "Upload"
		}
		for name, v := range control.FieldRoot(ctx) {
			root.attrs[name] = v
		}
		body, err := view.body(control.FieldAttrs(ctx, p.Attrs))
		if err != nil {
			return err
		}
		wire.InitialStyles = view.styles
		encoded, err := protocol.Marshal("UploadConfig", wire)
		if err != nil {
			return err
		}
		root.attrs["data-antgo-props"] = string(encoded)
		if err = htmlNode(root.tag, root.attrs, body).Render(view.ctx, w); err != nil {
			return err
		}
		css, err := semanticstyles.OwnedCSSPriority(rootID, []protocol.SemanticState{{Key: state.Key, ClassNames: map[string]string{}, Styles: view.styles}}, 8)
		if err != nil {
			return err
		}
		if css != "" {
			if err = scope.RegisterStyle(semanticstyles.ID(rootID), rootID, css); err != nil {
				return err
			}
		}
		return nil
	})
}

func valueFields(v value.Value) (map[string]value.Value, error) {
	raw, err := v.MarshalJSON()
	if err != nil {
		return nil, err
	}
	var wire protocol.ComputedValue
	if err = json.Unmarshal(raw, &wire); err != nil {
		return nil, err
	}
	if wire.Object == nil {
		return nil, fmt.Errorf("upload: expected object plan")
	}
	out := map[string]value.Value{}
	for name, child := range wire.Object.Fields {
		encoded, e := json.Marshal(child)
		if e != nil {
			return nil, e
		}
		var own value.Value
		if e = json.Unmarshal(encoded, &own); e != nil {
			return nil, e
		}
		out[name] = own
	}
	return out, nil
}
func child(v value.Value, name string) (value.Value, error) {
	own, exists, err := v.Lookup(name)
	if err != nil {
		return value.Value{}, err
	}
	if !exists {
		return value.Value{}, fmt.Errorf("upload: missing plan field %s", name)
	}
	return own, nil
}
func text(v value.Value) (string, error) { var out string; err := v.Decode(&out); return out, err }
func optionalText(v value.Value, name string) (string, error) {
	own, exists, err := v.Lookup(name)
	if err != nil {
		return "", err
	}
	if !exists || own.IsUndefined() || own.IsNull() {
		return "", nil
	}
	return text(own)
}
func boolField(v value.Value, name string) (bool, error) {
	own, err := child(v, name)
	if err != nil {
		return false, err
	}
	var out bool
	err = own.Decode(&out)
	return out, err
}
func stringsField(v value.Value, name string) ([]string, error) {
	own, exists, err := v.Lookup(name)
	if err != nil {
		return nil, err
	}
	if !exists || own.IsUndefined() {
		return nil, nil
	}
	var out []string
	err = own.Decode(&out)
	return out, err
}
func isNullish(v value.Value) bool { return v.IsNull() || v.IsUndefined() }
func cssName(name string) string {
	if strings.HasPrefix(name, "--") {
		return name
	}
	var out strings.Builder
	for _, r := range name {
		if r >= 'A' && r <= 'Z' {
			out.WriteByte('-')
			out.WriteRune(r + ('a' - 'A'))
		} else {
			out.WriteRune(r)
		}
	}
	return out.String()
}
