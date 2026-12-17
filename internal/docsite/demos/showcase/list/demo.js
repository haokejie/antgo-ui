const container = document.getElementById("list-infinite-container")
const requested = new WeakSet()
container?.addEventListener("scroll", () => {
  const next = container.querySelector(".list-demo-next")
  if (container.scrollHeight - container.scrollTop - container.clientHeight > 100 || !next || requested.has(next)) return
  requested.add(next)
  next.click()
})
for (const item of document.querySelectorAll(".list-demo-sortable")) {
  const row = item.closest("[data-antgo-list-column]") ?? item
  item.addEventListener("dragstart", (event) => {
    if (!event.target.draggable || event.target.tagName === "A") return
    event.dataTransfer.setData("text/x-list-row", item.id)
    event.dataTransfer.effectAllowed = "move"
  })
  item.addEventListener("dragover", (event) => {
    if (event.dataTransfer.types.includes("text/x-list-row")) event.preventDefault()
  })
  item.addEventListener("drop", (event) => {
    const from = document.getElementById(event.dataTransfer.getData("text/x-list-row"))
    if (!from?.matches(".list-demo-sortable")) return
    const source = from.closest("[data-antgo-list-column]") ?? from
    if (source === row || source.parentElement !== row.parentElement) return
    event.preventDefault()
    if (source.compareDocumentPosition(row) & Node.DOCUMENT_POSITION_FOLLOWING) row.after(source)
    else row.before(source)
  })
}
