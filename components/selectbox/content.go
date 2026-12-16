package selectbox

import (
	"bytes"
	"context"
	"fmt"
	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/internal/contents"
	"github.com/haokejie/antgo-ui/internal/render"
)

type preparedLabel struct {
	ID, Role string
	Body     templ.Component
}

// A label has two actual placements: its option and its selection. Prepare each
// placement once, so nested components receive independent identities. The
// selection source is reused for SSR without executing its Go content again.
func prepareLabels(ctx context.Context, scope *render.Scope, labels []optionContent, selected []selectedLabel, selectionRoles ...bool) ([]preparedLabel, error) {
	result := make([]preparedLabel, 0, len(labels)*2)
	roles := []string{"option", "selection"}
	if len(selectionRoles) > 0 && !selectionRoles[0] {
		roles = roles[:1]
	}
	active := map[string]bool{}
	for _, item := range selected {
		active[item.ContentID] = true
	}
	for _, item := range labels {
		for _, role := range roles {
			if item.Group && role == "selection" {
				continue
			}
			var body bytes.Buffer
			restore := func() {}
			if role != "selection" || !active[item.ID] {
				restore = scope.DeferStyles()
			}
			err := contents.Render(item.Node, nil).Render(ctx, &body)
			restore()
			if err != nil {
				return nil, err
			}
			prepared := templ.Raw(body.String())
			result = append(result, preparedLabel{ID: item.ID, Role: role, Body: prepared})
			if role == "selection" {
				for i := range selected {
					if selected[i].ContentID == item.ID {
						selected[i].Content = prepared
					}
				}
			}
		}
	}
	if len(roles) > 1 {
		for _, item := range selected {
			if item.ContentID != "" && item.Content == nil {
				return nil, fmt.Errorf("selectbox: undeclared prepared selection content")
			}
		}
	}
	return result, nil
}
