package dateengine

import (
	"fmt"
	"time"

	"github.com/dop251/goja"
)

// InstallZoneResolver gives the private SSR program the same instant-to-offset
// operation used by Intl in the browser. Only this VM owns the location cache.
func InstallZoneResolver(vm *goja.Runtime) error {
	locations := make(map[string]*time.Location)
	return vm.Set("__antgoZoneOffset", func(zone string, epochMS int64) (int, error) {
		if zone == "" || zone == "Local" {
			return 0, fmt.Errorf("date engine: explicit IANA zone required")
		}
		loc, ok := locations[zone]
		if !ok {
			var err error
			loc, err = time.LoadLocation(zone)
			if err != nil {
				return 0, fmt.Errorf("date engine: resolve IANA zone %q: %w", zone, err)
			}
			locations[zone] = loc
		}
		_, seconds := time.UnixMilli(epochMS).In(loc).Zone()
		return seconds, nil
	})
}
