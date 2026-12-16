package descriptions

import (
	"fmt"
	"github.com/haokejie/antgo-ui/components/grid"
	"github.com/haokejie/antgo-ui/internal/gridcontext"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"math"
	"reflect"
	"slices"
	"strings"
)

type Breakpoint = grid.Breakpoint
type Responsive[T any] map[Breakpoint]T

const (
	XS     = grid.XS
	SM     = grid.SM
	MD     = grid.MD
	LG     = grid.LG
	XL     = grid.XL
	XXL    = grid.XXL
	XXXL   = grid.XXXL
	Filled = "filled"
)

var profileKeys = gridcontext.Keys()
var defaultColumns = map[Breakpoint]float64{XS: 1, SM: 2, MD: 3, LG: 3, XL: 3, XXL: 3, XXXL: 4}

type numericSetting struct {
	number     *float64
	responsive map[Breakpoint]float64
	filled     bool
}

func finiteNumber(v reflect.Value) (float64, bool) {
	for v.IsValid() && v.Kind() == reflect.Interface {
		v = v.Elem()
	}
	if !v.IsValid() {
		return 0, false
	}
	var n float64
	switch v.Kind() {
	case reflect.Int, reflect.Int8, reflect.Int16, reflect.Int32, reflect.Int64:
		n = float64(v.Int())
	case reflect.Uint, reflect.Uint8, reflect.Uint16, reflect.Uint32, reflect.Uint64:
		n = float64(v.Uint())
	case reflect.Float32, reflect.Float64:
		n = v.Float()
	default:
		return 0, false
	}
	return n, !math.IsNaN(n) && !math.IsInf(n, 0)
}

func numericInput(raw any, allowFilled bool) (numericSetting, error) {
	if raw == nil {
		return numericSetting{}, nil
	}
	v := reflect.ValueOf(raw)
	if allowFilled && v.Kind() == reflect.String && v.String() == Filled {
		return numericSetting{filled: true}, nil
	}
	if n, ok := finiteNumber(v); ok {
		return numericSetting{number: &n}, nil
	}
	if v.Kind() != reflect.Map || v.Type().Key().Kind() != reflect.String {
		return numericSetting{}, fmt.Errorf("descriptions: expected a finite number or responsive map")
	}
	result := numericSetting{responsive: map[Breakpoint]float64{}}
	for it := v.MapRange(); it.Next(); {
		key := Breakpoint(it.Key().String())
		if _, ok := defaultColumns[key]; !ok {
			return numericSetting{}, fmt.Errorf("descriptions: invalid breakpoint %q", key)
		}
		n, ok := finiteNumber(it.Value())
		if !ok {
			return numericSetting{}, fmt.Errorf("descriptions: breakpoint %q requires a finite number", key)
		}
		result.responsive[key] = n
	}
	return result, nil
}

func matchSetting(setting numericSetting, profile string) (float64, bool) {
	if setting.number != nil {
		return *setting.number, true
	}
	if profile == "ssr" || profile == "none" {
		return 0, false
	}
	// xs is a max-width query, unlike the cumulative sm..xxxl min queries.
	// A legal equality at its boundary can activate it beside a min query.
	points := gridcontext.Points()
	limit := slices.Index(points, strings.TrimSuffix(profile, "-xs"))
	includeXS := profile == "xs" || strings.HasSuffix(profile, "-xs")
	for current := limit; current >= 0; current-- {
		if current == 0 && !includeXS {
			continue
		}
		if n, ok := setting.responsive[Breakpoint(points[current])]; ok {
			return n, true
		}
	}
	return 0, false
}

type layoutCell struct {
	index int
	span  *float64
}

func effectiveSpan(span *float64) float64 {
	if span == nil || *span == 0 {
		return 1
	}
	return *span
}

func calculateRows(column float64, spans []numericSetting) ([]protocol.DescriptionsRow, bool) {
	rows := [][]layoutCell{}
	current := []layoutCell{}
	count := float64(0)
	exceed := false
	for index, item := range spans {
		cell := layoutCell{index: index, span: item.number}
		if item.filled {
			current = append(current, cell)
			rows = append(rows, current)
			current = []layoutCell{}
			count = 0
			continue
		}
		rest := column - count
		count += effectiveSpan(cell.span)
		if count >= column {
			if count > column {
				exceed = true
				cell.span = &rest
			}
			current = append(current, cell)
			rows = append(rows, current)
			current = []layoutCell{}
			count = 0
		} else {
			current = append(current, cell)
		}
	}
	if len(current) != 0 {
		rows = append(rows, current)
	}
	result := make([]protocol.DescriptionsRow, 0, len(rows))
	for _, row := range rows {
		sum := float64(0)
		for _, cell := range row {
			sum += effectiveSpan(cell.span)
		}
		if sum < column {
			last := &row[len(row)-1]
			span := column - (sum - effectiveSpan(last.span))
			last.span = &span
		}
		items := make([]protocol.DescriptionsCell, 0, len(row))
		for _, cell := range row {
			span := float64(1)
			if cell.span != nil {
				span = *cell.span
			}
			items = append(items, protocol.DescriptionsCell{Index: float64(cell.index), Span: span})
		}
		result = append(result, protocol.DescriptionsRow{Items: items})
	}
	return result, exceed
}

func layoutProfiles(p Props) ([]protocol.DescriptionsProfile, [][]Item, error) {
	column, err := numericInput(p.Column, false)
	if err != nil {
		return nil, nil, fmt.Errorf("descriptions: Column: %w", err)
	}
	spans := make([]numericSetting, len(p.Items))
	for i, item := range p.Items {
		spans[i], err = numericInput(item.Span, true)
		if err != nil {
			return nil, nil, fmt.Errorf("descriptions: item %d Span: %w", i, err)
		}
	}
	profiles := make([]protocol.DescriptionsProfile, 0, len(profileKeys))
	semanticItems := make([][]Item, 0, len(profileKeys))
	for _, key := range profileKeys {
		n, ok := matchSetting(column, key)
		if !ok {
			n, ok = matchSetting(numericSetting{responsive: defaultColumns}, key)
		}
		if !ok {
			n = 3
		}
		resolved := make([]numericSetting, len(spans))
		items := cloneItems(p.Items)
		for i, span := range spans {
			if span.filled {
				resolved[i].filled = true
				items[i].Span = Filled
			} else if value, ok := matchSetting(span, key); ok {
				resolved[i].number = &value
				items[i].Span = value
			} else {
				items[i].Span = nil
			}
		}
		rows, exceed := calculateRows(n, resolved)
		profiles = append(profiles, protocol.DescriptionsProfile{Key: key, Column: n, Rows: rows, Exceed: exceed})
		semanticItems = append(semanticItems, items)
	}
	return profiles, semanticItems, nil
}
