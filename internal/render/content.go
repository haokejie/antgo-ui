package render

import (
	"bytes"
	"context"
	"fmt"
	"strings"

	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/internal/protocol"
)

// PrepareContent renders one owned content source. The owner namespaces IDs and
// scopes; it does not declare a Region or manufacture a Region revision.
func PrepareContent(ctx context.Context, owner, source string, child templ.Component) (protocol.PreparedContent, error) {
	if owner == "" || strings.ContainsAny(owner, " \t\r\n\x00") || source == "" || len(source) > 65536 || strings.ContainsRune(source, '\x00') {
		return protocol.PreparedContent{}, fmt.Errorf("antgo: invalid prepared content identity")
	}
	application, err := ApplicationFrom(ctx)
	if err != nil {
		return protocol.PreparedContent{}, err
	}
	if application.FragmentThemes == nil {
		return protocol.PreparedContent{}, fmt.Errorf("antgo: missing prepared content configuration runtime")
	}
	scope, err := FromContext(ctx)
	if err != nil {
		return protocol.PreparedContent{}, err
	}
	if err = scope.ClaimID(owner); err != nil {
		return protocol.PreparedContent{}, err
	}
	ctx = WithRegion(WithFragment(templ.ClearChildren(ctx), owner), owner)
	var body bytes.Buffer
	if child != nil {
		if err = child.Render(ctx, &body); err != nil {
			return protocol.PreparedContent{}, err
		}
	}
	if strings.Contains(strings.ToLower(body.String()), "<script") {
		return protocol.PreparedContent{}, fmt.Errorf("antgo: prepared content must not contain scripts")
	}
	themes, err := application.FragmentThemes(ctx, owner)
	if err != nil {
		return protocol.PreparedContent{}, err
	}
	return protocol.PreparedContent{Owner: owner, Source: source, Html: body.String(), Models: scope.RegionModels(owner), Themes: themes}, nil
}
