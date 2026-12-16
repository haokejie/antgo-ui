package codec

import (
	"encoding/json"
	"fmt"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"math"
	"strconv"
)

func IsSparse(c protocol.Codec) bool { return c.Format != nil && *c.Format == "sparse" }

func validateSparse(c protocol.Codec, value any, at string, depth int) error {
	object, ok := value.(map[string]any)
	if !ok || len(object) != 2 || c.Items == nil {
		return fmt.Errorf("antgo: expected sparse array at %s", at)
	}
	number, ok := object["length"].(json.Number)
	if !ok {
		return fmt.Errorf("antgo: sparse length missing at %s", at)
	}
	length, err := number.Float64()
	if err != nil || math.Trunc(length) != length || length < 0 || length > math.MaxUint32 {
		return fmt.Errorf("antgo: invalid sparse length at %s", at)
	}
	entries, ok := object["entries"].(map[string]any)
	if !ok {
		return fmt.Errorf("antgo: sparse entries missing at %s", at)
	}
	for key, item := range entries {
		index, err := strconv.ParseUint(key, 10, 32)
		if err != nil || strconv.FormatUint(index, 10) != key || float64(index) >= length {
			return fmt.Errorf("antgo: invalid sparse index %q at %s", key, at)
		}
		if err := validate(*c.Items, item, fmt.Sprintf("%s[%d]", at, index), depth+1); err != nil {
			return err
		}
	}
	return nil
}
