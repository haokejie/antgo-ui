const container = document.getElementById("list-infinite-container")
const requested = new WeakSet()
container?.addEventListener("scroll", () => {
  const next = container.querySelector(".demo-list-next")
  if (container.scrollHeight - container.scrollTop - container.clientHeight > 100 || !next || requested.has(next)) return
  requested.add(next)
  next.click()
})
