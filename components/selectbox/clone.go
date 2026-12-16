package selectbox

// CloneProps冻结Select声明，沿New使用的同一套克隆规则保留类型与字段存在性。
func CloneProps[T any](props Props[T]) Props[T] { return cloneSelectProps(props) }
