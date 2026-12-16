package docsite

import (
	"context"
	"fmt"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/form"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/internal/docsite/demos"
	"net/http"
)

func submissionScenario(app *antgo.App, mux *http.ServeMux) (demos.Scenario, error) {
	check, err := form.NewValidator[demos.SubmitValues]("/actions/submit-result-check", func(_ context.Context, request form.Validation[demos.SubmitValues]) ([]string, error) {
		var code string
		if request.Value.IsUndefined() {
			return nil, nil
		}
		if err := request.Value.Decode(&code); err != nil {
			return nil, err
		}
		if code == "taken" {
			return []string{"代码已存在"}, nil
		}
		return nil, nil
	})
	if err != nil {
		return demos.Scenario{}, err
	}
	finish, err := event.NewEndpoint[form.Submit[demos.SubmitValues]]("/actions/submit-result-finish", func(_ context.Context, request form.Submit[demos.SubmitValues]) (event.Result, error) {
		return event.Result{Fragments: []event.Fragment{event.Replace("submit-reply", antgo.Text("提交通过："+request.Values.Name))}}, nil
	}, event.WithRegions("submit-reply"))
	if err != nil {
		return demos.Scenario{}, err
	}
	failed, err := event.NewEndpoint[form.Failed[demos.SubmitValues]]("/actions/submit-result-failed", func(_ context.Context, request form.Failed[demos.SubmitValues]) (event.Result, error) {
		text := "提交结果已过期，请重新提交"
		if !request.Message.IsUndefined() {
			var first string
			if err := request.Message.Decode(&first); err != nil {
				return event.Result{}, err
			}
			warnings := 0
			for _, field := range request.ErrorFields {
				warnings += len(field.Warnings)
			}
			text = fmt.Sprintf("提交未通过：%s（%d 个错误字段，%d 条伴随警告）", first, len(request.ErrorFields), warnings)
			if request.OutOfDate {
				text += "；结果已过期"
			}
		}
		return event.Result{Fragments: []event.Fragment{event.Replace("submit-reply", antgo.Text(text))}}, nil
	}, event.WithKind(event.Query), event.WithRegions("submit-reply"))
	if err != nil {
		return demos.Scenario{}, err
	}
	mux.Handle(check.Path(), app.EventHandler(check))
	mux.Handle(finish.Path(), app.EventHandler(finish))
	mux.Handle(failed.Path(), app.EventHandler(failed))
	return demos.SubmissionForm(check.Binding(), finish.Binding(), failed.Binding()), nil
}
