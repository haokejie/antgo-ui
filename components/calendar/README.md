# Calendar

`calendar.New` 使用共用 Dayjs/picker 面板、真实 Select 年/月头部和 Radio.Group 模式切换。`Value`、`DefaultValue`、`Bind` 使用 `date.Value`，`Mode`/`BindMode` 为 month 或 year；选中值保留原日期类型和时分秒。使用 `date.Zoned` 创建的 IANA 地区时间，在翻月或选日时按对应日期重新求整分钟偏移。

未设置 `Now` 和 `Clock` 时使用 UTC。只给 `Now` 时保持快照。设置 `Clock: date.ClockPolicy{Domain: date.ClockBrowser}` 后，SSR 先提供 UTC 快照，浏览器接管后用本地日期更新今天和未指定的初始游标。固定地区可用 `date.ClockPolicy{Domain: date.ClockZone, Zone: "America/New_York"}`，服务端与浏览器都计算当地的夏令时。`ClockFixedOffset` 用于固定整分钟偏移。时钟变化不重置选中值。

`RendererConfig` 可使用 `CellRender` 或 `FullCellRender` 统一处理日、月内容。兼容旧的 `DateCellRender`、`MonthCellRender`、`DateFullCellRender` 和 `MonthFullCellRender`。完整单元格回调优先，同类回调优先使用通用入口。

`ValidRange` 包含起止日期，即使传入带时刻的端点，也按日历日判断。同步 `DisabledDate` 表达式可继续禁用范围内的日期；表达式 Value 是日期 envelope。`Cells` 提供有限的真实 Go 内容，`Full` 替换整格，其余追加到默认日期内容内。`ContentRole(ctx)` 提供 Owner、CellKey、Type 和 Part，子 Input 可以据此派生稳定 ID/Key。离开面板时销毁内容，回来从 pristine 来源重挂。

持续 Go cell/full-cell/header/disabled 回调使用显式 `NewRenderer(path, props, RendererConfig{Version: ...})`，登记该 handler 并渲染 `Renderer.Calendar()`。导航通过真实 Query/Region 重新执行 Go；未收到新面板时保留当前面板，不假装 Go 函数已在浏览器执行。自定义 header 完整取代默认头部，HeaderInfo.Change/ChangeMode 创建当前 Calendar 的动作。CellInfo.Origin 返回原 rc cell-inner，至多使用一次。

事件遵循原顺序：必要的 panelChange → change → select；同日仍 select。上游 Calendar 面板没有网格键盘导航，本实现也不增加一套键盘日期模型。6 个语义部位为 root/header/body/content/item/itemContent；完整替换的 cell/header 不擅自增加默认包装。
