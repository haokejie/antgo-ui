for (const table of document.querySelectorAll(".table-demo-sort table")) {
  let source
  let kind
  table.addEventListener("dragstart", (event) => {
    const handle = event.target.closest("[data-table-drag]")
    if (!handle) return
    kind = handle.dataset.tableDrag
    source = handle.closest(kind)
    event.dataTransfer.setData("text/plain", source.textContent)
    event.dataTransfer.effectAllowed = "move"
  })
  table.addEventListener("dragend", () => { source = null })
  table.addEventListener("dragover", (event) => {
    if (source && event.target.closest(kind)?.parentElement === source.parentElement) event.preventDefault()
  })
  table.addEventListener("drop", (event) => {
    if (!source) return
    const target = event.target.closest(kind)
    if (!target || source === target || source.parentElement !== target.parentElement) return
    event.preventDefault()
    const move = (from, to) => {
      if (from.compareDocumentPosition(to) & Node.DOCUMENT_POSITION_FOLLOWING) to.after(from)
      else to.before(from)
    }
    if (kind === "tr") move(source, target)
    else {
      const from = source.cellIndex
      const to = target.cellIndex
      for (const row of table.rows) {
        if (row.cells[from] && row.cells[to]) move(row.cells[from], row.cells[to])
      }
    }
  })
}
