for (const paragraph of document.querySelectorAll(".showcase-selection")) {
  const trigger = paragraph.parentElement.querySelector(".showcase-selection-trigger");
  const result = paragraph.parentElement.querySelector(".showcase-selection-result");
  let text = "";
  paragraph.addEventListener("mouseup", () => {
    requestAnimationFrame(() => {
      const selection = window.getSelection();
      if (!selection?.rangeCount || selection.isCollapsed || !trigger) return;
      const range = selection.getRangeAt(0);
      if (!paragraph.contains(range.commonAncestorContainer)) return;
      text = selection.toString().trim();
      if (!text) return;
      const bounds = range.getBoundingClientRect();
      trigger.style.left = bounds.left + bounds.width / 2 + "px";
      trigger.style.top = bounds.bottom + 4 + "px";
      trigger.click();
    });
  });
  document.addEventListener("click", (event) => {
    const item = event.target.closest(".showcase-selection-action");
    if (!item || !text) return;
    result.textContent = item.textContent.trim() + ": " + text;
    window.getSelection()?.removeAllRanges();
    text = "";
  }, true);
}
