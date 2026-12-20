(() => {
  const parts = document.querySelector(".docs-button-parts");
  if (parts) {
    const choices = parts.querySelectorAll("[data-highlight]");
    for (const choice of choices) {
      choice.addEventListener("click", () => {
        parts.dataset.part = choice.dataset.highlight;
        for (const item of choices) item.setAttribute("aria-pressed", String(item === choice));
      });
    }
  }
})();
