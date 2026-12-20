(() => {
  const root = document.querySelector(".docs-icon-explorer");
  if (!root) return;
  const search = root.querySelector("input[type=search]");
  const styles = root.querySelector(".docs-icon-styles");
  const toggle = root.querySelector(".docs-icon-preview-toggle");
  const hint = root.querySelector(".docs-icon-hint");
  const empty = root.querySelector(".docs-icon-empty");
  const normalize = (value) => value.toLowerCase().replace(/[\s_-]/g, "");
  const groups = [...root.querySelectorAll(".docs-icon-category")].map((group) => ({
    group,
    count: group.querySelector("small"),
    title: group.querySelector("h3").firstChild.textContent,
    items: [...group.querySelectorAll("button")].map((button) => ({
      button,
      terms: normalize(button.title + " " + button.dataset.tags),
    })),
  }));
  let style = "";
  let preview = false;
  function filter() {
    const key = normalize(search.value);
    let total = 0;
    for (const { group, count, items, title } of groups) {
      let visible = 0;
      for (const { button, terms } of items) {
        const hide = (style !== "" && style !== button.dataset.style) ||
          !(terms.includes(key) || title.includes(key));
        if (button.hidden !== hide) button.hidden = hide;
        if (!hide) visible++;
      }
      count.textContent = visible;
      group.hidden = visible === 0;
      total += visible;
    }
    empty.hidden = total > 0;
    hint.hidden = !preview && !key && !style;
    hint.textContent = `${total} 个图标 · 点击${preview ? "预览并调整图标" : "复制 Go 代码"}`;
    if (root.getBoundingClientRect().top < root.querySelector(".docs-icon-toolbar").getBoundingClientRect().top) {
      document.getElementById("list-of-icons").scrollIntoView();
    }
  }
  function selectStyle(value) {
    style = value;
    for (const choice of styles.children) choice.setAttribute("aria-pressed", choice.dataset.style === style);
    filter();
  }
  styles.addEventListener("click", (event) => {
    const choice = event.target.closest("button");
    if (choice) selectStyle(choice.dataset.style);
  });
  search.addEventListener("input", filter);
  empty.querySelector("button").addEventListener("click", () => {
    search.value = "";
    selectStyle("");
    search.focus();
  });
  toggle.addEventListener("click", () => {
    preview = !preview;
    toggle.setAttribute("aria-pressed", preview);
    filter();
  });

  const dialog = root.querySelector("dialog");
  const form = dialog.querySelector("form");
  const sample = dialog.querySelector(".docs-icon-sample");
  const copy = dialog.querySelector("[data-copy]");
  const feedback = dialog.querySelector("[role=status]");
  const name = dialog.querySelector("strong");
  const { size, rotate, spin, color, secondary } = form.elements;
  function update() {
    const icon = sample.firstElementChild;
    const svg = icon.querySelector("svg");
    size.nextElementSibling.value = size.value + "px";
    rotate.nextElementSibling.value = rotate.value + "°";
    icon.style.fontSize = size.value + "px";
    icon.toggleAttribute("data-antgo-icon-spin", spin.checked);
    svg.style.transform = `rotate(${rotate.value}deg)`;
    const props = ["Size: " + size.value];
    if (!secondary.disabled) {
      for (const path of svg.querySelectorAll("[data-tone]")) {
        path.setAttribute("fill", form.elements[path.dataset.tone].value);
      }
      props.push(`TwoToneColor: "${color.value}"`, `SecondaryColor: "${secondary.value}"`);
    } else {
      icon.style.color = color.value;
      props.push(`Color: "${color.value}"`);
    }
    if (Number(rotate.value)) props.push("Rotate: " + rotate.value);
    if (spin.checked && !spin.disabled) props.push("Spin: true");
    const code = `icons.${name.textContent}(icons.Props{${props.join(", ")}})`;
    copy.dataset.copy = code;
    dialog.querySelector(".docs-icon-call").textContent = code;
    feedback.textContent = "";
  }
  form.addEventListener("input", update);
  root.addEventListener("click", (event) => {
    const button = event.target.closest(".docs-icon-grid button");
    if (!button || !preview) return;
    event.stopPropagation();
    form.reset();
    name.textContent = button.title;
    const icon = button.querySelector("[data-antgo-icon]").cloneNode(true);
    spin.disabled = spin.checked = icon.hasAttribute("data-antgo-icon-spin");
    secondary.disabled = secondary.parentElement.hidden = button.dataset.style !== "TwoTone";
    for (const path of icon.querySelectorAll("path[fill]")) {
      path.dataset.tone = path.getAttribute("fill") === "#1677ff" ? "color" : "secondary";
    }
    sample.replaceChildren(icon);
    update();
    dialog.showModal();
  });
})();
