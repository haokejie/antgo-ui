package configuration

import (
	"fmt"
	"github.com/haokejie/antgo-ui/container"
	"github.com/haokejie/antgo-ui/internal/protocol"
)

func EncodeContainer(ref container.Ref) (*protocol.ContainerTarget, error) {
	if ref.Kind() == "frame-document" {
		return nil, fmt.Errorf("container: frame documents require a BackTop scroll target")
	}
	return EncodeScrollTarget(ref)
}

func EncodeScrollTarget(ref container.Ref) (*protocol.ContainerTarget, error) {
	if !ref.IsSet() {
		return nil, nil
	}
	if err := ref.Validate(); err != nil {
		return nil, err
	}
	out := &protocol.ContainerTarget{Kind: ref.Kind()}
	if ref.Kind() == "element" || ref.Kind() == "frame-document" {
		id := ref.ID()
		out.Id = &id
	}
	return out, nil
}
func DecodeContainer(spec *protocol.ContainerTarget) (container.Ref, error) {
	if spec == nil {
		return container.Ref{}, nil
	}
	if spec.Kind == "element" {
		if spec.Id == nil {
			return container.Ref{}, fmt.Errorf("container: missing element ID")
		}
		ref := container.Element(*spec.Id)
		return ref, ref.Validate()
	}
	if spec.Id != nil {
		return container.Ref{}, fmt.Errorf("container: ID is only valid for an element")
	}
	switch spec.Kind {
	case "window":
		return container.Window(), nil
	case "null":
		return container.None(), nil
	default:
		return container.Ref{}, fmt.Errorf("container: invalid target kind")
	}
}
