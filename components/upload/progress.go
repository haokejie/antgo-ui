package upload

import (
	"context"
	"fmt"
	"github.com/haokejie/antgo-ui/components/progress"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/value"
)

type progressInput struct {
	UID        string                      `json:"uid"`
	Parameters protocol.ProgressParameters `json:"parameters"`
}

func progressCallbacks(ctx context.Context, p Props) (bool, error) {
	settings, err := config.CurrentConfig(ctx)
	if err != nil {
		return false, err
	}
	return p.Progress != nil && (p.Progress.Format != nil || p.Progress.Rounding != nil || p.Progress.ResolveSemantic != nil) || settings.Progress != nil && settings.Progress.Resolve.IsSet(), nil
}

func effectiveProgress(ctx context.Context, p Props) (progress.Props, error) {
	if p.Progress != nil {
		return progress.CloneProps(*p.Progress), nil
	}
	settings, err := config.CurrentConfig(ctx)
	if err != nil {
		return progress.Props{}, err
	}
	if settings.Upload != nil && !settings.Upload.Progress.IsUndefined() {
		if settings.Upload.Progress.IsNull() {
			return progress.Props{}, nil
		}
		return progress.PropsFromNative(settings.Upload.Progress)
	}
	return progress.Props{Size: []any{-1, 2}, ShowInfo: option.Some(false)}, nil
}

func resolveProgress(ctx context.Context, p Props, files []File, inputs []progressInput) (Props, []protocol.UploadProgressPlan, []renderCall, error) {
	p.progressResolved = map[string]progress.ParentResult{}
	plans := make([]protocol.UploadProgressPlan, 0, len(inputs))
	calls := []renderCall{}
	byUID := map[string]File{}
	for _, file := range files {
		info, err := file.Info()
		if err != nil {
			return p, nil, nil, err
		}
		byUID[info.UID] = file
	}
	base, err := effectiveProgress(ctx, p)
	if err != nil {
		return p, nil, nil, err
	}
	for _, input := range inputs {
		file, exists := byUID[input.UID]
		if !exists {
			return p, nil, nil, fmt.Errorf("upload: Progress input has no current File")
		}
		if _, exists := p.progressResolved[input.UID]; exists {
			return p, nil, nil, fmt.Errorf("upload: duplicate Progress input")
		}
		owner := ContentOwner(p.ID, input.UID, "progressFormat")
		owned := context.WithValue(ctx, roleKey{}, Role{Owner: p.ID, PhysicalOwner: owner, Part: "progressFormat", File: file})
		resolved, err := progress.ResolveParent(owned, base, input.Parameters)
		if err != nil {
			return p, nil, nil, err
		}
		p.progressResolved[input.UID] = resolved
		plans = append(plans, protocol.UploadProgressPlan{Uid: input.UID, Parameters: resolved.Parameters, Semantics: resolved.Semantics, BaseClass: resolved.BaseClass})
		if resolved.HasFormat {
			calls = append(calls, renderCall{UID: input.UID, Role: "progressFormat"})
		}
	}
	return p, plans, calls, nil
}

func readProgressInputs(input value.Value) ([]progressInput, error) {
	v, exists, err := input.Lookup("progress")
	if err != nil || !exists {
		return nil, err
	}
	if v.Kind() != "array" {
		return nil, fmt.Errorf("upload: Renderer Progress inputs require an array")
	}
	var inputs []progressInput
	if err = v.Decode(&inputs); err != nil {
		return nil, err
	}
	return inputs, nil
}
