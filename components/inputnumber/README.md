# InputNumber

`New(Props[T])` 返回真实数字输入组件，普通 Go 与 templ 使用同一入口。`Value`、`DefaultValue`、`Bind` 沿用共享控制合同。清空会产生 null；需要模型或 OnChange 时使用 `*float64`，StringMode 支持 `*string`、`value.Value`、`*value.BigInt` 和 `*value.Decimal`。非 nullable Bind/OnChange 会明确报错，不将 null 改写为 0 或空串。

Min、Max、Step 接受数字或十进制字符串，精确计算使用 [decimal.ts](decimal.ts) 中按小数位对齐的 BigInt。浏览器与 Goja SSR 执行同一程序。Precision 省略时按值与步长推导显示精度，例如 Step=0.1 的值 3 显示 3.0。Formatter/Parser 接收同步 expr：Formatter.Value 包含 value、info.userTyping、info.input；Parser.Value 为输入文本。

绑定大整数或高精度小数时必须启用 StringMode。用 `value.ParseBigInt("9007199254740993")` 或 `value.ParseDecimal("1.000000000000000001")` 构造模型值。Min、Max、Step 使用整数、对应的精确值或规范十进制字符串，不能使用浮点数。大整数不接受小数步长。指数形式和大整数字段中的小数输入不会写入模型，默认失焦时恢复已接受的值。编辑后按 mini-decimal 规则规范化，Precision 可以显式舍入。表单示例见 `/runtime#runtime-exact`。

Mode 支持 input/spinner；Controls 支持 bool 或 ControlsConfig。Prefix、Suffix、AddonBefore、AddonAfter 和自定义步进图标使用 content.Node，Go 内容只渲染一次。后两项是旧 addon 接口，沿真实 Space.Compact 适配。Disabled、ReadOnly、Keyboard、ChangeOnBlur、ChangeOnWheel 与 Ref 操作按原生输入执行。Ref 标识实际 input，支持焦点、选区及事务恢复。

ClassNames/Styles/ResolveSemantic 对应 root/input/actions/prefix/suffix。Provider.InputNumber 支持语义和 Variant，并沿用 Form、局部参数及全局配置的优先级。组件资源由 New 声明，普通消费者无需 Node。

长按步进按钮会立即调整数值，按住 600 毫秒后每 200 毫秒重复一次。同一身份的 Region 替换会保留下一次步进时间。松开鼠标、移出按钮或窗口失焦后停止重复。禁用、只读或隐藏步进按钮后不会恢复长按。
