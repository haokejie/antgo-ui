# DatePicker

`datepicker.New(Props)` 提供单日期输入、严格格式解析、真实浮层面板、确认、清除、Form 和本地模型绑定。输入的草稿、面板暂存值、待提交值与已提交值分别由固定 picker 1.17.0 的同源规则管理；有效输入不会直接把草稿字符串或 `invalid` 写进模型。

```go
selected := state.New("selected-date", date.Null())
picker := datepicker.New(datepicker.Props{
    ID: "selected-date",
    Bind: state.Bind(selected),
    Format: []string{"YYYY-MM-DD", "YYYY/MM/DD"},
})
```

`Picker` 支持 `Date`、`Month`、`Quarter`、`Year`、`Week`，省略时为 `Date`。Picker 决定选择粒度，Mode 只控制临时面板：季度选择器可从年份面板进入季度面板，选年不提前提交。月份、季度、年份、整周仍使用同一原子 `date.Value`、模型及 Form 入口，不另存周期字符串。

```go
datepicker.New(datepicker.Props{
    ID: "report-quarter",
    Picker: datepicker.Quarter,
    Bind: state.Bind(selected),
})
```

四种模式的默认格式沿原组件分别为 `YYYY-MM`、`YYYY-[Q]Q`、`YYYY`、`gggg-wo`，可用既有 Format 覆盖。周起始日、周号与跨年周所属年份跟随当前 locale；模型保留源日期值，不按显示粒度额外截断。CellInfo.Type、DisabledDate 的 info.type 与面板计划保留实际 quarter/week，整周选中与悬浮采用原行规则。

`RangeProps.Picker` 和 `MultipleProps.Picker` 同样支持上述四种模式，省略时仍选择日期。范围保留原双面板、逐端模式与单个 `*RangeValue`；多选保留 `[]date.Value`、标签与既有确认方式。`ShowTime` 只适用于日期范围，`Multiple` 不支持时间选择。

```go
datepicker.Range(datepicker.RangeProps{
    Ref: datepicker.NewRangeRef("report-months"),
    Picker: datepicker.Month,
    Bind: state.Bind(period), // *datepicker.RangeValue
})
datepicker.Multiple(datepicker.MultipleProps{
    Ref: datepicker.NewMultipleRef("report-quarters"),
    Picker: datepicker.Quarter,
    Bind: state.Bind(quarters), // []date.Value
})
```

多选的清空图标沿原组件在 hover 或控件内部聚焦时显示；触摸场景可逐项关闭标签，或用外部模型/表单重置清空。

周期多选按原粒度比较：面板 toggle 删除第一个同周期项或加入选中的完整日期，关闭标签会删除该周期的全部项；初始数组不会预排序或去重。默认 Order=true 在原 calendar/submit 时机排序，Order=false 保留选择顺序。Form、Region 与 Renderer 均使用原日期对/数组，不另存周期字符串。

`Value`、`DefaultValue`、`Bind` 与 Form 字段所有权互斥。`date.Null()` 是空值；未指定的 `date.Value{}` 沿原 undefined 语义。`PickerValue`/`DefaultPickerValue` 只管理面板游标，`Open`、`Mode` 与各自 `BindOpen`、`BindMode`、`BindPickerValue` 也不创建第二份已选值。`NeedConfirm` 保留确认前的暂存值；Enter、Tab、Escape、失焦与关闭遵循源组件各自的提交/撤销路径。

空值首次选择默认产生 `date-only`。已有有效值保留其表示；`ValueKind` 可明确约束 date-only、local-datetime、offset-datetime 或 zoned-instant。空 offset 策略必须同时给 `ValueOffsetSeconds: option.Some(...)`，包括显式零；只接受安全整数的整分钟 offset。清空不会把本实例已采用的表示改成 Now 的表示。显式声明与外部新值冲突会报错。

命名时区可由已有的 `date.Zoned` 值推断。初值为空时，请同时指定 `ValueKind: date.KindZonedInstant` 和 `ValueZone: "America/New_York"`。跨夏令时选择日期时保留当地日历字段，按新日期重新计算偏移。固定偏移与命名时区策略互斥。

`Clock` 只决定当前时间、默认面板、今天高亮和空白年份的起点。省略 `Clock` 与 `Now` 时沿用 UTC，单独指定 `Now` 时保持快照。`date.ClockPolicy{Domain: date.ClockBrowser}` 在服务端使用 UTC 快照，浏览器接管后按本地时间更新。需要服务端和浏览器都以业务地区为准时，设置 `date.ClockPolicy{Domain: date.ClockZone, Zone: "Asia/Shanghai"}`，夏令时按所选地区的规则计算。固定整分钟偏移仍可用 `ClockFixedOffset`。这些设置不会转换已选值，`date.Value` 的命名时区运算与时钟分开处理。

在单值、多选和范围中，`ShowWeek: option.Some(true)` 显示周号列，`PreviewValue: option.Some(false)` 在悬停时保留输入内容。`PrevIcon`、`NextIcon`、`SuperPrevIcon`、`SuperNextIcon` 接受 `content.Node`，保留表头原有的导航和禁用行为。可运行示例见 `/components/date-picker?example=display`。

`Format` 接受 string 或非空 []string：首项展示、全部用于严格解析。`DisabledDate` 同步表达式的 `expr.Value()` 是 `{date, info:{type, from?}}`，与 Calendar 直接提供 date 的表达式契约不同；日期/月份/年份/十年导航都沿同一共享 PickerPanel。`MinDate`、`MaxDate` 限制选择和导航。`OnChange`、`OnCalendarChange` 的 `DateString` 使用 `value.Value` 保留 string/null/undefined；普通字符串可用 `DateString.Decode(&text)` 读取，不能把清空的 null 当成空串。

单值和范围可用 `Format: datepicker.MaskFormat("YYYY-MM-DD")` 启用分段输入。可编辑分段为 `YYYY`、`MM`、`DD`、`HH`、`mm`、`ss`、`SSS`。左右键和点击定位分段，上下键调整分段值，Delete 与退格清除当前分段。粘贴使用完整格式进行严格解析。失焦时由 `PreserveInvalidOnBlur` 决定是否保留无效草稿。Form、模型和回调沿用原来的日期类型与提交流程。多选采用相同的展示格式，通过面板和标签操作日期。

真实根与浮层支持 11 个语义路径：root、prefix、input、suffix、popup.root/header/body/content/item/footer/container。popup 每一 part 的本地属性字典整体替换 Provider 对应字典；根等普通 part 按属性合并。旧 `classNames.popup` 映射到 popup.root，不能在同一声明同时给两个名称；PopupClassName 优先于 DropdownClassName，PopupStyle 最后覆盖 popup.root。popup z-index 首组接受有限数值字面量，保留显式 0；复杂 CSS 表达式明确拒绝。

单值、范围与多选的 Renderer 兼容旧的 `DateRender` 和 `MonthCellRender`。同时声明 `CellRender` 时使用它。

`Cells` 和 `ExtraFooter` 是单次准备的真实 Go 内容。需要随导航重新运行的 `CellRender`、`PanelRender`、`RenderExtraFooter`、Go `DisabledDate` 使用 `NewRenderer(path, props, RendererConfig)`，将 `Renderer` 注册到 `app.EventHandler`，页面渲染 `renderer.DatePicker()`。它通过真实 Query/Region 更新面板来源；`CellInfo.Origin()` 和 `PanelInfo.Origin()` 最多渲染一次。内容中的控件可用 `ContentRole(ctx).Owner/CellKey/Type/Part` 派生稳定 ID/Key，Region 才能恢复草稿。有限来源不克隆已挂载 DOM。

`NewRef(id)` 的 ID 是实际原生 input；`RootID()` 为 id+"-root"。Focus/Blur 通过框架事件命令作用于该真实输入，没有套一层 AntInput 或额外值仓库。

`ShowTime` 接受 bool、`TimeOptions` 或其指针，日期与时间共用同一三层值和确认入口。默认 NeedConfirm 为 true，`option.Some(false)` 显式关闭；空值策略默认 local-datetime，date-only 值明确拒绝，既有 local/offset 值保留 clock 与毫秒。`TimeOptions` 可设置列显隐、12 小时制、各单位 step、默认打开游标、滚动选择和 `DisabledTime`。后者四个同步表达式接收 `{date,hour?,minute?,second?}` 并返回对应禁用单位整数数组。

`TimeCells` 的 Value 是整数或 am/pm 字符串，不能用 date.Value 冒充单位。动态时间内容使用 `RendererConfig.TimeCellRender(ctx,value.Value,TimeCellInfo)`，`ContentRole` 增加 SubType 与保留原始 number/string 的 Unit；Origin 是原生时间 cell-inner。

`Multiple(MultipleProps)` 使用 typed 日期数组，复用同一 picker 状态机与 Provider：

```go
dates := state.New("visit-dates", []date.Value{})
datepicker.Multiple(datepicker.MultipleProps{
    Ref: datepicker.NewMultipleRef("visit-dates-picker"),
    Bind: state.Bind(dates),
    MaxTagCount: "responsive",
})
```

多选的 `Value/DefaultValue` 使用 `option.Value[[]date.Value]`。未给值、`option.Null[[]date.Value]()`、`option.Some([]date.Value{})` 分别保留未指定、null 与空数组；Some(nil) 不接受，绑定的 nil slice 表示 null。Value、DefaultValue、Bind 与 Form 仍只能有一个值来源。`MultipleChange.Value` 保留 nil/空数组，DateString 用 `value.Value` 保留字符串数组或 null。初始数组不会排序或去重；Order 默认 true 只在原 calendar/submit 时机排序，false 保留选择顺序。多选默认 NeedConfirm=false，但点格不自动关闭；显式 true 可要求确认。

`MaxTagCount` 接受有限数字或 responsive；数字沿原 Overflow 的 slice 规则，只折叠标签，不裁业务数组。Overflow 保留原 SSR 与测量行为。多选只有原生 readonly 隐藏输入；不套单选输入事件和 input 语义，`MultipleRef` 不暴露 InputID。多选不支持 time/showTime；已有值须属于同一种日期表示，offset 项各自保留偏移，显式 offset 策略才逐项约束。

`Tags []Tag{Value,Content}` 提供有限 Go 标签内容；持续 `TagRender` 使用 `NewMultipleRenderer(path,props,MultipleRendererConfig)`，页面渲染 `.Multiple()`。TagInfo 提供 Value、Label、Disabled、Closable、Index，Origin 最多消费一次，Close 返回原标签关闭意图对应的事件动作。Go 内容可用 ContentRole.TagKey 派生稳定 ID/Key，折叠、排序与 Region 更新不会建立另一份日期模型。

`Range(RangeProps)` 使用两个真实输入和同一范围模型。`RangeValue` 是 `[2]date.Value`，`Value/DefaultValue` 使用 `option.Value[*RangeValue]`，`Bind` 使用 `state.Binding[*RangeValue]`：

```go
booking := state.New[*datepicker.RangeValue]("booking-range", nil)
datepicker.Range(datepicker.RangeProps{
    Ref: datepicker.NewRangeRef("booking-picker"),
    Bind: state.Bind(booking),
    AllowEmpty: [2]bool{false, true},
})
```

顶层 nil 是空范围；两个端点分别保留 date.Null/date.Undefined，不能用缺少元素的数组表示。固定数组 codec 在 Go 解码前验证精确长度；Some(nil) 拒绝，显式空范围用 option.Null。RangeChange 的 DateString 继续用 value.Value 保留原数组或 null，不人为补空字符串。

需要独立的输入 ID 时可传入 `Ref: datepicker.NewRangeRef("booking").WithInputIDs("arrival", "departure")`。空字符串保留对应端的默认 ID。用返回的 Ref 调用 `InputID(0)`、`InputID(1)` 获取最终 ID。输入 ID 与根节点及页面内其他 ID 必须唯一。

`Disabled` 接受 bool、option.Value[bool] 或 `[2]bool`，`AllowEmpty` 分别控制两端是否允许为空；部分禁用时的清空、排序和边界沿原规则。两个输入通过同一个 activeIndex 切换，RangeRef.InputID(0/1)、Focus(index) 和 Blur 操作真实控件，Form 仍只有一个范围字段。 NeedConfirm=true 时需要分别确认两端：修改起始端后先点确定，再选择并确认结束端；先修改结束端时，确定后仍会切到起始端，再确认完成提交。日期模式复用双面板，ShowTime 使用 RangeTimeOptions；DefaultOpenValue 保留两端默认时间。

`config.RangePickerConfig` 只提供 Class、Style、Variant、Separator；语义、suffix/clear 内容继续从 DatePicker 或 TimePicker 配置读取，RangePicker 普通根样式独立处理。有限 Go 内容和 NewRangeRenderer 复用已声明的来源及 HTTP 更新，内容身份同时保留端点与面板位置。

Format 也接受纯 `expr.Expression` 和混合 `[]any`。表达式读取当前 `date.Value`，返回显示文字。首项决定显示，只有字符串参与严格解析。首项为表达式时输入只读。

`Presets` 支持固定 `date.Value`、基于选择时钟的 `PresetDays` 和返回日期值的表达式。范围使用 `[]RangePreset`，每项提供固定的两个端点。快捷项沿原 Picker 的提交路径更新值。

`Components.Input` 使用 `element.Renderer` 输出原生 input。`Components.Panels` 按 Date、Month、Quarter、Year、Week、Decade 或 Time 选择面板根，保留原属性和子内容。面板工厂在显式 Renderer 的当前层级执行。日期输入和面板的例子见文档站「自定义日期输入、面板与预设」。

### 后缀、清除与底部按钮

单值、多选和范围通过 `Suffix` 设置后缀。取值按当前组件的 `Suffix`、`SuffixIcon`、对应 Provider 的 `Suffix`、`SuffixIcon` 顺序选择。未指定时显示默认图标，`content.Bool(false)` 或 `content.Null()` 隐藏后缀。

`AllowClear` 接受布尔值或 `config.InputClearOptions`。对象中的 `ClearIcon`、`Disabled`、`TabIndex` 和 `Label` 逐项继承，`Disabled: option.Some(true)` 隐藏清除按钮。设置 `TabIndex: option.Some(-1)` 可从 Tab 顺序移除按钮。已有的 `ClearIcon` 在本地 `AllowClear` 对象未指定图标时仍然生效。

`Components.NowButton` 和 `Components.OKButton` 用 `element.Renderer` 分别自定义今天或此刻按钮和确认按钮。工厂应向单个原生 button 转发全部属性和子内容，保留禁用、键盘和非提交行为。旧的 `Components.Button` 仅在没有指定 `OKButton` 时使用。默认确认按钮保持小号主按钮样式。
