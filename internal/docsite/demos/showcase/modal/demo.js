document.addEventListener("pointerdown", (event) => {
  const header = event.target.closest(".showcase-movable-dialog .ant-modal-header");
  if (!header || !event.isPrimary || event.button !== 0) return;
  const dialog = header.closest(".showcase-movable-dialog");
  const rect = dialog.getBoundingClientRect();
  const left = Number(dialog.dataset.left ?? 0);
  const top = Number(dialog.dataset.top ?? 0);
  header.setPointerCapture(event.pointerId);
  const move = (next) => {
    if (next.pointerId !== event.pointerId) return;
    const dx = Math.max(-rect.left, Math.min(window.innerWidth - rect.right, next.clientX - event.clientX));
    const dy = Math.max(-rect.top, Math.min(window.innerHeight - rect.bottom, next.clientY - event.clientY));
    dialog.dataset.left = String(left + dx);
    dialog.dataset.top = String(top + dy);
    dialog.style.transform = "translate(" + (left + dx) + "px," + (top + dy) + "px)";
  };
  header.addEventListener("pointermove", move);
  header.addEventListener("lostpointercapture", () => {
    header.removeEventListener("pointermove", move);
  }, { once: true });
});
