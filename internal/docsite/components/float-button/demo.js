for (const button of document.querySelectorAll(".demo-float-button-draggable")) {
  button.addEventListener("pointerdown", (event) => {
    if (!event.isPrimary || event.button !== 0) return;
    const bounds = button.parentElement.getBoundingClientRect();
    const start = button.getBoundingClientRect();
    button.setPointerCapture(event.pointerId);
    const move = (next) => {
      if (next.pointerId !== event.pointerId) return;
      const dx = next.clientX - event.clientX;
      const dy = next.clientY - event.clientY;
      if (Math.hypot(dx, dy) < 10) return;
      const x = Math.max(0, Math.min(bounds.width - start.width, start.left - bounds.left + dx));
      const y = Math.max(0, Math.min(bounds.height - start.height, start.top - bounds.top + dy));
      Object.assign(button.style, { cursor: "grabbing", inset: "auto", left: x + "px", top: y + "px" });
    };
    button.addEventListener("pointermove", move);
    button.addEventListener("lostpointercapture", () => {
      button.style.cursor = "grab";
      button.removeEventListener("pointermove", move);
    }, { once: true });
  });
}
