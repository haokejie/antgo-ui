for (const counter of document.querySelectorAll(".demo-statistic-countup")) {
  const end = Number(counter.dataset.end)
  const format = new Intl.NumberFormat("en-US")
  const start = performance.now()
  function count(now) {
    const progress = Math.min(1, Math.max(0, (now - start) / 1800))
    counter.textContent = format.format(Math.round(end * (1 - (1 - progress) ** 3)))
    if (progress < 1) requestAnimationFrame(count)
  }
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) counter.textContent = format.format(end)
  else requestAnimationFrame(count)
}
