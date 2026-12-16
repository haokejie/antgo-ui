package gridcontext

import (
	"fmt"
	"strings"
)

func ValidateBreakpoints(token map[string]any) error {
	points := Points()
	for i, point := range points {
		prefix := "screen" + strings.ToUpper(point)
		min, err := numberToken(token, prefix+"Min")
		if err != nil {
			return err
		}
		screen, err := numberToken(token, prefix)
		if err != nil {
			return err
		}
		if min > screen {
			return fmt.Errorf("grid: %sMin must not exceed %s", prefix, prefix)
		}
		if i < len(points)-1 {
			max, err := numberToken(token, prefix+"Max")
			if err != nil {
				return err
			}
			next, err := numberToken(token, "screen"+strings.ToUpper(points[i+1])+"Min")
			if err != nil {
				return err
			}
			if screen > max || max > next {
				return fmt.Errorf("grid: unordered breakpoint %s", point)
			}
		}
	}
	return nil
}

func numberToken(token map[string]any, name string) (float64, error) {
	gap, err := Gap(token[name])
	if err != nil || gap.Number == nil {
		return 0, fmt.Errorf("grid: invalid numeric token %s", name)
	}
	return *gap.Number, nil
}
