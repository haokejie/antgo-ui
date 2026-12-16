package selectbox_test

import (
	"github.com/haokejie/antgo-ui/components/selectbox"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/state"
	"strings"
	"testing"
)

type nullableLabelled struct {
	Value *string `json:"value"`
	Label *string `json:"label,omitempty"`
}

func TestNullableLabelledSinglePreservesExplicitNullAcrossValueSources(t *testing.T) {
	for _, source := range []string{"default", "controlled", "binding"} {
		for _, nullOption := range []bool{false, true} {
			t.Run(source+map[bool]string{false: "/empty", true: "/null-option"}[nullOption], func(t *testing.T) {
				props := selectbox.Props[*nullableLabelled]{ID: "nullable-labelled", LabelInValue: true, Placeholder: "Choose"}
				switch source {
				case "default":
					props.DefaultValue = option.Null[*nullableLabelled]()
				case "controlled":
					props.Value = option.Null[*nullableLabelled]()
				case "binding":
					props.Bind = state.Bind(state.New("nullable-labelled-model", (*nullableLabelled)(nil)))
				}
				if nullOption {
					props.Options = []selectbox.Option{{Value: nil, Label: content.Text("Null choice")}}
				}
				_, body, err := renderSelect(t, selectbox.New(props))
				if err != nil {
					t.Fatal(err)
				}
				wire := selectConfig(t, body)
				if value, exists := wire["value"]; !exists || value != nil {
					t.Fatal("explicit null was omitted or replaced", wire)
				}
				if strings.Contains(body, "ant-select-content-has-value") != nullOption {
					t.Fatal("null is empty only when its resolved label is null or missing", body)
				}
				if nullOption && !strings.Contains(body, ">Null choice<input") {
					t.Fatal("the null option's actual label must still be displayed", body)
				}
			})
		}
	}
}
