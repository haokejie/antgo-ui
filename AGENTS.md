# AntGo UI 协作入口

开发前读 [日常开发](CONVENTIONS.md#日常开发)，按改动查阅[源码入口](CONVENTIONS.md#源码入口)和[检查范围](CONVENTIONS.md#选择检查)。稳定约定变化时只更新对应章节。组件用法和示例见 [README](README.md)。交付前按[交付检查](CONVENTIONS.md#交付检查)核对改动。

## 操作边界

- 在当前工作区修改项目。独立的 `ant-design` 上游源码目录仅供只读参考，按[固定提交](tests/conformance/upstream.json)查阅源码。
- 项目初始化、安装依赖、变更公共 API、提交、推送和发布均需用户明确授权。沿用已获授权，提交、推送和发布分别判断。
