package inputnumberdemo

const InputNumberExample = `initial := 3.0
number := state.New("quantity", &initial)
inputnumber.New(inputnumber.Props[*float64]{
    ID: "quantity-input", Bind: state.Bind(number),
    Min: 0, Max: 10, Step: 0.1,
})`
