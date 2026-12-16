package inputnumber

import (
	"bytes"
	"strings"
	"testing"

	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/state"
	"github.com/haokejie/antgo-ui/value"
)

func TestExactInputRequiresStringModeAndLosslessOptions(t *testing.T) {
	app, err := antgo.New(antgo.Options{})
	if err != nil {
		t.Fatal(err)
	}
	id, err := value.ParseBigInt("9007199254740993")
	if err != nil {
		t.Fatal(err)
	}
	decimal, err := value.ParseDecimal("-0.000000000000000001")
	if err != nil {
		t.Fatal(err)
	}
	for _, invalid := range []templ.Component{
		New(Props[value.BigInt]{Value: option.Some(id)}),
		New(Props[value.Decimal]{Bind: state.Bind(state.New("price", decimal)), StringMode: true}),
		New(Props[*value.BigInt]{StringMode: true, Step: "0.5"}),
		New(Props[*value.Decimal]{StringMode: true, Min: 1.5}),
		New(Props[*value.Decimal]{StringMode: true, Max: "1e22"}),
	} {
		if _, err := app.Prepare(t.Context(), antgo.PageProps{}, invalid); err == nil || !strings.Contains(err.Error(), "inputnumber:") {
			t.Fatal("invalid exact binding or prop accepted", err)
		}
	}
	p, err := app.Prepare(t.Context(), antgo.PageProps{}, antgo.Group(
		New(Props[*value.BigInt]{Bind: state.Bind(state.New("id", &id)), StringMode: true, Max: ^uint64(0)}),
		New(Props[*value.Decimal]{Value: option.Some(&decimal), StringMode: true, Step: "0.000000000000000001"})))
	if err != nil {
		t.Fatal(err)
	}
	var body bytes.Buffer
	if err := p.Body().Render(t.Context(), &body); err != nil {
		t.Fatal(err)
	}
	for _, attr := range []string{`value="9007199254740993"`, `aria-valuemax="18446744073709551615"`, `value="-0.000000000000000001"`} {
		if !strings.Contains(body.String(), attr) {
			t.Error("lost exact attribute", attr)
		}
	}
}
