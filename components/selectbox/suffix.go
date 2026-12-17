package selectbox

import (
	"context"
	"encoding/json"
	"fmt"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/internal/configuration"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/selecteval"
	"strconv"
)

// SuffixCase describes a synchronous branch over searchValue, open, focused,
// showSearch and loading. Only the selected content is mounted.
type SuffixCase = config.SelectSuffixCase

func prepareSuffix(ctx context.Context, wire *protocol.SelectBoxConfig, nodes map[string]content.Node, local []SuffixCase, defaults *config.SelectConfig, search string) (string, []string, error) {
	if nodes["suffix"].IsSet() {
		return "suffix", nil, nil
	}
	rules := local
	provider := len(local) == 0
	if provider && defaults != nil {
		rules = defaults.SuffixRender
	}
	if len(rules) == 0 {
		if wire.Loading {
			return "loading", nil, nil
		}
		return "down", nil, nil
	}
	conditions, err := configuration.SelectSuffixConditions(rules)
	if err != nil {
		return "", nil, err
	}
	if provider {
		wire.ProviderSuffixConditions = conditions
		nodes["down"] = content.Null()
	} else {
		wire.SuffixConditions = conditions
		nodes["suffix"] = content.Null()
	}
	keys := make([]string, len(rules))
	for i, rule := range rules {
		key := "suffix-case-" + strconv.Itoa(i)
		keys[i] = key
		nodes[key] = rule.Content
		if !rule.Content.IsSet() {
			nodes[key] = content.Null()
		}
	}
	raw, err := json.Marshal(map[string]any{"conditions": conditions, "provider": provider, "loading": wire.Loading, "showSearch": wire.SearchEnabled, "searchValue": search})
	if err != nil {
		return "", nil, err
	}
	raw, err = selecteval.Suffix(ctx, raw)
	if err != nil {
		return "", nil, err
	}
	var key string
	if err = json.Unmarshal(raw, &key); err != nil {
		return "", nil, err
	}
	if _, ok := nodes[key]; !ok {
		return "", nil, fmt.Errorf("selectbox: invalid suffix slot %q", key)
	}
	return key, keys, nil
}
