package docsite

import (
	"fmt"
	"path"
	"strings"
)

type coverageStatus struct {
	Status string
	Label  string
	Count  int
}

type coverageSummary struct {
	Total    int
	Planned  int
	Partial  int
	Verified int
	Quick    int
}

func summarizeCoverage(components []component) (coverageSummary, error) {
	summary := coverageSummary{Total: len(components)}
	for _, component := range components {
		if check := component.Quick; check != nil {
			found := false
			for _, spec := range component.BrowserTests {
				if path.Base(spec) == check.File && check.File != "foundation.spec.ts" {
					found = true
					break
				}
			}
			if !found || strings.TrimSpace(check.Title) == "" {
				return coverageSummary{}, fmt.Errorf("docsite: invalid quick check for %s", component.Upstream)
			}
			summary.Quick++
		}
		switch component.Status {
		case "planned":
			summary.Planned++
		case "partial":
			summary.Partial++
		case "verified":
			summary.Verified++
		default:
			return coverageSummary{}, fmt.Errorf("docsite: unknown coverage status %q for %s", component.Status, component.Upstream)
		}
	}
	return summary, nil
}

func (s coverageSummary) statuses() []coverageStatus {
	return []coverageStatus{
		{Status: "planned", Label: "待实现", Count: s.Planned},
		{Status: "partial", Label: "部分实现", Count: s.Partial},
		{Status: "verified", Label: "完整验证", Count: s.Verified},
	}
}

func (s coverageSummary) started() int { return s.Partial + s.Verified }

func (s coverageSummary) percent(count int) float64 {
	if s.Total == 0 {
		return 0
	}
	return float64(count) / float64(s.Total) * 100
}

func (s coverageSummary) progressText(count int) string {
	return fmt.Sprintf("%d 项，占全部 %d 项的 %.1f%%", count, s.Total, s.percent(count))
}
