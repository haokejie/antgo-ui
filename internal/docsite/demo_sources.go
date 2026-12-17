package docsite

import (
	"fmt"
	"strings"

	"github.com/haokejie/antgo-ui/internal/docsite/demos"
)

// Show the same Go files that render the preview, including shared helpers.
func attachButtonSources(scenes []demos.Scenario) error {
	for i, scene := range scenes {
		name := strings.ReplaceAll(strings.TrimPrefix(scene.ID, "button-demo-"), "-", "_")
		files := []string{name + ".go"}
		switch name {
		case "icon_placement":
			files = append(files, "icon.go", "preview.go")
		case "size":
			files = append(files, "preview.go")
		case "linear_gradient", "loading", "style_class", "wave":
			files = append(files, name+".css")
		}
		for _, file := range files {
			dir := "demos/buttondemo/"
			if strings.HasSuffix(file, ".css") {
				dir = "static/docs/button/"
			}
			data, err := content.ReadFile(dir + file)
			if err != nil {
				return fmt.Errorf("read %s example: %w", scene.ID, err)
			}
			code := strings.ReplaceAll(string(data), `"antgo-ui`, `"github.com/haokejie/antgo-ui`)
			scenes[i].Source = append(scenes[i].Source, demos.SourceFile{Name: file, Code: code})
		}
	}
	return nil
}
