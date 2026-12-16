package result

import (
	"context"
	"embed"
	"fmt"
	"github.com/a-h/templ"
	"io"
	"strings"
)

// These immutable trusted SVG bytes are copied from the pinned Ant Design source.
//
//go:embed images/*.svg
var imageFiles embed.FS
var images = func() map[Status]string {
	m := map[Status]string{}
	for _, s := range []Status{Forbidden, NotFound, ServerError} {
		b, err := imageFiles.ReadFile("images/" + string(s) + ".svg")
		if err != nil {
			panic(err)
		}
		m[s] = strings.TrimSuffix(string(b), "\n")
	}
	return m
}()

func presentedImage(status Status) templ.Component {
	if svg, ok := images[status]; ok {
		return templ.Raw(svg)
	}
	return templ.ComponentFunc(func(context.Context, io.Writer) error { return fmt.Errorf("result: invalid presented image") })
}
func PresentedImage403() templ.Component { return presentedImage(Forbidden) }
func PresentedImage404() templ.Component { return presentedImage(NotFound) }
func PresentedImage500() templ.Component { return presentedImage(ServerError) }
