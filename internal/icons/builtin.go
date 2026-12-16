package icons

import (
	"context"
	"fmt"
	"github.com/a-h/templ"
	"io"
)

// Glyph is the single raw-SVG authority shared by built-in consumers.
func Glyph(name string, attrs templ.Attributes) templ.Component {
	switch name {
	case "question-circle":
		return glyph47(attrs)
	case "picture":
		return glyph45(attrs)
	case "download":
		return glyph46(attrs)
	case "paper-clip":
		return glyph44(attrs)
	case "caret-up":
		return glyph42(attrs)
	case "filter":
		return glyph43(attrs)
	case "swap-right":
		return glyph41(attrs)
	case "clock-circle":
		return glyph40(attrs)
	case "calendar":
		return glyph39(attrs)
	case "delete":
		return glyph38(attrs)
	case "rotate-left":
		return glyph33(attrs)
	case "rotate-right":
		return glyph34(attrs)
	case "zoom-in":
		return glyph35(attrs)
	case "zoom-out":
		return glyph36(attrs)
	case "swap":
		return glyph37(attrs)
	case "edit":
		return glyph30(attrs)
	case "copy":
		return glyph31(attrs)
	case "enter":
		return glyph32(attrs)
	case "caret-down":
		return glyph23(attrs)
	case "minus-square":
		return glyph24(attrs)
	case "plus-square":
		return glyph25(attrs)
	case "file":
		return glyph26(attrs)
	case "holder":
		return glyph27(attrs)
	case "folder-open":
		return glyph28(attrs)
	case "folder":
		return glyph29(attrs)
	case "loading":
		return Loading(attrs)
	case "minus":
		return glyph22(attrs)
	case "double-right":
		return glyph21(attrs)
	case "double-left":
		return glyph20(attrs)
	case "star":
		return glyph17(attrs)
	case "right":
		return glyph16(attrs)
	case "up":
		return glyph19(attrs)
	case "left":
		return glyph18(attrs)
	case "file-text":
		return glyph13(attrs)
	case "vertical-align-top":
		return glyph14(attrs)
	case "reload":
		return glyph15(attrs)
	case "down":
		return glyph12(attrs)
	case "eye":
		return glyph10(attrs)
	case "eye-invisible":
		return glyph11(attrs)
	case "search":
		return glyph9(attrs)
	case "plus":
		return glyph7(attrs)
	case "ellipsis":
		return glyph8(attrs)
	case "check-circle":
		return glyph0(attrs)
	case "info-circle":
		return glyph1(attrs)
	case "exclamation-circle":
		return glyph2(attrs)
	case "close-circle":
		return glyph3(attrs)
	case "warning":
		return glyph4(attrs)
	case "close":
		return glyph5(attrs)
	case "check":
		return glyph6(attrs)
	default:
		return templ.ComponentFunc(func(context.Context, io.Writer) error { return fmt.Errorf("icons: unsupported glyph %q", name) })
	}
}
func Builtin(name string, attrs templ.Attributes) templ.Component {
	if name == "loading" {
		return Icon(name, attrs, Glyph(name, nil))
	}
	return Icon(name, attrs, Glyph(name, templ.Attributes{"data-icon": name}))
}
