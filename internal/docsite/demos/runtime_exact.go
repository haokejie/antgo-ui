package demos

import (
	"context"

	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/form"
	"github.com/haokejie/antgo-ui/components/inputnumber"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
	"github.com/haokejie/antgo-ui/value"
)

type ExactOrder struct {
	ID     *value.BigInt  `json:"id"`
	Amount *value.Decimal `json:"amount"`
}

const ExactRegion = "exact-receipt"
const exactStep = "0.000000000000000001"

func ExactRuntime(submit event.Binding[form.Submit[ExactOrder]]) (Scenario, error) {
	id, err := value.ParseBigInt("9007199254740993")
	if err != nil {
		return Scenario{}, err
	}
	amount, err := value.ParseDecimal("123.000000000000000001")
	if err != nil {
		return Scenario{}, err
	}
	ref := form.NewRef("exact-form", option.Some(ExactOrder{ID: &id, Amount: &amount}))
	receipt := state.New("exact-result", ExactOrder{})
	full := semantic.Style{"width": "100%"}
	return Scenario{
		ID: "runtime-exact", Wide: true, Title: "大整数与高精度小数",
		Description: "试着把订单号加一，或用方向键调整金额的第 18 位小数。提交后，Go 会原样返回两个值，只更新回执。清空金额再提交，可观察空值与 0 的区别。",
		Content: antgo.Group(
			form.New(form.Props[ExactOrder]{Ref: ref, Class: "docs-form", Layout: "vertical", OnFinish: submit},
				form.Item(form.ItemProps{Name: form.Path("id"), Label: "订单号", Rules: []form.Rule{form.Required("请输入订单号")}},
					inputnumber.New(inputnumber.Props[*value.BigInt]{ID: "exact-id", StringMode: true, Style: full})),
				form.Item(form.ItemProps{Name: form.Path("amount"), Label: "金额"},
					inputnumber.New(inputnumber.Props[*value.Decimal]{ID: "exact-amount", StringMode: true, Step: exactStep, Style: full})),
				form.Item(form.ItemProps{},
					button.New(button.Props{ID: "exact-submit", Type: button.Primary, HTMLType: button.Submit}, antgo.Text("提交订单")),
					button.New(button.Props{ID: "exact-reset", HTMLType: button.Reset, Style: semantic.Style{"margin-inline-start": "8px"}}, antgo.Text("恢复初值"))),
			),
			antgo.Region(ExactRegion, exactReceipt(receipt, "等待提交")),
		),
	}, nil
}

func exactReceipt(ref state.Ref[ExactOrder], title string) templ.Component {
	full := semantic.Style{"width": "100%"}
	return element.New("div", element.Props{Class: "docs-form", Attrs: templ.Attributes{"aria-live": "polite"}},
		element.New("strong", element.Props{}, antgo.Text(title)),
		element.New("label", element.Props{Attrs: templ.Attributes{"for": "exact-return-id"}}, antgo.Text("回执订单号")),
		inputnumber.New(inputnumber.Props[*value.BigInt]{ID: "exact-return-id", StringMode: true, ReadOnly: true, Style: full, Placeholder: "订单号", Attrs: templ.Attributes{"aria-label": "回执订单号"}, Bind: state.Field[*value.BigInt](ref, form.Path("id"))}),
		element.New("label", element.Props{Attrs: templ.Attributes{"for": "exact-return-amount"}}, antgo.Text("回执金额")),
		inputnumber.New(inputnumber.Props[*value.Decimal]{ID: "exact-return-amount", StringMode: true, ReadOnly: true, Style: full, Placeholder: "未填写金额", Attrs: templ.Attributes{"aria-label": "回执金额"}, Bind: state.Field[*value.Decimal](ref, form.Path("amount"))}),
	)
}

func SubmitExactOrder(_ context.Context, e form.Submit[ExactOrder]) (event.Result, error) {
	ref := state.New("exact-result", ExactOrder{})
	return event.Result{
		Commands:  []event.Command{event.Send(state.Set(ref, e.Values))},
		Fragments: []event.Fragment{event.Replace(ExactRegion, exactReceipt(ref, "Go 已收到订单"))},
	}, nil
}
