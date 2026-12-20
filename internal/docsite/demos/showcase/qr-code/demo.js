document.addEventListener("click", (event) => {
  const button = event.target.closest(".demo-qr-download-button")
  if (!button) return
  const graphic = button.parentElement.querySelector("canvas,svg")
  const link = document.createElement("a")
  if (graphic instanceof HTMLCanvasElement) {
    link.href = graphic.toDataURL("image/png")
    link.download = "QRCode.png"
  } else if (graphic instanceof SVGSVGElement) {
    const data = new XMLSerializer().serializeToString(graphic)
    link.href = URL.createObjectURL(new Blob([data], { type: "image/svg+xml;charset=utf-8" }))
    link.download = "QRCode.svg"
  } else return
  link.click()
  if (link.href.startsWith("blob:")) setTimeout(() => URL.revokeObjectURL(link.href), 1000)
})
