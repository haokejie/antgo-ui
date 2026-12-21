package icondemo

import (
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/space"
	"github.com/haokejie/antgo-ui/icons"
)

// Demo: basic
func Basic() templ.Component {
	return space.New(space.Props{},
		icons.HomeOutlined(),
		icons.SettingFilled(),
		icons.SmileOutlined(),
		icons.SyncOutlined(icons.Props{Spin: true}),
		icons.SmileOutlined(icons.Props{Rotate: 180}),
		icons.LoadingOutlined(),
	)
}

// Demo: two-tone
func TwoTone() templ.Component {
	return space.New(space.Props{},
		icons.SmileTwoTone(),
		icons.HeartTwoTone(icons.Props{TwoToneColor: "#eb2f96"}),
		icons.CheckCircleTwoTone(icons.Props{TwoToneColor: "#52c41a"}),
	)
}

// Demo: custom
func Custom() templ.Component {
	heart := templ.Raw(`<svg viewBox="0 0 24 24" width="1em" height="1em" fill="currentColor" aria-hidden="true">
        <path d="M12 22 2 12C-4 4 6-2 12 5c6-7 16-1 10 7Z"/>
    </svg>`)
	panda := templ.Raw(`<svg viewBox="0 0 32 32" width="1em" height="1em" fill="#625d65" aria-hidden="true">
        <circle cx="6" cy="6" r="5"/><circle cx="26" cy="6" r="5"/>
        <ellipse cx="16" cy="17" rx="16" ry="14" fill="#ffebd2"/>
        <ellipse cx="16" cy="23" rx="7" ry="7" fill="white"/>
        <ellipse cx="9" cy="16" rx="4" ry="6" transform="rotate(40 9 16)"/>
        <ellipse cx="23" cy="16" rx="4" ry="6" transform="rotate(-40 23 16)"/>
        <circle cx="10" cy="15" r="1" fill="white"/><circle cx="22" cy="15" r="1" fill="white"/>
        <path d="M13 23Q16 21 19 23Q16 28 13 23"/>
    </svg>`)
	return space.New(space.Props{},
		icons.Custom(heart, icons.Props{Color: "hotpink", Attrs: templ.Attributes{"aria-label": "爱心"}}),
		icons.Custom(panda, icons.Props{Size: 32, Attrs: templ.Attributes{"aria-label": "熊猫"}}),
		icons.HomeOutlined(),
	)
}

// Demo: iconfont
func Iconfont() templ.Component {
	symbols := templ.Raw(`<svg width="0" height="0" aria-hidden="true">
        <symbol id="icon-exit" viewBox="0 0 24 24"><path d="M11 2H2v20h9v-2H4V4h7ZM9 11v2h10l-4 4 1.5 1.5L23 12l-6.5-6.5L15 7l4 4Z"/></symbol>
        <symbol id="icon-facebook" viewBox="0 0 24 24"><path d="M14 23V13h3l.5-4H14V7q0-2 2-2h2V1h-3q-5 0-5 5v3H7v4h3v10Z"/></symbol>
        <symbol id="icon-twitter" viewBox="0 0 24 24"><path d="M23 4q-1.4.7-2.7.8a4.7 4.7 0 0 0 2-2.5q-1.4.9-3 1.2a4.6 4.6 0 0 0-8 4.3q-6-.3-9.5-4.8a4.6 4.6 0 0 0 1.4 6.2l-2-.5a4.6 4.6 0 0 0 3.7 4.5l-2 .1q.8 2.9 4.3 3.2-3 2.3-7 2 3.3 2.2 7.2 2.2 13.3 0 13.3-13.5Z"/></symbol>
    </svg>`)
	return antgo.Group(symbols, space.New(space.Props{},
		icons.Symbol("icon-exit"),
		icons.Symbol("icon-facebook", icons.Props{Color: "#1877f2"}),
		icons.Symbol("icon-twitter"),
	))
}

// Demo: scriptUrl
func Multiple() templ.Component {
	// 合并本地资源时为每组 symbol 使用不同的 ID 前缀。
	code := templ.Raw(`<svg width="0" height="0" aria-hidden="true">
        <symbol id="code-terminal" viewBox="0 0 24 24"><path d="M8 4 0 12l8 8 2-2-6-6 6-6Zm8 0-2 2 6 6-6 6 2 2 8-8Z"/></symbol>
    </svg>`)
	shop := templ.Raw(`<svg width="0" height="0" aria-hidden="true">
        <symbol id="shop-cart" viewBox="0 0 24 24"><path d="M0 2h5l1 4h17l-3 10H6L3 4H0Z"/><circle cx="8" cy="20" r="2"/><circle cx="18" cy="20" r="2"/></symbol>
    </svg>`)
	return antgo.Group(code, shop, space.New(space.Props{},
		icons.Symbol("code-terminal"),
		icons.JavaOutlined(),
		icons.Symbol("shop-cart"),
		icons.PythonOutlined(),
	))
}
