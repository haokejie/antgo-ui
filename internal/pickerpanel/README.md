# 共享 picker 面板

`native_gen.mjs` 从固定 picker 1.17.0 AST 生成 date/month/year/decade/quarter、PanelBody、PanelHeader 与选择/mode 队列。Calendar 只保留自己的 header、默认内容和事件包装，不再保存第二份面板算法。日期运算全部委托 `internal/dateengine`，共用 getter 投影不包含日期加减实现。

`buildPanel` 返回原 cell、周列、标题与 header actions/views；`eventPlan` 返回建议值和有序事件。Core 持唯一控制状态，真实 DOM、焦点、事件发布由组件 controller 负责。`values=[]` 表示没有选中值，pickerValue 独立。now 与 locale 必须明确传入；有效值只接受 dateengine 已支持的域。

原 PickerPanel 没有方向键处理器，仅声明 tabIndex；本层不添加面板键盘行为。输入的 Enter/Tab/Escape 属于 SinglePicker/Selector，另由同源 single 状态机负责。

生成顺序为 picker-panel-source → calendar-source/datepicker-source → 各组件 SSR 程序。普通使用者只消费生成产物，无需 Node 或 React runtime。
