// 文件选择器持有原始 File。选择阶段结束后交还给 Upload 处理请求和进度。
(() => {
  const field = "[data-antgo-upload-input]"
  const prepared = new WeakSet()
  const resume = (input, files) => {
    const selection = new DataTransfer()
    for (const file of files) selection.items.add(file)
    input.files = selection.files
    prepared.add(input)
    input.dispatchEvent(new Event("change", {bubbles: true}))
    prepared.delete(input)
  }

  const start = document.getElementById("upload-start")
  const pending = document.getElementById("upload-waiting-files")
  const showFiles = names => {
    pending.value = names
    pending.dispatchEvent(new Event("input", {bubbles: true}))
  }
  let waiting = []
  if (start && pending) {
    start.addEventListener("click", () => {
      const input = document.querySelector(".showcase-upload-manual " + field)
      if (!input || !waiting.length) return
      resume(input, waiting)
      waiting = []
      showFiles("")
    })
  }

  function crop(image, canvas) {
    return new Promise(resolve => {
      const dialog = document.createElement("dialog")
      dialog.className = "showcase-crop-dialog"
      const context = canvas.getContext("2d")
      canvas.width = canvas.height = Math.min(image.width, image.height, 1024)
      const controls = ["缩放", "水平位置", "垂直位置"].map((label, i) => {
        const range = document.createElement("input")
        range.type = "range"
        range.min = i ? "0" : "100"
        range.max = i ? "100" : "300"
        range.value = i ? "50" : "100"
        range.setAttribute("aria-label", label)
        return range
      })
      const draw = () => {
        const [scale, x, y] = controls.map(range => Number(range.value) / 100)
        const size = Math.min(image.width, image.height) / scale
        context.drawImage(image, (image.width - size) * x, (image.height - size) * y,
          size, size, 0, 0, canvas.width, canvas.height)
      }
      const actions = document.createElement("div")
      for (const label of ["Cancel", "OK"]) {
        const button = document.createElement("button")
        button.textContent = label
        button.addEventListener("click", () => dialog.close(label))
        actions.append(button)
      }
      dialog.append(canvas, ...controls, actions)
      dialog.addEventListener("input", draw)
      dialog.addEventListener("close", () => {
        dialog.remove()
        resolve(dialog.returnValue === "OK")
      }, {once:true})
      document.body.append(dialog)
      draw()
      dialog.showModal()
    })
  }

  async function processImage(file, cropping) {
    const image = await createImageBitmap(file)
    try {
      const canvas = document.createElement("canvas")
      if (cropping) {
        if (!(await crop(image, canvas))) return
      } else {
        canvas.width = image.width
        canvas.height = image.height
        const context = canvas.getContext("2d")
        context.drawImage(image, 0, 0)
        context.fillStyle = "red"
        context.textBaseline = "middle"
        context.font = "33px Arial"
        context.fillText("Ant Design", 20, 20)
      }
      const blob = await new Promise(resolve => canvas.toBlob(resolve, file.type))
      if (!blob) throw new Error("无法生成图片")
      return new File([blob], file.name, {type:blob.type})
    } finally {
      image.close()
    }
  }

  document.addEventListener("change", async event => {
    const input = event.target
    if (!input.matches(field) || prepared.has(input) || !input.files.length) return
    if (start && pending && input.closest(".showcase-upload-manual")) {
      event.stopImmediatePropagation()
      waiting.push(...input.files)
      input.value = ""
      showFiles(waiting.map(file => file.name).join(", "))
      return
    }
    const editor = input.closest(".showcase-upload-watermark, .showcase-upload-crop")
    if (!editor) return
    event.stopImmediatePropagation()
    const file = input.files[0]
    input.value = ""
    editor.querySelector("[role=alert]")?.remove()
    try {
      const edited = await processImage(file, editor.classList.contains("showcase-upload-crop"))
      if (edited && input.isConnected) resume(input, [edited])
    } catch {
      const warning = document.createElement("span")
      warning.setAttribute("role", "alert")
      warning.textContent = "图片处理失败，请选择有效的 PNG 或 JPEG 图片。"
      editor.append(warning)
    }
  }, true)

  const details = document.querySelector(".showcase-upload-details")
  if (details) {
    const sizes = new Map([["xxx.png", 1], ["yyy.png", 2], ["zzz.png", 3]])
    details.addEventListener("change", event => {
      if (event.target.matches(field)) {
        for (const file of event.target.files) sizes.set(file.name, file.size / 1048576)
      }
    }, true)
    const describe = () => {
      for (const label of details.querySelectorAll(".ant-upload-list-item-extra")) {
        const name = label.closest("[title]")?.title
        if (!sizes.has(name)) continue
        const size = " (" + sizes.get(name).toFixed(2) + " MB)"
        if (label.textContent !== size) label.textContent = size
      }
    }
    describe()
    new MutationObserver(describe).observe(details, {childList:true, subtree:true})
  }
  const list = document.querySelector(".showcase-upload-sort [data-antgo-upload-list]")
  if (!list) return
  const item = "[data-antgo-upload-uid]"
  const enable = () => {
    for (const row of list.querySelectorAll(item)) row.draggable = true
  }
  enable()
  new MutationObserver(enable).observe(list, {childList:true})
  let dragged
  list.addEventListener("dragstart", event => {
    dragged = event.target.closest(item)
    if (dragged) event.dataTransfer.setData("text/plain", dragged.dataset.antgoUploadUid)
  })
  list.addEventListener("dragover", event => {if (dragged) event.preventDefault()})
  list.addEventListener("dragend", () => {dragged = null})
  list.addEventListener("drop", event => {
    const row = event.target.closest(item)
    if (!dragged || !row || row === dragged) return
    event.preventDefault()
    event.stopPropagation()
    if (dragged.compareDocumentPosition(row) & Node.DOCUMENT_POSITION_FOLLOWING) row.after(dragged)
    else row.before(dragged)
    dragged = null
  })
})()
