package config

import "github.com/haokejie/antgo-ui/internal/configuration"

// EmptyConfig supplies image, ordinary class/style and semantic defaults.
// A non-nil empty object replaces the inherited object. Provider Go content must
// be registered in App.Options.Contents; local Empty content can use content.View.
type EmptyConfig = configuration.EmptyConfig
