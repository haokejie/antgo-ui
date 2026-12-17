(() => {
  const root = document.getElementById("grid-playground");
  if (!root) return;
  const controls = root.querySelectorAll('[role="slider"]');
  const row = root.querySelector(".grid-playground-row");
  function paint() {
    const [x, y, count] = Array.from(controls, slider => Number(slider.getAttribute("aria-valuenow")));
    row.style.setProperty("--demo-gutter-x", x + "px");
    row.style.setProperty("--demo-gutter-y", y + "px");
    row.style.setProperty("--demo-column-width", 100 / count + "%");
    Array.from(row.children).forEach((cell, index) => {
      cell.hidden = index >= count * 2;
    });
    root.querySelector("code").textContent = "Gutter: [" + x + ", " + y + "] · Span: " + 24 / count;
  }
  const watch = new MutationObserver(paint);
  for (const slider of controls) watch.observe(slider, { attributeFilter: ["aria-valuenow"] });
  paint();
})();
