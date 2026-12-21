const requested = new WeakSet()
document.addEventListener("scroll", (event) => {
  const holder = event.target
  if (!(holder instanceof Element) || !holder.closest("#listy-loading")) return
  if (holder.scrollHeight - holder.scrollTop - holder.clientHeight > 160) return
  const next = document.querySelector(".demo-listy-load-next")
  if (!next || next.disabled || requested.has(next)) return
  requested.add(next)
  next.click()
}, true)
