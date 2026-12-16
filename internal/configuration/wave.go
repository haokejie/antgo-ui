package configuration

import (
	"encoding/json"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/wave"
)

func EncodeWave(value *wave.Config) (*protocol.WaveConfig, error) {
	if value == nil {
		return nil, nil
	}
	raw, err := json.Marshal(value)
	if err != nil {
		return nil, err
	}
	result, err := protocol.Decode[protocol.WaveConfig]("WaveConfig", raw)
	return &result, err
}
func DecodeWave(value *protocol.WaveConfig) (*wave.Config, error) {
	if value == nil {
		return nil, nil
	}
	raw, err := json.Marshal(value)
	if err != nil {
		return nil, err
	}
	var result wave.Config
	err = json.Unmarshal(raw, &result)
	return &result, err
}
