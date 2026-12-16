// Package inputstyles owns the independent prefix hooks of Input, TextArea and OTP.
// Range and Compact belong to Input; TextArea activates its own count hook.
package inputstyles

import (
	"crypto/sha256"
	_ "embed"
	"encoding/json"
	"fmt"
	"github.com/haokejie/antgo-ui/internal/semanticstyles"
	"strings"
)

//go:embed rules.json
var source []byte
var rules = func() struct{ Component, Textarea, OTP string } {
	var value struct{ Component, Textarea, OTP string }
	if err := json.Unmarshal(source, &value); err != nil {
		panic(err)
	}
	return value
}()

func ID(prefix string) string {
	return fmt.Sprintf("antgo-input-component-style-%x", sha256.Sum256([]byte(prefix)))
}
func CSS(prefix string) string {
	return strings.ReplaceAll(rules.Component, "__PREFIX__", semanticstyles.Quote(prefix))
}

func TextAreaID(prefix string) string {
	return fmt.Sprintf("antgo-input-textarea-style-%x", sha256.Sum256([]byte(prefix)))
}
func TextAreaCSS(prefix string) string {
	return strings.ReplaceAll(rules.Textarea, "__PREFIX__", semanticstyles.Quote(prefix))
}

func OTPID(prefix string) string {
	return fmt.Sprintf("antgo-input-otp-style-%x", sha256.Sum256([]byte(prefix)))
}
func OTPCSS(prefix string) string {
	return strings.ReplaceAll(rules.OTP, "__PREFIX__", semanticstyles.Quote(prefix))
}
