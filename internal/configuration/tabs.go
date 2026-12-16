package configuration

import (
	"fmt"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/internal/contents"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/semanticstyles"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"math"
)

// TabsConfig is replaced as a complete object by a nested Provider.
type TabsConfig struct {
	semantic.Config
	AddIcon, RemoveIcon, MoreIcon content.Node
	More                          *TabsMoreConfig
	Indicator                     *TabsIndicator
}
type TabsMoreConfig struct{ Icon content.Node }
type TabsIndicator struct {
	Size  option.Value[float64]
	Align string
}

func EncodeTabs(v *TabsConfig) (*protocol.TabsDefaults, error) {
	if v == nil {
		return nil, nil
	}
	for _, n := range []content.Node{v.AddIcon, v.RemoveIcon, v.MoreIcon} {
		if n.Kind() == "builtin" {
			return nil, fmt.Errorf("config: Tabs icons require a registered reference or scalar")
		}
	}
	if v.More != nil && v.More.Icon.Kind() == "builtin" {
		return nil, fmt.Errorf("config: Tabs More icon requires a registered reference or scalar")
	}
	p := &protocol.TabsDefaults{Semantic: *semanticstyles.Encode(&v.Config)}
	var e error
	p.AddIcon, e = contents.Encode(v.AddIcon)
	if e != nil {
		return nil, e
	}
	p.RemoveIcon, e = contents.Encode(v.RemoveIcon)
	if e != nil {
		return nil, e
	}
	p.MoreIcon, e = contents.Encode(v.MoreIcon)
	if e != nil {
		return nil, e
	}
	if v.More != nil {
		p.More = &protocol.TabsMoreDefaults{}
		p.More.Icon, e = contents.Encode(v.More.Icon)
		if e != nil {
			return nil, e
		}
	}
	if v.Indicator != nil {
		align := v.Indicator.Align
		if align == "" {
			align = "center"
		}
		if align != "start" && align != "center" && align != "end" {
			return nil, fmt.Errorf("config: invalid Tabs indicator alignment")
		}
		if v.Indicator.Size.IsNull() {
			return nil, fmt.Errorf("config: Tabs indicator cannot be null")
		}
		p.Indicator = &protocol.TabsIndicatorDefaults{Align: align}
		if q, ok := v.Indicator.Size.Get(); ok {
			if math.IsNaN(q) || math.IsInf(q, 0) || math.Abs(q) > 9007199254740991 {
				return nil, fmt.Errorf("config: invalid Tabs indicator size")
			}
			p.Indicator.Size = &q
		}
	}
	return p, nil
}
func DecodeTabs(v *protocol.TabsDefaults) (*TabsConfig, error) {
	if v == nil {
		return nil, nil
	}
	p := &TabsConfig{Config: *semanticstyles.Decode(&v.Semantic)}
	var e error
	p.AddIcon, e = contents.Decode(v.AddIcon)
	if e != nil {
		return nil, e
	}
	p.RemoveIcon, e = contents.Decode(v.RemoveIcon)
	if e != nil {
		return nil, e
	}
	p.MoreIcon, e = contents.Decode(v.MoreIcon)
	if e != nil {
		return nil, e
	}
	if v.More != nil {
		p.More = &TabsMoreConfig{}
		p.More.Icon, e = contents.Decode(v.More.Icon)
		if e != nil {
			return nil, e
		}
	}
	if v.Indicator != nil {
		p.Indicator = &TabsIndicator{Align: v.Indicator.Align}
		if v.Indicator.Size != nil {
			p.Indicator.Size = option.Some(*v.Indicator.Size)
		}
	}
	return p, nil
}
