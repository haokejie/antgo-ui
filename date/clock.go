package date

// ClockDomain determines how a picker obtains its civil "today" value.
type ClockDomain string

const (
	ClockUTC ClockDomain = "utc"
	// ClockBrowser uses the SSR snapshot until hydration, then the browser's local civil time.
	ClockBrowser ClockDomain = "browser"
	// ClockZone uses the same IANA time zone on the server and in the browser.
	ClockZone        ClockDomain = "zone"
	ClockFixedOffset ClockDomain = "fixed-offset"
	ClockSnapshot    ClockDomain = "snapshot"
)

// ClockPolicy is independent of the selected value. An empty Domain means UTC
// when Now is unspecified, or a fixed snapshot when Now is explicitly provided.
// Fixed offsets use whole minutes. The server's local zone is never used.
type ClockPolicy struct {
	Domain        ClockDomain
	OffsetSeconds int
	// Zone is required only for ClockZone, for example "Asia/Shanghai".
	Zone string
}
