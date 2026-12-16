package config

import "github.com/haokejie/antgo-ui/internal/configuration"

// TagConfig supplies whole-object Tag defaults. Checkable only reads Class/Style.
type TagConfig = configuration.TagConfig

// TagVariant is shared with component Props without a configuration/component cycle.
type TagVariant = configuration.TagVariant
