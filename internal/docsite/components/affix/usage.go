package affixdemo

const affixExample = `ref := affix.NewRef("pinned")
affix.New(affix.Props{
    Ref: ref, OffsetTop: option.Some(12.0),
    Target: container.Element("scroll"),
}, content)
button.New(button.Props{
    OnClick: event.Do[button.Click](ref.UpdatePosition()),
}, antgo.Text("重新测量"))

// templ:
// @affix.New(affix.Props{OffsetTop: option.Some(0.0)}) { ... }
`
