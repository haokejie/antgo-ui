package form

import (
	"context"
	"fmt"
	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/internal/control"
	builtinIcons "github.com/haokejie/antgo-ui/internal/icons"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/option"
	"io"
)

type ValidateStatus string

const (
	StatusNone       ValidateStatus = ""
	StatusSuccess    ValidateStatus = "success"
	StatusWarning    ValidateStatus = "warning"
	StatusError      ValidateStatus = "error"
	StatusValidating ValidateStatus = "validating"
)

// FeedbackIcon replaces one status glyph. Hidden explicitly suppresses it;
// an absent Content uses the corresponding default Ant Design glyph.
type FeedbackIcon struct {
	Content templ.Component
	Hidden  bool
}
type FeedbackIcons map[ValidateStatus]FeedbackIcon
type feedbackSet struct {
	icons FeedbackIcons
	err   error
}

func snapshotFeedback(icons FeedbackIcons) feedbackSet {
	if icons == nil {
		return feedbackSet{}
	}
	result := feedbackSet{icons: FeedbackIcons{}}
	for status, icon := range icons {
		text := string(status)
		if _, err := protocol.Marshal("FormItemStatus", protocol.FormItemStatus{Form: "", Parent: "", Status: &text}); err != nil {
			result.err = err
			return result
		}
		if icon.Hidden && icon.Content != nil {
			result.err = fmt.Errorf("form: hidden feedback icon cannot have content")
			return result
		}
		result.icons[status] = icon
	}
	return result
}

type feedbackTextKey struct{}
type FeedbackTextSource string

const (
	FeedbackStatus       FeedbackTextSource = "status"
	FeedbackErrors       FeedbackTextSource = "errors"
	FeedbackWarnings     FeedbackTextSource = "warnings"
	FeedbackErrorCount   FeedbackTextSource = "error-count"
	FeedbackWarningCount FeedbackTextSource = "warning-count"
)

type FeedbackTextProps struct {
	Source    FeedbackTextSource
	Separator string
}

// FeedbackText reads current status/errors/warnings inside a custom icon without
// invoking Go over HTTP. Validation messages remain plain text.
func FeedbackText(props FeedbackTextProps) templ.Component {
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		initial, ok := ctx.Value(feedbackTextKey{}).(string)
		if !ok {
			return fmt.Errorf("form: FeedbackText requires feedback icon content")
		}
		text := ""
		switch props.Source {
		case FeedbackStatus:
			text = initial
		case FeedbackErrors, FeedbackWarnings:
		case FeedbackErrorCount, FeedbackWarningCount:
			text = "0"
		default:
			return fmt.Errorf("form: invalid feedback text source")
		}
		return feedbackTextTemplate(string(props.Source), props.Separator, text).Render(ctx, w)
	})
}

func itemStatus(ctx context.Context, id, form, prefix string, noStyle bool, feedback option.Value[bool], status option.Value[ValidateStatus], icons, defaults feedbackSet) (*control.Status, string, error) {
	if feedback.IsNull() || status.IsNull() {
		return nil, "", fmt.Errorf("form: feedback/status cannot be null")
	}
	if icons.err != nil {
		return nil, "", icons.err
	}
	if defaults.err != nil {
		return nil, "", defaults.err
	}
	wire := protocol.FormItemStatus{Form: form, NoStyle: noStyle}
	parent := control.CurrentStatus(ctx)
	if parent != nil {
		wire.Parent = parent.ID
	}
	current := &control.Status{ID: id, Form: form}
	if value, ok := status.Get(); ok {
		raw := string(value)
		wire.Status = &raw
		current.Initial = raw
	} else if noStyle && parent != nil {
		current.Initial = parent.Initial
	}
	if value, ok := feedback.Get(); ok {
		wire.Feedback = &value
		current.HasFeedback = value
	} else if noStyle && parent != nil {
		current.HasFeedback = parent.HasFeedback
	}
	if icons.icons != nil {
		if value, ok := feedback.Get(); ok && !value {
			return nil, "", fmt.Errorf("form: FeedbackIcons conflicts with HasFeedback=false")
		}
		enabled := true
		wire.Feedback = &enabled
		current.HasFeedback = true
	}
	raw, err := protocol.Marshal("FormItemStatus", wire)
	if err != nil {
		return nil, "", err
	}
	selected := icons.icons
	if selected == nil {
		selected = defaults.icons
	}
	current.IconInitial = current.Initial
	if noStyle && wire.Feedback == nil && parent != nil {
		current.IconInitial = parent.IconInitial
		current.RenderFeedback = parent.RenderFeedback
	} else {
		initial := current.Initial
		current.RenderFeedback = func(ctx context.Context) templ.Component {
			ctx = context.WithValue(control.WithoutStatus(control.WithoutField(ctx)), feedbackTextKey{}, initial)
			var entries []templ.Component
			for _, state := range []ValidateStatus{StatusSuccess, StatusWarning, StatusError, StatusValidating} {
				icon := selected[state]
				if icon.Hidden {
					continue
				}
				content := icon.Content
				if content == nil {
					name := map[ValidateStatus]string{StatusSuccess: "check-circle", StatusWarning: "exclamation-circle", StatusError: "close-circle", StatusValidating: "loading"}[state]
					content = builtinIcons.Icon(name, templ.Attributes{}, defaultFeedbackTemplate(string(state)))
				}
				entries = append(entries, feedbackSlotTemplate(prefix, string(state), initial == string(state), content))
			}
			return templ.ComponentFunc(func(_ context.Context, w io.Writer) error {
				for _, entry := range entries {
					if err := entry.Render(ctx, w); err != nil {
						return err
					}
				}
				return nil
			})
		}
	}
	return current, string(raw), nil
}
