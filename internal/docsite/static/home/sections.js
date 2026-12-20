(() => {
  const presets = document.querySelector(".docs-studio-presets");
  const choice = presets.querySelector("[data-active-preset]");
  function updatePreset() {
    for (const button of presets.querySelectorAll("[data-preset]")) {
      button.setAttribute("aria-pressed", String(button.dataset.preset === choice.textContent));
    }
  }
  new MutationObserver(updatePreset).observe(choice, { subtree: true, childList: true, characterData: true });

  const color = document.getElementById("home-color");
  const preview = color.closest(".docs-studio-surface");
  new MutationObserver(() => {
    preview.toggleAttribute("data-color-preview", Array.from(color.classList).some(name => name.endsWith("-trigger-active")));
  }).observe(color, { attributes: true, attributeFilter: ["class"] });

  const rail = document.getElementById("home-rail");
  const slides = [...rail.children];
  const prev = document.querySelector('[data-slide="prev"]');
  const next = document.querySelector('[data-slide="next"]');
  function updateArrows() {
    prev.hidden = rail.scrollLeft <= 1;
    next.hidden = rail.scrollLeft + rail.clientWidth >= rail.scrollWidth - 1;
  }
  function move(forward) {
    // Account for the leading gutter, so the same targets work after resizing.
    const positions = slides.map((item) => item.offsetLeft - slides[0].offsetLeft);
    const left = forward
      ? positions.find((x) => x > rail.scrollLeft + 8)
      : positions.reverse().find((x) => x < rail.scrollLeft - 8);
    rail.scrollTo({ left: left ?? (forward ? rail.scrollWidth : 0) });
  }
  prev.addEventListener("click", () => move(false));
  next.addEventListener("click", () => move(true));
  rail.addEventListener("scroll", updateArrows, { passive: true });
  new ResizeObserver(updateArrows).observe(rail);
  updateArrows();
  rail.addEventListener("keydown", (event) => {
    if (event.target !== rail || !["ArrowRight", "ArrowLeft"].includes(event.key)) return;
    event.preventDefault();
    move(event.key === "ArrowRight");
  });
})();
