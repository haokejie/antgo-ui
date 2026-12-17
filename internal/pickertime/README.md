# 共享时间面板

`native_gen.mjs` 从固定 `@rc-component/picker` 1.17.0 的 `useTimeConfig`、`useTimeInfo`、`TimePanelBody`、`TimeColumn`、`useScrollTo` 与 `DateTimePanel` 提取。`resolveTimeConfig` 保留格式和显示字段的 presence、步长、12 小时制及确认默认值；`buildTimePanel`、`timeEvent`、`dateTimeEvent` 共用这些原函数。日期字段与时钟的读写继续委托 `internal/pickerpanel` 的 dateengine adapter，不实现另一份日期运算。

`mountTimeColumn` 绑定时间列的滚动与键盘处理。挂载时从原始 TimeColumn 的属性生成辅助名称、选中和禁用状态，浏览器通过 Intl 格式化时间单位。SSR 中的弹层模板不参与焦点导航。用户滚动在原 300ms 检查后选择最近的可用行；程序滚动沿原 RAF 收敛和取消规则，更新及销毁执行原 cleanup。弹窗入场动画结束时，`settleScroll` 依据同一个 `useScrollTo` 的滚动状态和目标值消除 Firefox 的小数偏移，保留用户已滚动到的位置。它不创建时间列 DOM，也不把滚动变成即时选择。TimePicker 与 DatePicker 的 showTime 仍共用 `components/datepicker/native_gen.mjs` 中的一个单值状态机。

时间面板只接受带时钟的 local/offset 值；date-only 无法保存时钟，因此明确拒绝。now 与 locale 必须显式提供，域与 offset 能力沿 dateengine。普通 Go 消费者使用随库生成的 SSR/浏览器产物，无需 Node 或 React runtime。
