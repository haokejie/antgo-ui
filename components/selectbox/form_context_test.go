package selectbox_test

import (
	"context"
	"github.com/haokejie/antgo-ui/components/selectbox"
	"github.com/haokejie/antgo-ui/internal/control"
	"io"
	"strings"
	"testing"

	"github.com/a-h/templ"
)

func TestFormItemInputFlagRetainsValidationStatus(t *testing.T) {
	for _, inputLayout := range []bool{true, false} {
		_, body, err := renderSelect(t, templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
			ctx = control.WithStatus(ctx, &control.Status{ID: "calendar-status", Initial: "warning"})
			ctx = control.WithFormItemInput(ctx, inputLayout)
			return selectbox.New(selectbox.Props[string]{ID: "calendar-header-year"}).Render(ctx, w)
		}))
		if err != nil {
			t.Fatal(err)
		}
		if strings.Contains(body, "ant-select-in-form-item") != inputLayout {
			t.Fatal("Select lost the input-layout override", body)
		}
		if !strings.Contains(body, "ant-select-status-warning") || !strings.Contains(body, `data-antgo-status-owner="calendar-status"`) {
			t.Fatal("layout override cleared inherited validation status", body)
		}
	}
	ctx := control.WithFormItemInput(control.WithStatus(t.Context(), &control.Status{ID: "outer"}), false)
	ctx = control.WithStatus(ctx, &control.Status{ID: "nested-item"})
	if !control.IsFormItemInput(ctx) || control.CurrentStatus(ctx).ID != "nested-item" {
		t.Fatal("a nested Form.Item did not restore its own input-layout context")
	}
}

func TestExplicitEmptyStatusSuppressesFormStatus(t *testing.T) {
	_, body, err := renderSelect(t, templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		ctx = control.WithStatus(ctx, &control.Status{ID: "owner", Initial: "warning"})
		return selectbox.New(selectbox.Props[string]{ID: "explicit-empty", HasStatus: true}).Render(ctx, w)
	}))
	if err != nil {
		t.Fatal(err)
	}
	if strings.Contains(body, "ant-select-status-warning") || !strings.Contains(body, `data-antgo-status-explicit="true"`) || !strings.Contains(body, `data-antgo-field-status=""`) {
		t.Fatal("empty explicit status did not suppress inherited warning")
	}
}
