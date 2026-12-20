(() => {
  const root = document.getElementById("grid-playground");
  if (!root) return;
  const controls = root.querySelectorAll('[data-antgo-component="slider"]');
  const row = root.querySelector(".demo-grid-playground-row");
  function paint() {
    const handles = root.querySelectorAll('[role="slider"]');
    if (handles.length !== 3) return;
    const [x, y, count] = Array.from(handles, handle => Number(handle.getAttribute("aria-valuenow")));
    row.style.setProperty("--demo-gutter-x", x + "px");
    row.style.setProperty("--demo-gutter-y", y + "px");
    row.style.setProperty("--demo-column-width", 100 / count + "%");
    Array.from(row.children).forEach((cell, index) => {
      cell.hidden = index >= count * 2;
    });
    root.querySelector("code").textContent = "Gutter: [" + x + ", " + y + "] · Span: " + 24 / count;
  }
  const watch = new MutationObserver(paint);
  for (const slider of controls) watch.observe(slider, { childList: true, subtree: true, attributeFilter: ["aria-valuenow"] });
  paint();
})();
