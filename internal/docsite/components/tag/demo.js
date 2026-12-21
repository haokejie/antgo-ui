const editor = document.getElementById("tag-animated-editor")?.closest('[data-antgo-component="selectbox"]')
if (editor) {
  // Select 重绘选中项时也会替换保留的标签，只有新增标签需要入场动画。
  const tags = () => Array.from(editor.querySelectorAll(".demo-tag-animated"))
  let labels = new Set(tags().map(tag => tag.textContent))
  new MutationObserver(() => {
    const current = tags()
    for (const tag of current) {
      if (!labels.has(tag.textContent)) tag.classList.add("demo-tag-entering")
    }
    labels = new Set(current.map(tag => tag.textContent))
  }).observe(editor, { childList: true, subtree: true })

  editor.addEventListener("click", (event) => {
    const tag = event.target.closest('[data-antgo-semantic-part="close"]')?.closest(".demo-tag-animated")
    if (!tag || matchMedia("(prefers-reduced-motion: reduce)").matches) return

    // 只保留离场文字，原控件继续处理关闭、焦点和选择状态。
    const box = tag.getBoundingClientRect()
    const root = editor.getBoundingClientRect()
    const label = document.createElement("span")
    label.className = tag.className
    label.classList.remove("demo-tag-animated", "demo-tag-entering")
    label.classList.add("demo-tag-leaving")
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
