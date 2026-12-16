package semanticstyles

import (
	"encoding/json"
	"fmt"
	"math"
	"reflect"
	"strconv"

	"github.com/haokejie/antgo-ui/internal/themeengine"
)

// Scalar preserves absence, strings (including empty) and finite safe numbers.
// Only numeric inputs acquire a unit; a numeric-looking CSS string stays a string.
func Scalar(value any, unit string) (string, bool, error) {
	if value == nil {
		return "", false, nil
	}
	kind := reflect.TypeOf(value).Kind()
	if kind == reflect.String {
		return reflect.ValueOf(value).String(), true, nil
	}
	switch kind {
	case reflect.Int, reflect.Int8, reflect.Int16, reflect.Int32, reflect.Int64, reflect.Uint, reflect.Uint8, reflect.Uint16, reflect.Uint32, reflect.Uint64, reflect.Float32, reflect.Float64:
	default:
		return "", false, fmt.Errorf("style: expected a CSS string or number, got %T", value)
	}
	encoded, err := json.Marshal(value)
	if err != nil {
		return "", false, err
	}
	number, err := strconv.ParseFloat(string(encoded), 64)
	if err != nil || math.IsNaN(number) || math.IsInf(number, 0) || math.Abs(number) > 9007199254740991 {
		return "", false, fmt.Errorf("style: expected a finite safe CSS number")
	}
	return themeengine.NumberString(number) + unit, true, nil
}
