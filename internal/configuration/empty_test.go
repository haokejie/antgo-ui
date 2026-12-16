package configuration

import (
	"context"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/internal/contents"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/semanticstyles"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/theme"
	"testing"
)

func TestEmptyImageValidatedWhenProviderAddedBeforeAnyConsumer(t *testing.T) {
	for _, url := range []string{"javascript:alert(1)", "data:image/svg+xml,<svg/>", "data:text/html,x"} {
		wire, _ := contents.Encode(content.Text(url))
		_, _, err := Initialize(context.Background(), theme.Config{}, protocol.ConfigSpec{Empty: &protocol.EmptyDefaults{Semantic: *semanticstyles.Encode(&semantic.Config{}), Image: wire}})
		if err == nil {
			t.Fatal("unsafe unused Provider image accepted", url)
		}
	}
}
