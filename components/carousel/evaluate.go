package carousel

import "github.com/haokejie/antgo-ui/internal/ssreval"

var run = ssreval.New("carousel", "AntgoCarousel", program, nil).Call
