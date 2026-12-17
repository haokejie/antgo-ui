// 拖动手柄时触发对应的 Form.List.Move 动作，保留表单字段的身份和校验状态。
(() => {
  let source
  document.addEventListener("dragstart", event => {
    const handle = event.target.closest(".showcase-member-handle")
    if (!handle) return
    source = handle.closest(".showcase-member")
    event.dataTransfer.effectAllowed = "move"
    event.dataTransfer.setData("text/plain", source.dataset.memberIndex)
  })
  document.addEventListener("dragend", () => {source = null})
  document.addEventListener("dragover", event => {
    const target = event.target.closest(".showcase-member")
    if (source && target && target.parentElement === source.parentElement) event.preventDefault()
  })
  document.addEventListener("drop", event => {
    const target = event.target.closest(".showcase-member")
    if (!source || !target || source.parentElement !== target.parentElement) return
    event.preventDefault()
    const index = target.dataset.memberIndex
    source.querySelector(`[data-move-to="${index}"]`)?.click()
    source = null
  })
})()
