(() => {
  if (!document.querySelector(".masthead")) return;
  const directory = document.querySelector("#directory");
  const search = directory.querySelector("input");
  const results = directory.querySelector(".results");
  const guides = results.querySelector(".guide-links");
  const links = Array.from(results.querySelectorAll("a"));
  const versions = document.querySelector(".versions");
  const menu = document.querySelector(".mobile-menu");
  const nav = document.querySelector("#home-nav");

  if (document.querySelector(".home.dark, .docsite.dark")) {
    for (const link of document.querySelectorAll(
      ".masthead nav a,.actions a,.section-heading a,.caption,.brand,.sidebar a,.breadcrumb a,.doc-pager a,.site-footer a,.catalog-grid a,.mobile-bar a,.guide-next a,#directory a",
    )) {
      const target = new URL(link.href);
      if (target.origin !== location.origin) continue;
      target.searchParams.set("theme", "dark");
      link.href = target.href;
    }
  }
  function toggleMenu(open) {
    menu.setAttribute("aria-expanded", String(open));
    nav.classList.toggle("expanded", open);
    menu.querySelector("use").setAttribute("href", open ? "#site-icon-close" : "#site-icon-menu");
  }

  menu.addEventListener("click", () => toggleMenu(!nav.classList.contains("expanded")));
  document.addEventListener("click", (event) => {
    if (!versions.contains(event.target)) versions.open = false;
    if (!menu.contains(event.target)) toggleMenu(false);
  });

  function filter() {
    const query = search.value.trim().toLowerCase();
    let count = 0;
    for (const link of links) {
      link.hidden =
        (guides.hidden && guides.contains(link)) || !link.textContent.toLowerCase().includes(query);
      if (!link.hidden) count++;
    }
    results.querySelector("[role=status]").hidden = count !== 0;
    results.scrollTop = 0;
  }

  function openDirectory(componentsOnly) {
    versions.open = false;
    toggleMenu(false);
    directory.querySelector("h2").textContent = componentsOnly ? "全部组件" : "搜索文档和组件";
    guides.hidden = componentsOnly;
    search.value = "";
    filter();
    directory.showModal();
    search.focus();
  }

  for (const trigger of document.querySelectorAll("[data-search]")) {
    trigger.addEventListener("click", () => openDirectory(trigger.dataset.search === "components"));
  }
  directory.querySelector("button").addEventListener("click", () => directory.close());
  directory.addEventListener("click", (event) => {
    if (event.target === directory) directory.close();
  });
  search.addEventListener("input", filter);
  directory.addEventListener("keydown", (event) => {
    if (event.isComposing) return;
    const visible = links.filter((link) => !link.hidden);
    if (event.key === "Escape") {
      event.preventDefault();
      directory.close();
    } else if (event.key === "Enter" && event.target === search) {
      event.preventDefault();
      visible[0]?.click();
    } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const index = visible.indexOf(event.target);
      const next = event.key === "ArrowDown" ? index + 1 : index - 1;
      (visible[next] ?? search).focus();
    }
  });

  document.addEventListener("keydown", (event) => {
    if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
      event.preventDefault();
      openDirectory(false);
    } else if (event.key === "Escape" && !directory.open) {
      if (versions.open) versions.querySelector("summary").focus();
      if (nav.classList.contains("expanded")) menu.focus();
      versions.open = false;
      toggleMenu(false);
    }
  });

  const install = document.querySelector(".install");
  if (install) {
    const command = install.querySelector("code");
    const notice = install.querySelector("output");
    let clearNotice;
    install.querySelector("button").addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText(command.textContent);
        notice.textContent = "已复制";
      } catch {
        window.getSelection().selectAllChildren(command);
        notice.textContent = "请手动复制已选中的命令";
      }
      clearTimeout(clearNotice);
      clearNotice = setTimeout(() => {
        notice.textContent = "";
      }, 2200);
    });
  }
})();
