# Repository Guidelines

项目开发规范见 [CONVENTIONS.md](CONVENTIONS.md)。相关开发前读取；改动使已记录的稳定约定变化时，同步更新对应章节。

## Agent 操作说明

- 独立的 `ant-design` 上游源码目录仅供只读参考，版本以 `tests/conformance/upstream.json` 为准。本项目代码应放在当前工作目录。
- 提交和推送均须获得明确授权。项目初始化、依赖安装和公共 API 变更须获得明确授权。

## 长任务接续

- 本地完整实现任务入口见 [.task/workflows/antgo-ui/WORKFLOW.md](.task/workflows/antgo-ui/WORKFLOW.md)。继续该任务时先读入口及其当前子任务，再核实 Git 与源码；历史附录按需读取。
- `.task/`、`.design/` 沿用本地忽略策略，不会随 Git 自动带入其他机器或 worktree；资料缺失时先说明，不能假设已恢复原会话上下文。
- 协作 worktree 缺少资料时，用 `git worktree list` 核对已有集成 checkout 的同名入口并读取原件，不复制一套任务正文或重新初始化任务树；确实无法定位时再请用户提供入口。
