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

const editor = document.getElementById("tag-animated-editor")?.closest(".ant-select")
if (editor) {
  // Select 重绘选中项时也会替换保留的标签，只有新增标签需要入场动画。
  const tags = () => Array.from(editor.querySelectorAll(".tag-demo-animated"))
  let labels = new Set(tags().map(tag => tag.textContent))
  new MutationObserver(() => {
    const current = tags()
    for (const tag of current) {
      if (!labels.has(tag.textContent)) tag.classList.add("tag-demo-entering")
    }
    labels = new Set(current.map(tag => tag.textContent))
  }).observe(editor, { childList: true, subtree: true })

  editor.addEventListener("click", (event) => {
    const tag = event.target.closest(".ant-tag-close-icon")?.closest(".tag-demo-animated")
    if (!tag || matchMedia("(prefers-reduced-motion: reduce)").matches) return

    // 只保留离场文字，原控件继续处理关闭、焦点和选择状态。
    const box = tag.getBoundingClientRect()
    const root = editor.getBoundingClientRect()
    const label = document.createElement("span")
    label.className = tag.className
    label.classList.remove("tag-demo-animated", "tag-demo-entering")
    label.classList.add("tag-demo-leaving")
    label.setAttribute("aria-hidden", "true")
    label.textContent = tag.textContent
    editor.append(label)
    const position = `translate(${box.left - root.left}px, ${box.top - root.top}px)`
    const exit = label.animate([
      { transform: position + " scale(1)", opacity: 1, width: box.width + "px" },
      { transform: position + " scale(0)", opacity: 0, width: "0px" },
    ], { duration: 200, easing: "ease-in" })
    exit.onfinish = exit.oncancel = () => label.remove()
  }, true)
}
