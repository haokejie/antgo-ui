const calendar = document.getElementById("calendar-lunar")
if (calendar) {
  const lunar = new Intl.DateTimeFormat("zh-CN-u-ca-chinese", { month: "long", day: "numeric", timeZone: "UTC" })
  const digits = "日一二三四五六七八九十"
  function render() {
    for (const cell of calendar.querySelectorAll("time.demo-calendar-lunar-day:empty")) {
      const parts = lunar.formatToParts(new Date(cell.dateTime))
      const day = Number(parts.find(part => part.type === "day").value)
      const month = parts.find(part => part.type === "month").value
      if (day === 1) cell.textContent = month
      else if (day === 20 || day === 30) cell.textContent = digits[day / 10] + "十"
      else cell.textContent = ["初", "十", "廿"][Math.floor((day - 1) / 10)] + digits[(day - 1) % 10 + 1]
    }
  }
  render()
  new MutationObserver(render).observe(calendar, { childList: true, subtree: true })
}
