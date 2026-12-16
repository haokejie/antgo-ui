package theme

import (
	"encoding/json"
	"fmt"
	"github.com/haokejie/antgo-ui/internal/themeengine"
	"slices"
	"sync"
)

var tokenWarningCatalog = sync.OnceValue(func() map[string][]string {
	raw, err := themeengine.TokenWarningCatalog()
	if err != nil {
		panic(err)
	}
	data, err := json.Marshal(raw)
	if err != nil {
		panic(err)
	}
	var catalog map[string][]string
	if err = json.Unmarshal(data, &catalog); err != nil {
		panic(err)
	}
	return catalog
})

func validateTokenWarnings(warnings map[string][]string) error {
	for component, messages := range warnings {
		catalog, ok := tokenWarningCatalog()[component]
		if !ok || len(messages) == 0 {
			return fmt.Errorf("theme: invalid token warning component %s", component)
		}
		previous := -1
		for _, message := range messages {
			index := slices.Index(catalog, message)
			if index <= previous {
				return fmt.Errorf("theme: invalid token warning for %s", component)
			}
			previous = index
		}
	}
	return nil
}
