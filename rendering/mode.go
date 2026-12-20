// Package rendering defines where a component builds its initial presentation.
// The browser owns interaction after mount in all three modes.
package rendering

import "fmt"

// Mode is inherited when omitted. Auto explicitly resets an inherited choice.
type Mode string

const (
	Auto    Mode = "auto"
	Browser Mode = "browser"
	Server  Mode = "server"
)

// Validate accepts the zero value for inheritance.
func (m Mode) Validate() error {
	switch m {
	case "", Auto, Browser, Server:
		return nil
	}
	return fmt.Errorf("antgo: invalid RenderMode %q", m)
}
