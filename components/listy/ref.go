package listy

import (
	"context"
	"encoding/json"
	"fmt"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/option"
)

func (o ScrollOptions) MarshalJSON() ([]byte, error) {
	out := map[string]any{}
	if o.Key != nil {
		out["key"] = o.Key
	}
	if o.GroupKey != nil {
		out["groupKey"] = o.GroupKey
	}
	if o.Align != "" {
		out["align"] = o.Align
	}
	for name, value := range map[string]option.Value[float64]{"offset": o.Offset, "top": o.Top, "left": o.Left} {
		if value.IsNull() {
			return nil, fmt.Errorf("listy: %s cannot be null", name)
		}
		if n, ok := value.Get(); ok {
			out[name] = n
		}
	}
	return json.Marshal(out)
}

type scrollAction struct {
	ref    Ref
	config []any
}

func (a scrollAction) JSON(ctx context.Context) (json.RawMessage, error) {
	if a.ref.id == "" {
		return nil, fmt.Errorf("listy: zero Ref")
	}
	if len(a.config) > 1 {
		return nil, fmt.Errorf("listy: ScrollTo accepts zero or one argument")
	}
	data := map[string]any{}
	if len(a.config) == 1 {
		var checked json.RawMessage
		if e := run(ctx, "scrollArgument", a.config[0], &checked); e != nil {
			return nil, e
		}
		data["config"] = checked
	}
	return event.NewCommand("listy.scroll", a.ref.id, data).JSON(ctx)
}
