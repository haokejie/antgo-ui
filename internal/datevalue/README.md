# 日期原子准入

`source.ts` 是 DateValue 的唯一语义 validator；生成的薄 ESM 用于 Models/Form，同一程序由 Goja 提供 `Decode`、`Validate` 与 `Epoch`。模块不加载 Dayjs。

union 严格保留 kind 与字段 presence：date-only 只有年月日；local-datetime 必须有全部七个 civil 字段；offset-datetime 增加 epochMs/offsetSeconds；zoned-instant 再增加 zone。undefined/null/invalid 只有 kind。数值必须为有限 safe integer，日期必须为合法 proleptic Gregorian 历日，instant 符合 ECMA TimeClip。civil-offset 方程用 BigInt 精确计算，允许两个超出 2^53 的中间值精确相消，不容许浮点误判。

`Decode` 在创建 JSON 对象前拒绝重复字段，包括 civil 内部重复和转义后同名字段。`readDateValue` 返回独立副本；`dateValueStatus` 先严格准入，再将 undefined/null 标为空，invalid 标为无效，其余标为有效。zone 只校验非空 ASCII 分段标识与 255 字符上限，不声称已经解析 IANA 规则。
