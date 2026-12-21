// Package assetmanifest defines the shared format for the compiler and runtime.
package assetmanifest

type Resource struct {
	JS      []string `json:"js"`
	CSS     []string `json:"css"`
	Imports []string `json:"imports"`
}
type Manifest struct {
	Build          string              `json:"build"`
	Protocol       int                 `json:"protocol"`
	Runtime        string              `json:"runtime"`
	CSPDiagnostics string              `json:"cspDiagnostics"`
	Resources      map[string]Resource `json:"resources"`
	Files          map[string]string   `json:"files"`
}
