package mentions

import (
	"bytes"
	"context"
	"encoding/json"
	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/components/form"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/internal/configuration"
	"github.com/haokejie/antgo-ui/internal/devwarning"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/render"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/theme"
	"html"
	"io"
	"regexp"
	"strings"
	"testing"
)

func TestDevelopmentTokenConsumerNamesActualComponent(t *testing.T) {
	for _, development := range []bool{false, true} {
		ctx := render.WithScope(t.Context(), render.NewScope())
		ctx = devwarning.WithContext(ctx, development, nil)
		ctx, _, err := configuration.Initialize(ctx, theme.Config{}, protocol.ConfigSpec{})
		if err != nil {
			t.Fatal(err)
		}
		var out bytes.Buffer
		if err := New(Props{ID: "mentions-consumer"}).Render(ctx, &out); err != nil {
			t.Fatal(err)
		}
		attrs := regexp.MustCompile(`data-antgo-token-consumer(?:="([^"]*)")?`).FindAllStringSubmatch(out.String(), -1)
		if development {
			if len(attrs) != 1 || attrs[0][1] != "Mentions" {
				t.Fatal("development consumer must name Mentions", attrs)
			}
		} else if len(attrs) != 0 {
			t.Fatal("production emitted development consumer metadata", attrs)
		}
	}
}

func direct(t *testing.T, props Props) (map[string]any, string, error) {
	t.Helper()
	ctx := render.WithScope(t.Context(), render.NewScope())
	ctx, _, err := configuration.Initialize(ctx, theme.Config{}, protocol.ConfigSpec{})
	if err != nil {
		t.Fatal(err)
	}
	ctx = templ.WithChildren(ctx, templ.ComponentFunc(func(context.Context, io.Writer) error { t.Error("consumed inherited children"); return nil }))
	var b bytes.Buffer
	if err = New(props).Render(ctx, &b); err != nil {
		return nil, b.String(), err
	}
	m := regexp.MustCompile(`data-antgo-props="([^"]*)"`).FindStringSubmatch(b.String())
	if len(m) != 2 {
		t.Fatal("missing Mentions root")
	}
	var c map[string]any
	err = json.Unmarshal([]byte(html.UnescapeString(m[1])), &c)
	return c, b.String(), err
}
func TestSingleTextareaAndFiniteLabelLifecycle(t *testing.T) {
	calls := 0
	label := templ.ComponentFunc(func(_ context.Context, w io.Writer) error {
		calls++
		_, err := io.WriteString(w, "<strong>Go label</strong>")
		return err
	})
	c, body, err := direct(t, Props{Ref: NewRef("mention-direct"), DefaultValue: option.Some("Hi @Al"), Options: []Option{{Value: option.Some("Alpha"), Label: content.View(label)}}})
	if err != nil {
		t.Fatal(err)
	}
	if calls != 1 || strings.Count(body, "<textarea") != 1 || strings.Contains(body, `data-antgo-component="input"`) || !strings.Contains(body, "<strong>Go label</strong>") {
		t.Fatal("textarea or finite content ownership differs", calls)
	}
	outer := strings.Index(body, `data-antgo-mentions-sources="mention-direct-root"`)
	siblings := strings.Index(body, `</ul><div id="mention-direct-root-menu-sources"`)
	candidates := strings.Index(body, `data-antgo-menu-candidate-source="0"`)
	if outer < 0 || siblings < outer || candidates < siblings {
		t.Fatal("Mentions source must retain the Menu UL and its adjacent pristine bank")
	}
	if c["value"] != "Hi @Al" || c["controlled"] != false || c["filter"] != true || c["allowClear"] != false {
		t.Fatal(c)
	}
	if !strings.Contains(body, `id="mention-direct"`) || !strings.Contains(body, `id="mention-direct-root"`) || !strings.Contains(body, `class="rc-textarea"`) {
		t.Fatal("wrong native identity", regexp.MustCompile(`<textarea[^>]*>`).FindString(body))
	}
}
func TestPresenceAndValidation(t *testing.T) {
	c, _, err := direct(t, Props{ID: "presence", Prefix: []string{}, Split: option.Some(""), FilterOption: false, Options: []Option{{Value: option.Some(""), Key: option.Some("empty")}}})
	if err != nil {
		t.Fatal(err)
	}
	if len(c["prefixes"].([]any)) != 0 || c["split"] != "" || c["filter"] != false {
		t.Fatal(c)
	}
	for _, p := range []Props{{Prefix: 1}, {FilterOption: true}, {Options: []Option{{Value: option.Some("same")}, {Value: option.Some("same")}}}, {Placement: "right"}} {
		if _, _, err = direct(t, p); err == nil {
			t.Fatal("accepted invalid declaration")
		}
	}
}
func TestGetMentionsUsesIndependentTokenParser(t *testing.T) {
	got, err := GetMentions("@Alpha #Beta @", MentionConfig{Prefix: []string{"@", "#"}})
	if err != nil {
		t.Fatal(err)
	}
	if len(got) != 2 || got[0] != (Mention{"@", "Alpha"}) || got[1] != (Mention{"#", "Beta"}) {
		t.Fatal(got)
	}
	got, err = GetMentions("a@Alpha @Beta")
	if err != nil || len(got) != 1 || got[0].Value != "Beta" {
		t.Fatal(got, err)
	}
	got, err = GetMentions("@Alpha\r\n@Beta\n@Gamma")
	if err != nil || len(got) != 3 || got[1].Value != "Beta" || got[2].Value != "Gamma" {
		t.Fatal(got, err)
	}
	got, err = GetMentions("@Alpha\n@Beta,@Gamma", MentionConfig{Split: option.Some(",")})
	if err != nil || len(got) != 2 || got[0].Value != "Alpha\n@Beta" {
		t.Fatal(got, err)
	}
	if _, err = GetMentions("", MentionConfig{}, MentionConfig{}); err == nil {
		t.Fatal("accepted multiple configs")
	}
}

func TestFormFeedbackUsesMentionsSuffixAndOneOwnedHolder(t *testing.T) {
	for _, local := range []string{"", "error"} {
		t.Run("local="+local, func(t *testing.T) {
			ctx := render.WithScope(t.Context(), render.NewScope())
			ctx, _, err := configuration.Initialize(ctx, theme.Config{}, protocol.ConfigSpec{})
			if err != nil {
				t.Fatal(err)
			}
			type values struct {
				Text string `json:"text"`
			}
			var body bytes.Buffer
			child := form.New(form.Props[values]{ID: "mention-form"}, form.Item(form.ItemProps{Name: form.Path("text"), HasFeedback: option.Some(true), ValidateStatus: option.Some(form.StatusWarning)}, New(Props{ID: "mention-feedback", Status: local})))
			if err = child.Render(ctx, &body); err != nil {
				t.Fatal(err)
			}
			html := body.String()
			suffix := strings.Index(html, `data-antgo-part="mentions-suffix"`)
			holder := strings.Index(html, `data-antgo-part="form-feedback"`)
			if suffix < 0 || holder < suffix || strings.Count(html, `data-antgo-part="form-feedback"`) != 1 || strings.Count(html, `data-antgo-feedback-slot=`) != 4 {
				t.Fatal("Mentions did not expose one owned feedback holder inside its actual suffix")
			}
			if !regexp.MustCompile(`data-antgo-part="form-feedback"[^>]*data-antgo-feedback-owner="[^"]+"[^>]*aria-hidden="true" inert`).MatchString(html) {
				t.Fatal("feedback ownership or decorative contract missing")
			}
			wanted := local
			if wanted == "" {
				wanted = "warning"
			}
			if !strings.Contains(html, `data-antgo-input-status="`+local+`"`) || !strings.Contains(html, "ant-mentions-status-"+wanted) || strings.Contains(html, `data-antgo-component="input"`) {
				t.Fatal("Mentions inherited/local status or actual component identity differs")
			}
		})
	}
}

func TestMentionsPopupKeepsMenuAndCandidateBankTogether(t *testing.T) {
	for _, kind := range []string{"wrap", "replace", "duplicate"} {
		_, body, err := direct(t, Props{ID: "people", PopupRender: func(_ context.Context, info PopupRenderInfo) (templ.Component, error) {
			if info.Owner != "people-root" {
				t.Error("incorrect popup owner", info.Owner)
			}
			switch kind {
			case "wrap":
				return templ.Join(templ.Raw("<section>"), info.Origin, templ.Raw("</section>")), nil
			case "replace":
				return templ.Raw("replacement"), nil
			default:
				return templ.Join(info.Origin, info.Origin), nil
			}
		}})
		if kind == "duplicate" {
			if err == nil || !strings.Contains(err.Error(), "only render once") {
				t.Error("duplicate Origin", err)
			}
			continue
		}
		if err != nil {
			t.Fatal(err)
		}
		if !strings.Contains(body, `data-antgo-mentions-template="`+kind+`"`) || strings.Contains(body, `id="people-root-menu-sources"`) != (kind == "wrap") {
			t.Error("unexpected popup content", kind)
		}
	}
}
