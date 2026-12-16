package statistic

import (
	"fmt"
	"github.com/haokejie/antgo-ui/option"
	"math"
	"regexp"
	"strings"
)

var numberPattern = regexp.MustCompile(`^(-?)(\d*)(\.(\d+))?$`)

type numberParts struct {
	Raw, Integer, Decimal string
	Numeric               bool
}

// Replacement strings follow String.replace, including its dollar escapes.
// The grouping expression has a zero-width match and no capture groups.
func groupReplacement(replacement, original string, offset int) string {
	var result strings.Builder
	for i := 0; i < len(replacement); i++ {
		if replacement[i] != '$' || i+1 == len(replacement) {
			result.WriteByte(replacement[i])
			continue
		}
		switch replacement[i+1] {
		case '$':
			result.WriteByte('$')
		case '&':
		case '`':
			result.WriteString(original[:offset])
		case '\'':
			result.WriteString(original[offset:])
		default:
			result.WriteByte('$')
			continue
		}
		i++
	}
	return result.String()
}

func formatNumber(raw, decimalSeparator, groupSeparator string, precision option.Value[float64]) (numberParts, error) {
	cells := numberPattern.FindStringSubmatch(raw)
	if cells == nil || raw == "-" {
		return numberParts{Raw: raw}, nil
	}
	integer, decimal := cells[2], cells[4]
	if integer == "" {
		integer = "0"
	}
	var grouped strings.Builder
	for index := range len(integer) {
		if index > 0 && (len(integer)-index)%3 == 0 {
			grouped.WriteString(groupReplacement(groupSeparator, integer, index))
		}
		grouped.WriteByte(integer[index])
	}
	if n, set := precision.Get(); set {
		if math.IsNaN(n) || math.IsInf(n, 0) {
			return numberParts{}, fmt.Errorf("statistic: precision must be finite")
		}
		count := math.Max(math.Trunc(n), 0)
		if count > 1<<20 {
			return numberParts{}, fmt.Errorf("statistic: precision exceeds the formatting budget")
		}
		length := int(count)
		if len(decimal) < length {
			decimal += strings.Repeat("0", length-len(decimal))
		} else {
			decimal = decimal[:length]
		}
	}
	if decimal != "" {
		decimal = decimalSeparator + decimal
	}
	return numberParts{Integer: cells[1] + grouped.String(), Decimal: decimal, Numeric: true}, nil
}
