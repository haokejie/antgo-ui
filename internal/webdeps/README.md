# 前端依赖

`go tool antgo generate` 在 Go 进程内读取[构建锁文件](lock.json)，按精确版本下载 npm 发布包。构建不运行 npm、安装脚本或 Node，也不会向项目或 Go 模块缓存写入前端依赖。应用启动和处理请求时不访问下载服务或本地缓存。

| 包 | 用途 |
| --- | --- |
| dayjs | 日历与时间运算、插件和语言模块 |
| unicode-segmenter | 按字素簇计算文本长度 |
| scroll-into-view-if-needed | 表单错误定位与锚点滚动 |
| compute-scroll-into-view | 上一个包使用的滚动几何计算 |

## 缓存和离线使用

默认目录是 Go `os.UserCacheDir()` 下的 `antgo/web/`。可设置以下环境变量。

| 变量 | 用途 |
| --- | --- |
| `ANTGO_CACHE_DIR` | 指定 AntGo 缓存根目录。压缩包放在该目录的 `web/` 子目录中。建议使用仓库外的绝对路径。 |
| `ANTGO_NPM_REGISTRY` | 指定支持 npm 下载路径的 HTTPS 镜像，默认使用 `https://registry.npmjs.org`。地址不能包含登录信息、查询参数或片段。 |
| `ANTGO_OFFLINE=1` | 只读取前端缓存。缓存缺失或损坏时报告包名、版本和路径并退出。Go 模块的网络访问由 Go 工具链独立控制。 |

缓存按包名、版本和 SHA-512 校验值区分。每次生成都会校验压缩包，校验通过后只在内存中解包。联网模式自动重新获取缺失或摘要不匹配的包。只有完整且通过校验的文件才会被写入缓存，其他项目仍可复用旧版本。

在 CI 中保存 Go 模块缓存和 `ANTGO_CACHE_DIR`，首次联网生成后即可在后续任务中恢复。以下命令适用于使用 POSIX shell 的构建环境。

```sh
export ANTGO_CACHE_DIR="$HOME/.cache/antgo"
go tool antgo generate
GOPROXY=off ANTGO_OFFLINE=1 go tool antgo generate
```

## 维护者升级依赖

1. 在 [tools/web/package.json](../../tools/web/package.json) 固定直接依赖版本，更新 npm 锁文件。核对传递依赖、源码入口和 [第三方声明](../../THIRD_PARTY_NOTICES.md) 中的许可。
2. 从仓库根目录运行 `go run ./tools/generate -sync-web-deps`，检查 `internal/webdeps/lock.json` 的差异。此命令只同步版本和摘要，常规生成不会改写任何锁文件。
3. 执行 `go tool antgo generate` 和 `go test ./internal/webdeps ./cmd/antgo`，再运行受影响的组件测试。新增包还需显式登记允许的包名和模块入口，开发测试依赖不得进入业务构建。
