package demos

import (
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/icons"
)

// Provider content is serialized, so these examples share the site's registry.
var providerIcons = map[string]icons.Component{
	"calendar":     icons.CalendarOutlined,
	"close-circle": icons.CloseCircleFilled,
	"check":        icons.CheckOutlined,
	"close":        icons.CloseOutlined,
	"down":         icons.DownOutlined,
	"ellipsis":     icons.EllipsisOutlined,
	"info-circle":  icons.InfoCircleOutlined,
	"loading":      icons.LoadingOutlined,
	"reload":       icons.ReloadOutlined,
	"search":       icons.SearchOutlined,
	"warning":      icons.WarningFilled,
}

func providerIcon(name string) content.Node {
	registry, err := DocContentRegistry()
	if err != nil {
		panic(err)
	}
	ref, err := registry.Ref("go:icon-" + name + "@1")
	if err != nil {
		panic(err)
	}
	return content.Use(ref)
}
