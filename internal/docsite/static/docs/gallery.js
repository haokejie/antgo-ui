(() => {
  // Follow type links into collapsed API tables, including on a direct page load.
  function revealType() {
    if (!location.hash) return;
    const target = document.getElementById(location.hash.slice(1));
    const group = target?.closest(".docs-api-types details");
    if (group && !group.open) {
      group.open = true;
      target.scrollIntoView();
    }
  }
  window.addEventListener("hashchange", revealType);
  revealType();

  // Inspect parts that exist in a real example. Keep the visual copy inert,
  // outside the component runtime and free of IDs from the live controls.
  function showParts(parts) {
    const names = [...parts.querySelectorAll("code")].map((node) => node.textContent);
    if (!names.includes("root") || names.length < 2) return;
    const selectors = [...document.querySelectorAll(".demo-stage [data-antgo-component]")];
    const samples = selectors.filter((node) => node.dataset.antgoComponent === parts.dataset.package);
    const partSelector = (name) => '[data-antgo-semantic-part="' + CSS.escape(name) + '"]';
    const targets = new Map();
    for (const sample of samples) {
      if (sample.matches("template, form, input[type=hidden]") || sample.childElementCount > 32) continue;
      if (sample.querySelectorAll("*").length > 160 || sample.querySelector("canvas, form, iframe, video")) continue;
      if (getComputedStyle(sample).position === "fixed" || sample.offsetHeight > 340 || sample.offsetHeight === 0) continue;
      for (const name of names) {
        if (name !== "root" && !targets.has(name) && sample.querySelector(partSelector(name)))
          targets.set(name, sample);
      }
    }
    if (!targets.size) return;
    targets.set("root", targets.values().next().value);
    const preview = document.createElement("div");
    preview.className = "docs-part-preview";
    preview.inert = true;
    preview.setAttribute("aria-hidden", "true");
    const controls = new Map();
    function highlight(name) {
      const clone = targets.get(name).cloneNode(true);
      const focus = name === "root" ? clone : clone.querySelector(partSelector(name));
      for (const node of [clone, ...clone.querySelectorAll("*")]) {
        for (const key of node.getAttributeNames()) {
          if (key.startsWith("data-antgo-") || ["id", "for", "name", "form", "autofocus", "href"].includes(key)) node.removeAttribute(key);
        }
      }
      focus.classList.add("docs-part-highlight");
      preview.replaceChildren(clone);
      for (const [key, control] of controls)
        control.setAttribute("aria-pressed", String(key === name));
    }
    for (const row of [...parts.children]) {
      const name = row.querySelector("code").textContent;
      if (!targets.has(name)) continue;
      const button = document.createElement("button");
      button.type = "button";
      button.append(...row.childNodes);
      button.addEventListener("click", () => highlight(name));
      controls.set(name, button);
      row.replaceWith(button);
    }
    const layout = document.createElement("div");
    layout.className = "docs-part-explorer";
    parts.before(layout);
    layout.append(preview, parts);
    highlight("root");
  }

  const parts = document.querySelector(".docs-semantic-parts");
  if (parts) {
    const observe = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      observe.disconnect();
      showParts(parts);
    }, {rootMargin: "500px"});
    observe.observe(parts);
  }

  // These examples replace a whole list at once. Animate its outer height
  // while the form remains free to lay out fields and validation messages.
  for (const region of document.querySelectorAll("#list-load-more, [data-antgo-region][id^='form-list-'][id$='-editor']")) {
    let height = region.offsetHeight;
    let motion;
    const sizes = new ResizeObserver(() => {
      height = region.offsetHeight;
    });
    sizes.observe(region);
    new MutationObserver(() => {
      motion?.cancel();
      motion = undefined;
      if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
      const content = region.firstElementChild;
      if (!content || content.offsetHeight === height) return;
      const start = height;
      const frames = () => {
        // Form.List can receive a validation result while its rows are moving.
        // Use the full message height, not a partially expanded line.
        const errors = content.querySelector("[data-antgo-form-list-errors]:not([hidden])");
        const extra = errors ? Math.max(0, errors.scrollHeight - errors.offsetHeight) : 0;
        return [
          {height: start + "px", overflow: "clip"},
          {height: content.offsetHeight + extra + "px", overflow: "clip"},
        ];
      };
      const current = region.animate(frames(), { duration: 250, easing: "ease-out" });
      motion = current;
      // The first frame can still use the timestamp from before the controls mounted.
      current.pause();
      current.currentTime = 0;
      requestAnimationFrame(() => requestAnimationFrame(() => {
        if (current === motion) current.startTime = document.timeline.currentTime;
      }));
      const target = new ResizeObserver(() => current.effect.setKeyframes(frames()));
      target.observe(content);
      current.onfinish = current.oncancel = () => {
        target.disconnect();
        if (current === motion) motion = undefined;
      };
    }).observe(region, {childList: true});
  }

  const gallery = document.querySelector(".docs-example-gallery:not(.docs-single-column)");
  if (!gallery) return;

  // Keep the upstream order on narrow screens. Full-width cards split column groups.
  const cards = [...gallery.children];
  const desktop = matchMedia("(min-width: 1251px)");
  function arrange() {
    if (!desktop.matches || cards.length < 2) {
      if (gallery.firstElementChild !== cards[0] || gallery.querySelector(".demo-column"))
        gallery.replaceChildren(...cards);
      return;
    }
    const output = [];
    let row = [];
    function flush() {
      if (row.length < 2) {
        output.push(...row);
      } else {
        const columns = [document.createElement("div"), document.createElement("div")];
        for (const column of columns) column.className = "demo-column";
        row.forEach((card, i) => columns[i % 2].append(card));
        output.push(...columns);
      }
      row = [];
    }
    for (const card of cards) {
      if (card.classList.contains("demo-wide")) {
        flush();
        output.push(card);
      } else {
        row.push(card);
      }
    }
    flush();
    gallery.replaceChildren(...output);
  }
  desktop.addEventListener("change", arrange);
  arrange();
})();
