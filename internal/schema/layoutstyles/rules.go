// Package layoutstyles owns pinned Layout/Sider structural rules and dimensions.
package layoutstyles

import (
	_ "embed"
	"encoding/json"
	"github.com/haokejie/antgo-ui/internal/ownedstyles"
)

//go:embed rules.json
var data []byte

type Rules struct {
	Component, Sider              string
	Breakpoints, Icons, ViewBoxes map[string]string
}

func Source() Rules {
	var r Rules
	if err := json.Unmarshal(data, &r); err != nil {
		panic(err)
	}
	return r
}

var Sheet = ownedstyles.New("layout", "layout", "layout", data, "component")
var SiderSheet = ownedstyles.New("layout-sider", "layout-sider", "layout", data, "sider")
