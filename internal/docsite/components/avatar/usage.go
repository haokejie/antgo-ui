package avatardemo

const avatarExample = `avatar.New(avatar.Props{
    Size: avatar.Responsive{"xs": 24, "md": 40, "xl": 64},
    Body: content.Text("AG"),
})
avatar.Group(avatar.GroupProps{
    Max: &avatar.Max{Count: option.Some(2.0)},
}, avatar.New(avatar.Props{Body: content.Text("A")}),
   avatar.New(avatar.Props{Body: content.Text("B")}))`
