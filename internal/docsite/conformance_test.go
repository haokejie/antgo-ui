package docsite

import "testing"

func TestQuickAndCompleteCoverageAreIndependent(t *testing.T) {
	cases := []component{
		{Upstream: "A", Status: "partial", BrowserTests: []string{"tests/browser/a.spec.ts"}, Quick: &quickCheck{File: "a.spec.ts", Title: "primary action"}},
		{Upstream: "B", Status: "verified", BrowserTests: []string{"b.spec.ts"}, Quick: &quickCheck{File: "b.spec.ts", Title: "native layout"}},
		{Upstream: "C", Status: "partial"},
	}
	got, err := summarizeCoverage(cases)
	if err != nil || got.Quick != 2 || got.Verified != 1 || got.Partial != 2 || got.Total != 3 {
		t.Fatalf("unexpected summary %#v, error %v", got, err)
	}
	for _, check := range []quickCheck{{"a.spec.ts", " "}, {"b.spec.ts", "unrelated check"}, {"foundation.spec.ts", "generic"}} {
		cases[0].BrowserTests = append(cases[0].BrowserTests, "foundation.spec.ts")
		cases[0].Quick = &check
		if _, err := summarizeCoverage(cases); err == nil {
			t.Fatalf("invalid evidence accepted %#v", check)
		}
	}
}

func TestCoverageProgressText(t *testing.T) {
	summary := coverageSummary{Total: 3, Partial: 2, Verified: 1, Quick: 2}
	for _, tc := range []struct {
		count int
		want  string
	}{
		{summary.started(), "3 项，占全部 3 项的 100.0%"},
		{summary.Quick, "2 项，占全部 3 项的 66.7%"},
		{summary.Verified, "1 项，占全部 3 项的 33.3%"},
	} {
		if got := summary.progressText(tc.count); got != tc.want {
			t.Errorf("progressText(%d) = %q, want %q", tc.count, got, tc.want)
		}
	}
}
