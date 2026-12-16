// Package semantic describes CSS classes and declarations for named component parts.
package semantic

// Style uses CSS property names (kebab-case or custom properties) and explicit CSS
// values, including units. An empty value removes an inherited declaration.
type Style map[string]string
type ClassNames map[string]string
type Styles map[string]Style
type Slots struct {
	ClassNames ClassNames
	Styles     Styles
}

// Info contains the component's public Props. Interactive controls resolve inherited
// size/disabled first; Empty retains raw caller props to match its upstream API.
// Resolve functions must be pure: interactive components evaluate their finite
// state combinations during SSR and select the corresponding result in the browser.
type Info struct{ Props any }
type Resolver func(Info) Slots

// Config supplies component defaults through ConfigProvider. Resolve is an App-local
// registered pure function; its reference survives Region context restoration.
type Config struct {
	Resolve    Ref
	Class      string
	Style      Style
	ClassNames ClassNames
	Styles     Styles
}
