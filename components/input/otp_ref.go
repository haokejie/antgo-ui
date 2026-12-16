package input

import (
	"context"
	"encoding/json"
	"fmt"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/internal/protocol"
)

// OTPRef addresses the group. Focus targets the first cell; Blur visits all cells.
// It deliberately does not expose an individual Input's selection methods.
type OTPRef struct{ id string }

func NewOTPRef(id string) OTPRef     { return OTPRef{id: id} }
func (r OTPRef) ID() string          { return r.id }
func (r OTPRef) Focus() event.Action { return otpRefAction{r, "focus"} }
func (r OTPRef) Blur() event.Action  { return otpRefAction{r, "blur"} }

type otpRefAction struct {
	ref    OTPRef
	action string
}

func (a otpRefAction) JSON(ctx context.Context) (json.RawMessage, error) {
	if a.ref.id == "" {
		return nil, fmt.Errorf("input.OTP: zero Ref")
	}
	data := protocol.InputOTPControl{Action: a.action}
	return event.NewCommand("input.otp-control", a.ref.id, data).JSON(ctx)
}
