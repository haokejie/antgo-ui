package upload

import (
	"context"
	"fmt"
	"github.com/haokejie/antgo-ui/components/progress"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/expr"
	"github.com/haokejie/antgo-ui/internal/configuration"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/semanticstyles"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"maps"
	"slices"
)

var parts = []string{"root", "list", "item", "trigger"}

func cloneProps(p Props) Props {
	if p.Progress != nil {
		copy := progress.CloneProps(*p.Progress)
		p.Progress = &copy
	}
	if p.PreviewFile != nil {
		copy := *p.PreviewFile
		copy.Headers = maps.Clone(copy.Headers)
		p.PreviewFile = &copy
	}
	if p.ShowUploadListConfig != nil {
		copy := *p.ShowUploadListConfig
		p.ShowUploadListConfig = &copy
	}
	if accept, ok := p.Accept.(*config.UploadAcceptConfig); ok && accept != nil {
		copy := *accept
		p.Accept = &copy
	}
	p.Attrs = maps.Clone(p.Attrs)
	p.Events = slices.Clone(p.Events)
	p.Style = maps.Clone(p.Style)
	p.ClassNames = maps.Clone(p.ClassNames)
	p.Styles = semantic.Clone(semantic.Slots{Styles: p.Styles}).Styles
	p.Locale = maps.Clone(p.Locale)
	if list, ok := p.FileList.Get(); ok {
		p.FileList = option.Some(slices.Clone(list))
	}
	if list, ok := p.DefaultFileList.Get(); ok {
		p.DefaultFileList = option.Some(slices.Clone(list))
	}
	headers := map[string]*string{}
	for name, v := range p.Headers {
		if v == nil {
			headers[name] = nil
		} else {
			copy := *v
			headers[name] = &copy
		}
	}
	if p.Headers != nil {
		p.Headers = headers
	}
	return p
}
func fileListValue(files []File) (protocol.ComputedValue, error) {
	items := map[string]protocol.ComputedValue{}
	for i, file := range files {
		if err := validateFile(file.data); err != nil {
			return protocol.ComputedValue{}, fmt.Errorf("upload: file %d: %w", i, err)
		}
		wire, err := encodeComputed(file.data)
		if err != nil {
			return protocol.ComputedValue{}, err
		}
		items[fmt.Sprint(i)] = wire
	}
	return protocol.ComputedValue{Kind: "array", Array: &protocol.ComputedArray{Length: len(files), Items: items}}, nil
}
func rawProps(p Props) (map[string]any, error) {
	if p.PreviewFile != nil {
		if _, err := requestSourceWire(RequestStreamSource{URL: p.PreviewFile.URL, Headers: p.PreviewFile.Headers, WithCredentials: p.PreviewFile.WithCredentials}, "previewFile"); err != nil {
			return nil, err
		}
	}
	if p.Processor != nil {
		if err := p.Processor.validate(p); err != nil {
			return nil, err
		}
	}
	if err := validateContentProps(p); err != nil {
		return nil, err
	}
	if p.ActionResolve.IsSet() && p.Action != "" {
		return nil, fmt.Errorf("upload: Action and ActionResolve are mutually exclusive")
	}
	if p.DataResolve.IsSet() && p.Data != nil {
		return nil, fmt.Errorf("upload: Data and DataResolve are mutually exclusive")
	}
	if p.ListType != "" && p.ListType != Text && p.ListType != Picture && p.ListType != PictureCard && p.ListType != PictureCircle {
		return nil, fmt.Errorf("upload: invalid ListType %q", p.ListType)
	}
	if p.ShowUploadList.IsSet() && p.ShowUploadListConfig != nil {
		return nil, fmt.Errorf("upload: ShowUploadList and ShowUploadListConfig are mutually exclusive")
	}
	if p.Method != "" && !slices.Contains([]Method{POST, PUT, PATCH, "post", "put", "patch"}, p.Method) {
		return nil, fmt.Errorf("upload: Method must be POST, PUT or PATCH")
	}
	out := map[string]any{"action": p.Action, "className": p.Class, "rootClassName": p.RootClass}
	imageURL, err := expressionWire(p.IsImageURL)
	if err != nil {
		return nil, err
	}
	if imageURL != nil {
		out["isImageUrlResolve"] = imageURL
	}
	if p.Method != "" {
		out["method"] = string(p.Method)
	}
	if p.ListType != "" {
		out["listType"] = string(p.ListType)
	}
	putOption(out, "name", p.Name)
	putOption(out, "multiple", p.Multiple)
	putOption(out, "directory", p.Directory)
	putOption(out, "pastable", p.Pastable)
	putOption(out, "disabled", p.Disabled)
	putOption(out, "withCredentials", p.WithCredentials)
	putOption(out, "openFileDialogOnClick", p.OpenFileDialogOnClick)
	putOption(out, "hasControlInside", p.HasControlInside)
	putOption(out, "maxCount", p.MaxCount)
	putOption(out, "showUploadList", p.ShowUploadList)
	if p.ShowUploadListConfig != nil {
		list := map[string]any{}
		putOption(list, "showRemoveIcon", p.ShowUploadListConfig.ShowRemoveIcon)
		putOption(list, "showPreviewIcon", p.ShowUploadListConfig.ShowPreviewIcon)
		putOption(list, "showDownloadIcon", p.ShowUploadListConfig.ShowDownloadIcon)
		if err := staticListContent(p.ShowUploadListConfig, list); err != nil {
			return nil, err
		}
		out["showUploadList"] = list
	}
	if roles := nativeContentRoles(p); len(roles) > 0 {
		out["contentRoles"] = roles
	}
	if p.Headers != nil {
		out["headers"] = p.Headers
	}
	if p.Data != nil {
		out["data"] = p.Data
	}
	if p.Capture != nil {
		switch v := p.Capture.(type) {
		case bool:
			out["capture"] = v
		case string:
			out["capture"] = v
		default:
			return nil, fmt.Errorf("upload: invalid Capture")
		}
	}
	accept, _, err := configuration.EncodeUploadAccept(p.Accept)
	if err != nil {
		return nil, err
	}
	if accept != nil {
		out["accept"] = *accept
	}
	for name, declared := range map[string]option.Value[[]File]{"fileList": p.FileList, "defaultFileList": p.DefaultFileList} {
		if declared.IsNull() {
			out[name] = nil
		} else if list, ok := declared.Get(); ok {
			wire, err := fileListValue(list)
			if err != nil {
				return nil, err
			}
			out[name] = wire
		}
	}
	if p.Progress != nil {
		v, err := progressProps(*p.Progress)
		if err != nil {
			return nil, err
		}
		out["progress"] = v
	}
	return out, nil
}

func progressProps(p progress.Props) (map[string]any, error) {
	if p.Bind.IsSet() {
		return nil, fmt.Errorf("upload: Progress cannot declare a separate percent binding")
	}
	return progress.NativeProps(p)
}
func semanticStates(ctx context.Context, p Props, defaults *config.UploadConfig) ([]protocol.SemanticState, error) {
	states := []protocol.SemanticState{}
	for _, disabled := range []bool{false, true} {
		candidate := cloneProps(p)
		candidate.Disabled = option.Some(disabled)
		provider, local := semantic.Slots{}, semantic.Slots{}
		if defaults.Resolve.IsSet() {
			v, err := semanticstyles.Registry(ctx).Resolve(defaults.Resolve, semantic.Info{Props: candidate})
			if err != nil {
				return nil, err
			}
			provider = v
		}
		if p.ResolveSemantic != nil {
			local = semantic.Clone(p.ResolveSemantic(semantic.Info{Props: candidate}))
		}
		base := semantic.Slots{ClassNames: defaults.ClassNames, Styles: defaults.Styles}
		own := semantic.Slots{ClassNames: p.ClassNames, Styles: p.Styles}
		for _, v := range []semantic.Slots{base, provider, own, local} {
			if err := semanticstyles.ValidateSlots(v, parts...); err != nil {
				return nil, err
			}
		}
		styles := []protocol.SemanticStyle{}
		for _, part := range parts {
			layers := []semantic.Style{base.Styles[part], provider.Styles[part]}
			if part == "trigger" {
				layers = append(layers, defaults.Style)
			}
			layers = append(layers, own.Styles[part], local.Styles[part])
			if part == "trigger" {
				layers = append(layers, p.Style)
			}
			styles = append(styles, semanticstyles.OrderedStyle(part, layers...))
		}
		name := "static"
		if disabled {
			name = "disabled"
		}
		states = append(states, protocol.SemanticState{Key: name, ClassNames: semanticstyles.MergeClasses(base.ClassNames, provider.ClassNames, own.ClassNames, local.ClassNames), Styles: styles})
	}
	return states, nil
}
func expressionWire(e expr.Expression) (*protocol.Expression, error) {
	if !e.IsSet() {
		return nil, nil
	}
	raw, err := e.JSON(false)
	if err != nil {
		return nil, err
	}
	out, err := protocol.Decode[protocol.Expression]("Expression", raw)
	return &out, err
}
func rules(p Props) (*protocol.Expression, *protocol.Expression, error) {
	before := p.BeforeUpload.Resolve
	if p.BeforeUpload.Decision != "" {
		if before.IsSet() {
			return nil, nil, fmt.Errorf("upload: BeforeUpload Decision and Resolve are exclusive")
		}
		if p.BeforeUpload.Decision != Upload && p.BeforeUpload.Decision != Keep && p.BeforeUpload.Decision != Ignore {
			return nil, nil, fmt.Errorf("upload: invalid BeforeUpload decision")
		}
		before = expr.Literal(string(p.BeforeUpload.Decision))
	}
	remove := p.OnRemove.Resolve
	if p.OnRemove.Allow.IsSet() {
		if remove.IsSet() || p.OnRemove.Allow.IsNull() {
			return nil, nil, fmt.Errorf("upload: OnRemove Allow and Resolve are exclusive; Allow cannot be null")
		}
		remove = expr.Literal(p.OnRemove.Allow.Or(true))
	}
	b, err := expressionWire(before)
	if err != nil {
		return nil, nil, err
	}
	r, err := expressionWire(remove)
	return b, r, err
}
