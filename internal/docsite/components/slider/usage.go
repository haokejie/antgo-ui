package sliderdemo

const SliderExample = `volume := state.New("volume", 30.0)
slider.New(slider.Props[float64]{
    ID: "volume-slider", Bind: state.Bind(volume),
    Min: option.Some(0.0), Max: option.Some(100.0),
    Step: option.Some(5.0),
})`
