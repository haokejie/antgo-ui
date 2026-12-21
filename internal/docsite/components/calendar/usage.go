package calendardemo

const CalendarExample = `selected, err := date.Date(2026, 11, 12)
if err != nil { return err }
now, err := date.Local(date.Civil{Year: 2026, Month: 11, Day: 12, Hour: 12})
if err != nil { return err }
calendar.New(calendar.Props{
    DefaultValue: selected,
    Now: now, // 显式基准；未指定 Clock 时保持该快照
    Fullscreen: option.Some(false),
})
// 未指定 Now/Clock 时，本库采用 UTC calendar 域。`
