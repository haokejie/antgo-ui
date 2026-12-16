package configuration

import "github.com/haokejie/antgo-ui/semantic"

// MessageConfig supplies the six semantic defaults of a Message Holder.
// A non-nil empty value replaces the inherited object.
type MessageConfig = semantic.Config

func MessageSemanticParts() []string {
	return []string{"list", "listContent", "root", "wrapper", "icon", "title"}
}
