package docsite

import (
	"github.com/haokejie/antgo-ui/components/avatar"
	"github.com/haokejie/antgo-ui/components/form"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/components/message"
	"github.com/haokejie/antgo-ui/components/selectbox"
	"github.com/haokejie/antgo-ui/components/space"
	nodes "github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"

	"github.com/a-h/templ"
)

const installCommand = "go get -tool github.com/haokejie/antgo-ui/cmd/antgo@" + releaseVersion

type homeInvitation struct {
	Email string
	Role  *string
}

func homeInviteForm() templ.Component {
	ref := form.NewRef("home-invitation", option.Some(homeInvitation{Role: new("成员")}))
	return form.New(form.Props[homeInvitation]{
		Ref:   ref,
		Attrs: templ.Attributes{"aria-label": "邀请成员示例"},
		OnFinish: event.Do[form.Submit[homeInvitation]](
			message.Success("邀请演示完成，未发送邮件"),
			ref.Reset(),
		),
	}, homeInviteDetails(ref))
}

func homeMembers() templ.Component {
	var members []templ.Component
	for _, name := range []string{"member-1.jpg", "member-2.jpg", "member-3.jpg", "member-4.jpg"} {
		members = append(members, avatar.New(avatar.Props{
			Src: nodes.Text("/static/home/" + name), Alt: option.Some(""),
		}))
	}
	return avatar.Group(avatar.GroupProps{Size: "large"}, members...)
}

func homeInviteFields() templ.Component {
	email := form.Item(form.ItemProps{
		Name: form.Path("Email"), NoStyle: true,
		Rules: []form.Rule{form.Required("请输入邮箱地址"), {Type: "email", Message: "请输入有效的邮箱地址"}},
	}, input.New(input.Props{
		Placeholder: "输入邮箱地址", AutoComplete: option.Some("off"),
		Attrs: templ.Attributes{"aria-label": "邮箱地址", "inputmode": "email"},
		Style: semantic.Style{"flex": "1", "min-width": "0"},
	}))
	role := form.Item(form.ItemProps{Name: form.Path("Role"), NoStyle: true},
		selectbox.New(selectbox.Props[*string]{
			Attrs:   templ.Attributes{"aria-label": "成员角色"},
			Style:   semantic.Style{"width": "94px"},
			Options: []selectbox.Option{{Value: "成员"}, {Value: "管理员"}, {Value: "访客"}},
		}))
	return form.Item(form.ItemProps{}, space.Compact(space.CompactProps{Block: true}, email, role))
}
