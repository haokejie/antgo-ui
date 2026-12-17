# TimePicker

`timepicker.New(Props)` 是同一 DatePicker 输入、提交状态和浮层的时间入口；普通使用者无需 React 或 Node。默认显示时分秒与确认按钮，`NeedConfirm: option.Some(false)` 可以关闭确认。`Value`、`DefaultValue`、`Bind` 及 Form 字段遵循既有单值所有权；空值使用 `date.Null()`，Now 只决定游标和当前时间，不自动成为选值。

单值、多选和范围可用 `PreviewValue: option.Some(false)` 在悬停时间列时保留输入文字。`Clock: date.ClockPolicy{Domain: date.ClockBrowser}` 跟随浏览器当地时间，`Clock: date.ClockPolicy{Domain: date.ClockZone, Zone: "America/New_York"}` 按 IANA 时区计算当前时间和夏令时。两者都保留已选值的日期和偏移。

空值首次选择默认产生 local-datetime，保留日期锚点和毫秒。已有有效 local-datetime、整分钟 offset-datetime 和 zoned-instant 保留其表示；date-only 明确拒绝。默认 Clock 为公开的 UTC calendar 域，与 Native 浏览器当地时区默认不同；显式 Now 未给 Clock 时是 snapshot。Clock、解析、计算、TimePanel 与滚动行为分别复用 dateclock、dateengine 和固定 picker 1.17.0 源码。

`Format` 接受 string 或非空 []string；`ShowHour/ShowMinute/ShowSecond/ShowMillisecond/Use12Hours` 用 option.Value[bool] 保留未指定与 false。各 Step 为正安全整数。`DisabledTime` 表达式的 Value 为 `{date,hour?,minute?,second?}`，返回禁用单位的整数数组；`HideDisabledOptions` 与 `ChangeOnScroll` 沿源生效。

TimePicker Provider 独立于 DatePicker，支持九个语义路径：root、prefix、input、suffix、popup.root/content/item/footer/container。采用源组件的两层合并；popup 每个 part 的字典整体替换，PopupStyle 最后按属性覆盖。主题和资源仍是 DatePicker，不新增 TimePicker token 域。DatePicker.ShowTime 继续使用 DatePicker 的十一 parts 与日历图标。

`Cells []TimeCell{SubType,Value,Content}` 准备有限 Go 内容，Value 是整数或 am/pm 字符串。`NewRenderer(path,props,RendererConfig)` 支持显式 HTTP `CellRender(ctx,value.Value,TimeCellInfo)`、PanelRender 和 RenderExtraFooter，页面使用 `.TimePicker()`。ContentRole 的 Owner/SubType/Unit 可派生稳定 ID/Key，Origin 最多消费一次；没有从已挂载 DOM 克隆来源。`ExtraFooter` 可以直接放真实 Go 控件。

`NewRef(id)` 委托同一个 datepicker.control 的 Focus/Blur。

可用 `timepicker.NewRangeRef("shift").WithInputIDs("from", "to")` 独立设置两端的输入 ID，留空的一端沿用默认 ID。

`Range(RangeProps)` 提供两个真实时间输入，复用 DatePicker.Range 的范围值、确认和浮层。RangeValue 是固定两个 date.Value，Value/DefaultValue 为 option.Value[*RangeValue]，Bind 为 state.Binding[*RangeValue]；顶层 nil 与两个空端点保持不同。两端可使用 local-datetime、offset-datetime 或 zoned-instant，保留日期锚点，date-only 拒绝。NewRangeRef 的 InputID(0/1)、Focus(index) 和 Blur 操作同一范围实例。

RangeProps 直接提供各时间列选项和两端 DefaultOpenValue；DisabledTime 的表达式还接收 range=start/end 与原 from 上下文。RangePicker 配置负责分隔符、根样式和 variant，TimePicker 配置继续提供时间语义与图标。正常时间范围与日期时间范围演示见文档站 DatePicker 范围分组。

`timepicker.Multiple(MultipleProps)` 使用 `datepicker.MultipleProps` 提供 `[]date.Value` 的 Value、DefaultValue、Bind 和事件，时间列选项通过 `Time` 设置。可直接用于命名 Form.Item，字段类型为 `[]date.Value`。点选时段后确认，删除标签可移除对应时间。`NewMultipleRenderer` 提供随选值重新计算的 Go 内容入口。文档站「预约编号与多个时段」包含校验、提交和重置示例。


空值选择命名时区时间时，同时指定 `ValueKind: date.KindZonedInstant` 和 `ValueZone: "America/New_York"`。已有值可直接用 `date.Zoned`。编辑夏令时结束时重复的小时，会保留已选瞬时的偏移。

单值的旧 `OnSelect` 在 `OnCalendarChange` 之后接收同一个草稿时间。新代码可直接使用 `OnCalendarChange`，同时获得格式化文本。页脚优先使用 `ExtraFooter` 或 `RendererConfig.RenderExtraFooter`，并兼容旧 `Addon`。

时间列使用带本地化名称的 listbox 与 option。Tab 键可进入时间列，用上下方向键循环移动焦点并跳过禁用项，用 Enter 或空格选择。需要确认时，再按确认按钮提交。日期时间与范围面板也使用该行为。

`Suffix`、清除按钮的 `TabIndex` 和 `Label`、`Components.NowButton` 与 `Components.OKButton` 的用法见 [DatePicker](../datepicker/README.md#后缀清除与底部按钮)。TimePicker 从自己的 Provider 读取默认值。
