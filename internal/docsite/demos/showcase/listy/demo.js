let source
document.addEventListener("dragstart", (event) => {
  const item = event.target.closest(".listy-demo-sortable")
  if (item) {
    source = item.parentElement
    event.dataTransfer.setData("text/plain", item.textContent)
  }
})
document.addEventListener("dragend", () => { source = null })
document.addEventListener("dragover", (event) => {
  if (source && event.target.closest(".listy-demo-sortable")) event.preventDefault()
})
document.addEventListener("drop", (event) => {
  const target = event.target.closest(".listy-demo-sortable")?.parentElement
  if (!target || !source || source.parentElement !== target.parentElement) return
  event.preventDefault()
  if (source.compareDocumentPosition(target) & Node.DOCUMENT_POSITION_FOLLOWING) target.after(source)
  else target.before(source)
})
const requested = new WeakSet()
document.addEventListener("scroll", (event) => {
  const holder = event.target
  if (!(holder instanceof Element) || !holder.closest("#listy-loading")) return
  if (holder.scrollHeight - holder.scrollTop - holder.clientHeight > 160) return
  const next = document.querySelector(".listy-load-next")
  if (!next || next.disabled || requested.has(next)) return
  requested.add(next)
  next.click()
}, true)
