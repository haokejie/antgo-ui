for (const tag of document.querySelectorAll(".tag-demo-sortable")) {
  tag.addEventListener("dragstart", (event) => {
    event.dataTransfer.setData("text/x-tag-label", tag.textContent)
    event.dataTransfer.effectAllowed = "move"
  })
  tag.addEventListener("dragover", (event) => {
    if (event.dataTransfer.types.includes("text/x-tag-label")) event.preventDefault()
  })
  tag.addEventListener("drop", (event) => {
    const label = event.dataTransfer.getData("text/x-tag-label")
    const source = Array.from(tag.parentElement.children).find(item => item.textContent === label)
    if (!source || source === tag) return
    event.preventDefault()
    if (source.compareDocumentPosition(tag) & Node.DOCUMENT_POSITION_FOLLOWING) tag.after(source)
    else tag.before(source)
  })
}
