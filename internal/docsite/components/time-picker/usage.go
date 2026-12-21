package timepickerdemo

const TimePickerExample = `now, err := date.Local(date.Civil{
    Year: 2026, Month: 11, Day: 12,
    Hour: 12, Minute: 34, Second: 56,
})
if err != nil { return err }
selected := state.New("meeting-time", date.Null())
timepicker.New(timepicker.Props{
    Ref: timepicker.NewRef("meeting-time"),
    Bind: state.Bind(selected),
    Now: now, // 显式时间快照，不自动选值
    Format: "HH:mm:ss",
    MinuteStep: option.Some(5),
})
// 时间值保留日期锚点；默认需要确认，可用 NeedConfirm: option.Some(false) 关闭。
period := state.New[*timepicker.RangeValue]("meeting-period", nil)
timepicker.Range(timepicker.RangeProps{
    Ref: timepicker.NewRangeRef("meeting-period"),
    Bind: state.Bind(period),
    Format: "HH:mm",
    ShowSecond: option.Some(false),
})`
