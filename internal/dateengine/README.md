# 共用日期 engine

`source.ts` 是 Goja 与客户端的共同入口；`tools/web/date-engine-source.mjs` 从固定 Dayjs 1.11.23 和 picker 1.17.0 AST 生成私有 factory、插件、locale 与原 adapter。普通消费者使用仓内生成物，不需要 Node。Go 使用 `Evaluate(ctx, Request)`，内部 TS 使用 `createDateEngine({now, locale})`。

`now` 必须显式提供有效 civil 快照；locale 必须由原 Dayjs 数据支持。每个实例独立注册插件和 locale，不修改全局 Dayjs、Date、TZ 或 Go `time.Local`。原 factory 的 Date 是私有 UTC civil 环境，避免原 `getFixedDate` format-array 与不完整 parse 回到宿主当地日期。这个 UTC carrier 的 epoch 不会变成 date-only/local-datetime 的业务瞬时。

支持年月日时分秒毫秒字段、原严格 parse/format、年月日加法、字段设置、月末、周与 locale 标签。month 在桥接口中为 1–12；原 adapter 的 0–11 转换只在入口完成。日期运算保留原 kind；offset 值保留明确 offset，再通过共用 validator 的精确方程求 instant。超出 carrier TimeClip 的 civil 不能进入 engine，即使其 wire offset 方程仍合法。

fixed-offset 入口先校验 civil/offset/epoch，再沿原 `utc(epoch).utcOffset(...)` 投影；不使用 `keepLocalTime=true`。engine 仅支持整分钟 offset：原 Dayjs 对秒级 offset 的 `Z` 格式会输出分数分钟。wire 与公共 date 仍保留整秒，engine 不会舍入。命名时区由 Goja 私有 VM 的 `time.LoadLocation` 与浏览器 `Intl.DateTimeFormat` 分别提供偏移。日期加减先修改当地字段，再按新日期计算瞬时。重复时刻优先保留原偏移，缺少匹配时选较早瞬时。遇到缺失时刻按跳时长度前移。语义与 `date.Compatible` 一致，另保留已选重复时刻的偏移。

生成顺序为 `date-value-source.mjs` → `date-engine-source.mjs`。薄 `internal/datevalue` 无 Dayjs 依赖，Models/Form 只使用该薄模块。
