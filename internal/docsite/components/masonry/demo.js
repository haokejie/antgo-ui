for (const example of document.querySelectorAll(".demo-masonry")) {
  const input = example.querySelector("input");
  const region = example.querySelector("#masonry-list");
  let next = 16;

  // 先让浏览器应用恢复的高度，再让添加按钮随下一次布局平滑移动。
  new MutationObserver(() => {
    const list = region.querySelector("#masonry-dynamic");
    list.getBoundingClientRect();
    list.dataset.layoutReady = "";
  }).observe(region, { childList: true });

  example.addEventListener("click", (event) => {
    const remove = event.target.closest(".demo-masonry-remove");
    if (!remove && !event.target.closest(".demo-masonry-add")) return;
    const items = new Map(input.value.split(",").filter(Boolean).map(entry => entry.split(":")));
    if (remove) {
      if (!items.delete(remove.dataset.number)) return;
    } else {
      if (items.size >= 100) return;
      items.set(String(next++), undefined);
    }
    for (const { dataset } of region.querySelectorAll(".demo-masonry-remove")) {
      if (items.has(dataset.number)) items.set(dataset.number, dataset.column);
    }
    input.value = Array.from(items, ([id, column]) => column === undefined ? id : id + ":" + column).join(",");
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
}
