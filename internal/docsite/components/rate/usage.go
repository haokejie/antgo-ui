package ratedemo

const RateExample = `rate.New(rate.Props{
    DefaultValue: option.Some(2.5),
    AllowHalf: true,
    Tooltips: []any{"很差", "较差", "一般", "满意", "非常满意"},
    OnChange: changed.Binding(),
})`
