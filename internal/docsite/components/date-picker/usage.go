package datepickerdemo

const DatePickerExample = `now, err := date.Date(2026, 11, 12)
if err != nil { return err }
selected := state.New("appointment", date.Null())
datepicker.New(datepicker.Props{
    Ref: datepicker.NewRef("appointment-date"),
    Bind: state.Bind(selected),
    Now: now, // 显式“今天”与面板基准，不会自动选中
    ValueKind: date.KindDateOnly,
    Placeholder: "选择日期，或输入 YYYY-MM-DD",
})
// 未指定 Now/Clock 时使用 UTC calendar 域；不是浏览器当地时区默认值。

dates := state.New("visit-dates", []date.Value{})
datepicker.Multiple(datepicker.MultipleProps{
    Ref: datepicker.NewMultipleRef("visit-dates-picker"),
    Bind: state.Bind(dates), Now: now, ValueKind: date.KindDateOnly,
    MaxTagCount: "responsive", // 只折叠显示，不裁剪选值
})
// 多选不支持 showTime；Order 默认 true，NeedConfirm 默认 false。

period := state.New("visit-period", (*datepicker.RangeValue)(nil))
datepicker.Range(datepicker.RangeProps{
    Ref: datepicker.NewRangeRef("visit-period-picker"),
    Bind: state.Bind(period), Now: now, ValueKind: date.KindDateOnly,
    AllowEmpty: [2]bool{false, true}, // 可保留空的结束端
})
// RangeValue 是固定两端的日期对，nil 表示整个范围为空。

clockNow, err := date.Local(date.Civil{Year: 2026, Month: 11, Day: 12, Hour: 12})
if err != nil { return err }
datepicker.Range(datepicker.RangeProps{
    Ref: datepicker.NewRangeRef("visit-datetime"), Now: clockNow,
    ValueKind: date.KindLocalDateTime, Format: "YYYY-MM-DD HH:mm",
    ShowTime: datepicker.RangeTimeOptions{Format: "HH:mm"},
})
timepicker.Range(timepicker.RangeProps{
    Ref: timepicker.NewRangeRef("meeting-period"), Now: clockNow, Format: "HH:mm",
})
// 两种时间范围默认需要确认；日期锚点保留在 local-datetime 端点内。`

const DatePickerModesExample = `selected := state.New("report-quarter", date.Null())
datepicker.New(datepicker.Props{
    Ref: datepicker.NewRef("report-quarter-picker"),
    Picker: datepicker.Quarter,
    Bind: state.Bind(selected),
    ValueKind: date.KindDateOnly,
})
// Picker 可选 Date、Month、Quarter、Year、Week；省略时为 Date。
// Mode 只控制临时展示面板；Picker 决定何时完成选择。
// 默认格式来自原组件：YYYY-MM、YYYY-[Q]Q、YYYY、gggg-wo。
// Week 的周编号与跨年归属跟随当前 locale。
// 模型仍为完整 date.Value；显示格式不会把日期值变成普通字符串。`

const DatePickerPeriodExample = `period := state.New("report-range", (*datepicker.RangeValue)(nil))
datepicker.Range(datepicker.RangeProps{
    Ref: datepicker.NewRangeRef("report-months"),
    Picker: datepicker.Month,
    Bind: state.Bind(period),
})
quarters := state.New("report-quarters", []date.Value{})
datepicker.Multiple(datepicker.MultipleProps{
    Ref: datepicker.NewMultipleRef("report-quarter-list"),
    Picker: datepicker.Quarter,
    Bind: state.Bind(quarters),
})
// 两种入口的 Picker 均支持 Date、Month、Quarter、Year、Week。
// Range 仍是一对日期，Multiple 仍是日期数组；格式不会截断模型中的日期。
// 默认多选在点击外部时提交；NeedConfirm: option.Some(true) 改为确定后提交。
// Form 字段对应 *datepicker.RangeValue 和 []date.Value。`

const DatePickerMaskExample = `datepicker.New(datepicker.Props{
    Format: datepicker.MaskFormat("YYYY-MM-DD"),
})
datepicker.Range(datepicker.RangeProps{
    Format: datepicker.MaskFormat("YYYY/MM/DD"),
})
// 使用方向键切换或调整日期分段，也可粘贴符合格式的完整日期。`
