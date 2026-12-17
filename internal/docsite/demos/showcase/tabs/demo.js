function mountEditableTabs(example) {
  if (example.dataset.mounted) return;
  example.dataset.mounted = "yes";
  const input = example.querySelector("input");
  let next = Math.max(3, ...input.value.split(",").map(Number)) + 1;
  const update = (ids) => {
    input.value = ids.join(",");
    input.dispatchEvent(new Event("input", { bubbles: true }));
  };
  example.addEventListener("click", (event) => {
    const ids = input.value.split(",").filter(Boolean);
    const remove = event.target.closest("[data-antgo-tabs-remove]");
    if (remove) {
      ids.splice(Number(remove.dataset.antgoTabsRemove), 1);
    } else if (event.target.closest("[data-antgo-tabs-add], .showcase-add-tab")) {
      if (ids.length >= 100) return;
      ids.push(String(next++));
    } else return;
    update(ids);
  }, true);
  example.addEventListener("pointerdown", (event) => {
    const tab = event.target.closest(".showcase-sort-tabs [data-antgo-tabs-tab]");
    if (!tab || event.button !== 0) return;
    const from = Number(tab.dataset.antgoTabsTab);
    const reorder = (end) => {
      const toTab = end.target.closest("[data-antgo-tabs-tab]");
      if (!toTab || !example.contains(toTab)) return;
      const to = Number(toTab.dataset.antgoTabsTab);
      if (from === to) return;
      const ids = input.value.split(",");
      ids.splice(to, 0, ...ids.splice(from, 1));
      update(ids);
    };
    document.addEventListener("pointerup", reorder, { once: true });
    document.addEventListener("pointercancel", () => {
      document.removeEventListener("pointerup", reorder);
    }, { once: true });
  });
}

for (const example of document.querySelectorAll(".showcase-tabs")) mountEditableTabs(example);
const sizePreview = document.getElementById("tabs-size");
if (sizePreview) {
  const observer = new MutationObserver(() => {
    for (const example of sizePreview.querySelectorAll(".showcase-tabs")) mountEditableTabs(example);
  });
  observer.observe(sizePreview, { childList: true });
}
