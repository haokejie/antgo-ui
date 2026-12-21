# 日期值

`date.Value` 保存明确种类的日期，零值为 `Undefined()`。`Null()`、`Invalid()`、仅日期、当地日期时间、固定 offset 时间点和 named-zone 时间点分别编码。模型使用原子 `kind=date`，不允许 NamePath 进入其年月日或 epoch 字段。

```go
day, err := date.Date(2024, 2, 29)
local, err := date.Local(date.Civil{
    Year: 2024, Month: 11, Day: 3, Hour: 1, Minute: 30,
})
loc, err := time.LoadLocation("America/New_York")
t, err := local.ToTime(date.ToTimeOptions{
    Location: loc, Disambiguation: date.Earlier,
})
```

构造器严格校验历日与整毫秒，不会把 2 月 30 日滚到下个月。`Civil()` 返回字段副本；DateOnly 的 clock 字段为零，但不包含午夜瞬时。DateOnly/LocalDateTime 转 `time.Time` 必须提供 Location；默认拒绝 DST 重复或缺失的 wall time。Earlier/Later 选择前/后瞬时，Compatible 在重复时取 Earlier，在缺失时取 Later。

`FromTime(t, FromTimeOptions{Kind: ...})` 必须明确选择种类。DateOnly/LocalDateTime 提取 `t` 的 wall fields；OffsetDateTime 保存精确 instant 和 offset 秒数；ZonedInstant 要求显式 Zone 与 Resolver。输入含整毫秒以下精度时返回错误，调用方需要截断时自行使用 `t.Truncate(time.Millisecond)`。

```go
value, err := date.FromTime(t, date.FromTimeOptions{
    Kind: date.KindZonedInstant,
    Zone: "Asia/Shanghai",
    Resolver: time.LoadLocation,
})
restored, err := value.ToTime(date.ToTimeOptions{Resolver: time.LoadLocation})
```

Resolver 是调用方明确提供的 Go 时区能力。缺少 resolver 返回 `ErrZoneUnavailable`；规则与 wire 保存的 civil/offset 不一致返回 `ErrZoneMismatch`。不会从 `time.Time.Location()` 的字符串猜 IANA 标识，也不把 Go 特殊 `Local` 名称写成 named zone。OffsetDateTime 的 ToTime 返回固定 offset Location；不恢复原 `time.Time` 的显示标签或 monotonic clock。

Calendar、DatePicker 和 TimePicker 接收整分钟偏移的 IANA 地区时间。服务端使用 `time.LoadLocation`，浏览器使用 `Intl.DateTimeFormat`。双方校验 zone 与已存瞬时的偏移是否一致，规则不一致时返回错误。JSON 往返保留 kind、civil、epoch、offset 和 zone。

`ClockPolicy` 是日期组件共用的今天时钟政策，与选中值独立。同一次页面或片段渲染中，未指定 `Now` 的组件共用渲染开始时的参考时刻，各自按 `ClockPolicy` 换算日期。未指定 `Now` 和 `Domain` 时使用 UTC，显式指定 `Now` 且无 `Domain` 时固定该快照。ClockFixedOffset 使用明确的整分钟偏移，ClockSnapshot 要求有效 Now。不从服务器或浏览器当地时区猜测业务日期。Calendar 的同名类型和常量保留为这些公共定义的别名。
