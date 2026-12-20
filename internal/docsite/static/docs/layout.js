(() => {
  const root = document.querySelector(".docs-site");
  if (!root) return;
  const main = root.querySelector("#main");
  const outline = root.querySelector("#docs-outline nav");
  const sidebar = root.querySelector("#docs-side");
  const active = sidebar.querySelector(".docs-active");
  const feedback = root.querySelector(".docs-feedback");
  const goTop = root.querySelector(".docs-back-top");
  const panelButtons = [...root.querySelectorAll(".docs-mobile-bar [aria-controls]")];
  const headings = [
    ...main.querySelectorAll(
      ":scope > h2, :scope > h3, .docs-catalog-group > h2, .docs-coverage-heading > h2",
    ),
  ];
  const sections = [];

  function create(tag, className, text) {
    const element = document.createElement(tag);
    element.className = className;
    if (text) element.textContent = text;
    return element;
  }

  function icon(name) {
    const ns = "http://www.w3.org/2000/svg";
    const node = document.createElementNS(ns, "svg");
    const glyph = document.createElementNS(ns, "use");
    glyph.setAttribute("href", "#site-icon-" + name);
    node.setAttribute("aria-hidden", "true");
    node.setAttribute("class", "docs-icon docs-" + name + "-icon");
    node.append(glyph);
    return node;
  }

  for (const notice of main.querySelectorAll(":scope > .docs-notice")) notice.prepend(icon("info"));

  function orientSidebar() {
    if (!active || !sidebar.clientHeight) return;
    const offset = active.offsetTop - sidebar.clientHeight / 2;
    if (active.offsetTop + active.offsetHeight > sidebar.clientHeight) sidebar.scrollTop = offset;
  }

  function setPanel(trigger) {
    for (const button of panelButtons) {
      const panel = document.getElementById(button.getAttribute("aria-controls"));
      panel.classList.toggle("docs-open-panel", trigger === button);
      button.setAttribute("aria-expanded", String(trigger === button));
      if (trigger === button) {
        if (panel === sidebar) orientSidebar();
        (panel.querySelector(".docs-active, [aria-current]") ?? panel.querySelector("a"))?.focus({
          preventScroll: true,
        });
      }
    }
  }

  for (const button of panelButtons) {
    button.addEventListener("click", () =>
      setPanel(button.getAttribute("aria-expanded") === "true" ? null : button),
    );
  }
  document.addEventListener("click", (event) => {
    if (!root.querySelector(".docs-open-panel")) return;
    if (!event.target.closest(".docs-mobile-bar, .docs-open-panel") || event.target.closest(".docs-open-panel a"))
      setPanel(null);
  });
  document.addEventListener("keydown", (event) => {
    const open = panelButtons.find((button) => button.getAttribute("aria-expanded") === "true");
    if (event.key === "Escape" && open) {
      setPanel(null);
      open.focus();
    }
  });
  matchMedia("(max-width: 820px)").addEventListener("change", () => setPanel(null));
  orientSidebar();

  // Only article headings are anchors. Headings inside examples belong to the demo.
  for (const heading of headings) {
    const label = heading.dataset.outline ?? (heading.closest(".docs-catalog-group")
      ? heading.firstChild.textContent.trim()
      : heading.textContent.trim());
    if (!heading.id) {
      const slug =
        "doc-" +
        label
          .toLowerCase()
          .replace(/[^\p{L}\d]+/gu, "-")
          .replace(/-$/, "");
      let id = slug;
      for (let i = 2; document.getElementById(id); i++) id = slug + "-" + i;
      heading.id = id;
    }
    const link = create("a", heading.tagName === "H3" ? "docs-subsection" : "", label);
    link.href = "#" + encodeURIComponent(heading.id);
    outline.append(link);
    const anchor = create("a", "docs-section-link");
    anchor.href = link.href;
    anchor.title = "链接到本节";
    anchor.setAttribute("aria-label", "链接到本节 · " + label);
    anchor.append(icon("link"));
    heading.append(anchor);
    sections.push({ heading, link });
  }
  if (!sections.length) {
    outline.parentElement.hidden = true;
    panelButtons[1].hidden = true;
  }

  let current;
  function trackScroll() {
    const visible = sections.filter((item) => !item.link.hidden);
    let next = visible[0];
    for (const item of visible) {
      if (item.heading.getBoundingClientRect().top > 125) break;
      next = item;
    }
    if (
      window.scrollY > 0 &&
      window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 2
    )
      next = visible.at(-1);
    if (current !== next) {
      current?.link.removeAttribute("aria-current");
      next?.link.setAttribute("aria-current", "location");
      current = next;
    }
    goTop.hidden = window.scrollY < 550;
  }

  let noticeTimeout;
  function notify(text) {
    clearTimeout(noticeTimeout);
    feedback.textContent = text;
    noticeTimeout = setTimeout(() => {
      feedback.textContent = "";
    }, 1800);
  }

  root.addEventListener("click", async (event) => {
    const button = event.target.closest("[data-copy],[data-copy-anchor],.docs-copy-code");
    if (!button) return;
    let text = button.dataset.copy;
    if (button.classList.contains("docs-copy-code"))
      text = button.closest(".docs-code-block").querySelector("code").textContent;
    if (button.dataset.copyAnchor) {
      const target = new URL(location.href);
      target.hash = button.dataset.copyAnchor;
      text = target.href;
    }
    try {
      await navigator.clipboard.writeText(text);
      const status = button.closest("dialog")?.querySelector("[role=status]");
      if (status) status.textContent = "已复制";
      else notify("已复制");
    } catch {
      window.prompt("请手动复制", text);
    }
  });

  // Highlight only text nodes from the documentation, never parse examples as HTML.
  function highlight(code) {
    const pattern =
      /\/\/[^\n]*|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|\b(?:var|package|func|import|type|struct|map|const|for|range|return|go|if|else|nil|true|false|switch|case|defer|templ)\b|\b[A-Z]\w*\b/g;
    const text = code.textContent;
    const fragment = document.createDocumentFragment();
    let start = 0;
    for (const match of text.matchAll(pattern)) {
      const word = match[0];
      let kind = "key";
      if (word.startsWith("/")) kind = "comment";
      else if (/^["']/.test(word)) kind = "str";
      else if (/^[A-Z]/.test(word)) kind = "type";
      fragment.append(text.slice(start, match.index), create("span", "docs-syntax-" + kind, word));
      start = match.index + word.length;
    }
    fragment.append(text.slice(start));
    code.replaceChildren(fragment);
  }

  for (const code of main.querySelectorAll(":scope > pre > code, .docs-first-button > pre > code, .docs-example-assets > pre > code")) {
    const pre = code.parentElement;
    const shell = /^go (get|run|mod|install) /.test(code.textContent);
    const box = create("div", shell ? "docs-code-block docs-shell" : "docs-code-block");
    const copy = create("button", "docs-tool docs-copy-code");
    copy.type = "button";
    copy.title = "复制代码";
    copy.setAttribute("aria-label", "复制代码");
    copy.append(icon("copy"));
    pre.before(box);
    if (shell) {
      box.append(copy);
    } else {
      const bar = create("div", "docs-code-bar");
      const language = code.dataset.language ?? (/\btempl \w+\(/.test(code.textContent) ? "templ" : "Go");
      bar.append(create("span", "", language), copy);
      box.append(bar);
      highlight(code);
    }
    box.append(pre);
  }
  const examples = main.querySelector("#examples");
  if (examples) {
    const exampleIndex = headings.indexOf(examples);
    const cards = main.querySelectorAll(".demo-grid > .demo-card[id]");
    if (cards.length > 1) {
      const index = create("details", "demo-index");
      index.append(create("summary", "", cards.length + " 个示例"));
      for (const card of cards) {
        const item = create("a", "", card.querySelector(".demo-description h3").textContent);
        item.href = "#" + encodeURIComponent(card.id);
        index.append(item);
      }
      sections[exampleIndex].link.after(index);
    }
    const usage = headings[exampleIndex + 1];
    const toggles = [...main.querySelectorAll(".demo-code-toggle")];
    if (toggles.length) {
      const all = create("button", "docs-tool");
      all.type = "button";
      const label = create("span", "", "展开全部代码");
      all.append(icon("code"), label);
      if (toggles.length > 1) examples.append(all);

      function expand(toggle, open) {
        const panel = document.getElementById(toggle.getAttribute("aria-controls"));
        if (open && !panel.dataset.highlighted) {
          for (const code of panel.querySelectorAll("code")) highlight(code);
          panel.dataset.highlighted = "true";
        }
        panel.hidden = !open;
        toggle.setAttribute("aria-expanded", String(open));
        toggle.querySelector("span").textContent = open ? "收起代码" : "展开代码";
      }
      const isOpen = (toggle) => toggle.getAttribute("aria-expanded") === "true";
      function syncLabel() {
        label.textContent = toggles.every(isOpen) ? "收起全部代码" : "展开全部代码";
      }
      for (const toggle of toggles) {
        toggle.addEventListener("click", () => {
          expand(toggle, !isOpen(toggle));
          syncLabel();
        });
      }
      all.addEventListener("click", () => {
        const open = !toggles.every(isOpen);
        for (const toggle of toggles) expand(toggle, open);
        syncLabel();
      });
    } else if (usage) {
      const jump = create("a", "docs-tool");
      jump.append(icon("code"), "查看用法");
      jump.href = "#" + encodeURIComponent(usage.id);
      examples.append(jump);
    }
  }
  for (const heading of main.querySelectorAll(".docs-api-heading")) {
    const input = heading.querySelector("input");
    const count = heading.querySelector("small");
    const table = document.getElementById(input.getAttribute("aria-controls"));
    const rows = [...table.tBodies[0].rows];
    const empty = table.nextElementSibling;
    const filter = () => {
      const query = input.value.trim().toLowerCase();
      let matches = 0;
      for (const row of rows) {
        row.hidden = !row.textContent.toLowerCase().includes(query);
        if (!row.hidden) matches++;
      }
      count.textContent = query ? matches + " / " + rows.length : rows.length;
      empty.hidden = matches > 0;
    };
    input.addEventListener("input", filter);
    filter();
  }

  const catalog = main.querySelector(".docs-catalog-bar");
  if (catalog) {
    const input = catalog.querySelector("input");
    const output = catalog.querySelector("output");
    input.addEventListener("input", () => {
      const query = input.value.trim().toLowerCase();
      let total = 0;
      for (const { heading, link } of sections) {
        const group = heading.closest(".docs-catalog-group");
        if (!group) continue;
        let count = 0;
        for (const card of group.querySelectorAll(".docs-catalog-grid a")) {
          card.hidden = !card.textContent.toLowerCase().includes(query);
          if (!card.hidden) count++;
        }
        heading.querySelector("small").textContent = count;
        link.hidden = count === 0;
        group.hidden = count === 0;
        total += count;
      }
      output.textContent = query ? "找到 " + total + " 个组件" : "";
      main.querySelector(".docs-no-results").hidden = total !== 0;
      trackScroll();
    });
  }

  const filters = main.querySelector(".docs-coverage-filters");
  if (filters) {
    const filter = () => {
      const query = filters.querySelector("input").value.trim().toLowerCase();
      const status = filters.querySelector("select").value;
      let count = 0;
      for (const row of main.querySelectorAll(".docs-coverage-table tbody tr")) {
        const name = row.cells[0].textContent + " " + row.cells[1].textContent;
        row.hidden =
          (status !== "" && status !== row.dataset.status) || !name.toLowerCase().includes(query);
        if (!row.hidden) count++;
      }
      filters.querySelector("output").textContent = "共 " + count + " 项";
      main.querySelector(".docs-no-results").hidden = count !== 0;
    };
    filters.addEventListener("input", filter);
    filter();
  }

  goTop.addEventListener("click", () => window.scrollTo({ top: 0 }));
  window.addEventListener("scroll", trackScroll, { passive: true });
  if (location.hash) {
    const section = sections.find((item) => item.link.hash === location.hash);
    section?.heading.scrollIntoView();
  }
  trackScroll();
})();
