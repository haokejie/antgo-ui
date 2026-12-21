# 共享 picker 面板

[model.mjs](model.mjs) 维护日、月、年、年代和季度面板的表头、单元格与选择事件队列，行为对照 picker 1.17.0。Calendar 只保留自己的 header、默认内容和事件包装，不再保存第二份面板算法。日期运算全部委托 `internal/dateengine`，共用 getter 投影不包含日期加减实现。

`buildPanel` 返回原 cell、周列、标题与 header actions/views；`eventPlan` 返回建议值和有序事件。Core 持唯一控制状态，真实 DOM、焦点、事件发布由组件 controller 负责。`values=[]` 表示没有选中值，pickerValue 独立。now 与 locale 必须明确传入；有效值只接受 dateengine 已支持的域。

原 PickerPanel 没有方向键处理器，仅声明 tabIndex；本层不添加面板键盘行为。输入的 Enter/Tab/Escape 属于 SinglePicker/Selector，另由同源 single 状态机负责。

Calendar 和 DatePicker 直接导入这个模块。`go tool antgo generate` 将它打包进相应的 SSR 程序和浏览器资源。
