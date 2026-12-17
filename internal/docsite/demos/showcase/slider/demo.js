(() => {
  // 按手柄实际位置更新配色，鼠标、触摸和键盘共用同一条路径。
  function follow(slider, paint) {
    if (!slider) return
    const update = () => {
      const values = Array.from(slider.querySelectorAll('[role="slider"]'), handle =>
        Number(handle.getAttribute("aria-valuenow")),
      )
      if (values.length) paint(slider, values)
    }
    update()
    new MutationObserver(update).observe(slider, {
      subtree: true,
      attributes: true,
      attributeFilter: ["aria-valuenow"],
    })
  }

  follow(document.querySelector(".slider-demo-icons"), (slider, values) => {
    slider.classList.toggle("slider-demo-upper", values[0] >= 10)
  })

  function color(percent) {
    const end = [255, 204, 199]
    const rgb = [135, 208, 104].map((start, i) => Math.round(start + (end[i] - start) * percent / 100))
    return `rgb(${rgb.join(",")})`
  }

  follow(document.querySelector(".slider-demo-gradient"), (slider, values) => {
    slider.style.setProperty("--slider-start", color(values[0]))
    slider.style.setProperty("--slider-end", color(values.at(-1)))
  })
})()
