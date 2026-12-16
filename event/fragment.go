package event

import (
	"bytes"
	"context"
	"fmt"
	"slices"
	"strings"

	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/render"
)

// Fragment replaces only a declared Region's children. Reset discards local uncontrolled state.
// Model state changes must be explicit commands; they can be shared outside this Region.
type Fragment struct {
	Region  string
	Content templ.Component
	Reset   bool
}

func Replace(region string, children ...templ.Component) Fragment {
	return Fragment{Region: region, Content: render.Group(children...)}
}

// WithRegions declares the Region targets an endpoint is permitted to replace.
func WithRegions(ids ...string) EndpointOption {
	return func(options *endpointOptions) { options.targets = slices.Clone(ids) }
}

func (e *Endpoint[E]) renderFragments(ctx context.Context, envelope protocol.Envelope, fragments []Fragment) ([]protocol.Fragment, []protocol.Resource, error) {
	application, err := render.ApplicationFrom(ctx)
	if err != nil {
		return nil, nil, err
	}
	scope, err := render.FromContext(ctx)
	if err != nil {
		return nil, nil, err
	}
	output := make([]protocol.Fragment, 0, len(fragments))
	seen := map[string]bool{}
	for _, fragment := range fragments {
		if seen[fragment.Region] || !slices.Contains(e.targets, fragment.Region) {
			return nil, nil, fmt.Errorf("event: undeclared or duplicate Region target %q", fragment.Region)
		}
		seen[fragment.Region] = true
		previous, exists := envelope.Regions[fragment.Region]
		if !exists || previous < 1 {
			return nil, nil, fmt.Errorf("event: missing Region revision %q", fragment.Region)
		}
		if err = scope.ClaimID(fragment.Region); err != nil {
			return nil, nil, err
		}
		scope.Require("base")
		var body bytes.Buffer
		if application.FragmentContext == nil || application.FragmentThemes == nil {
			return nil, nil, fmt.Errorf("event: missing fragment configuration runtime")
		}
		fragmentContext, err := application.FragmentContext(templ.ClearChildren(ctx), fragment.Region)
		if err != nil {
			return nil, nil, err
		}
		fragmentContext = render.WithRegion(fragmentContext, fragment.Region)
		if fragment.Content != nil {
			if err = fragment.Content.Render(fragmentContext, &body); err != nil {
				return nil, nil, err
			}
		}
		if strings.Contains(strings.ToLower(body.String()), "<script") {
			return nil, nil, fmt.Errorf("event: Region fragments must not contain scripts")
		}
		themes, err := application.FragmentThemes(fragmentContext, fragment.Region)
		if err != nil {
			return nil, nil, err
		}
		output = append(output, protocol.Fragment{Region: fragment.Region, Previous: previous, Revision: previous + 1, Html: body.String(), Models: scope.RegionModels(fragment.Region), Reset: fragment.Reset, Themes: themes})
	}
	if application.Bundle == nil {
		return nil, nil, fmt.Errorf("event: missing application resources")
	}
	resources, err := application.Bundle.Describe(application.Prefix, scope.Resources())
	return output, resources, err
}
