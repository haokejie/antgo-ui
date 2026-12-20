for (const example of document.querySelectorAll(".showcase-tabs")) {
  const input = example.querySelector("input");
  let [size, active, list] = input.value.split("|");
  const ids = list.split(",");
  let next = 4;
  const syncActive = () => {
    const selected = example.querySelectorAll('[role=tab][aria-selected="true"]');
    const item = selected[selected.length - 1]?.closest("[data-node-key]");
    if (item) active = item.dataset.nodeKey;
  };
  const update = () => {
    input.value = [size, active, ids.join(",")].join("|");
    input.dispatchEvent(new Event("input", { bubbles: true }));
  };
  example.querySelector(".showcase-tabs-size")?.addEventListener("change", (event) => {
    syncActive();
    size = event.target.closest("label").textContent.trim().toLowerCase();
    update();
  });
  example.addEventListener("click", (event) => {
    const remove = event.target.closest("[data-antgo-tabs-remove]");
    if (remove) {
      syncActive();
      const index = Number(remove.dataset.antgoTabsRemove);
      if (ids.splice(index, 1)[0] === active) {
        const target = example.hasAttribute("data-previous") ? Math.max(0, index - 1) : index;
        active = ids[Math.min(target, ids.length - 1)] ?? "";
      }
    } else if (event.target.closest("[data-antgo-tabs-add], .showcase-add-tab")) {
      if (ids.length >= 100) return;
      active = String(next++);
      ids.push(active);
    } else return;
    update();
  }, true);
  if (!example.querySelector(".showcase-sort-tabs")) continue;
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  let pending;
  example.addEventListener("click", (event) => {
    if (pending?.isConnected) event.stopPropagation();
  }, true);
  example.addEventListener("pointerdown", (event) => {
    const tab = event.target.closest("[data-antgo-tabs-tab]");
    if (!tab || !event.isPrimary || event.button !== 0 || pending?.isConnected) return;
    const tabs = [...example.querySelectorAll("[data-antgo-tabs-tab]")];
    const from = tabs.indexOf(tab);
    const ink = example.querySelector("[data-antgo-tabs-ink]");
    const selected = tabs.findIndex(node => node.querySelector('[role=tab][aria-selected=true]'));
    const offset = (node, shift, animate) => {
      node.style.transition = animate && !reduced.matches ? "translate 180ms ease" : "none";
      node.style.translate = shift + "px 0";
    };
    const boxes = tabs.map((node) => node.getBoundingClientRect());
    const centers = boxes.map((box) => box.left + box.width / 2);
    let to = from;
    let moving = false;
    const move = (next) => {
      if (next.pointerId !== event.pointerId) return;
      const dx = next.clientX - event.clientX;
      if (!moving && Math.abs(dx) < 10) return;
      if (!moving) {
        syncActive();
        tab.setPointerCapture(event.pointerId);
        moving = true;
      }
      const center = centers[from] + dx;
      to = centers.reduce((best, value, index) =>
        Math.abs(value - center) < Math.abs(centers[best] - center) ? index : best, from);
      tabs.forEach((node, index) => {
        let shift = 0;
        if (index === from) shift = dx;
        else if (index > from && index <= to) shift = boxes[index - 1].left - boxes[index].left;
        else if (index < from && index >= to) shift = boxes[index + 1].left - boxes[index].left;
        offset(node, shift, index !== from);
        if (index === selected) offset(ink, shift, index !== from);
      });
    };
    const finish = (end) => {
      if (end.pointerId !== event.pointerId) return;
      document.removeEventListener("pointermove", move);
      document.removeEventListener("pointerup", finish);
      document.removeEventListener("pointercancel", finish);
      if (!moving) return;
      const clear = () => {
        for (const node of [...tabs, ink]) {
          node.style.removeProperty("transition");
          node.style.removeProperty("translate");
        }
      };
      if (end.type !== "pointerup" || from === to) return clear();

      // 保持松手后的顺序，直到新面板替换旧面板。请求失败时恢复原布局。
      pending = tab;
      const shift = boxes[to].left - boxes[from].left;
      offset(tab, shift, true);
      if (from === selected) offset(ink, shift, true);
      ids.splice(to, 0, ...ids.splice(from, 1));
      const done = () => {
        observer.disconnect();
        document.removeEventListener("antgo:error", rollback);
        pending = undefined;
      };
      const rollback = () => {
        ids.splice(from, 0, ...ids.splice(to, 1));
        clear();
        done();
      };
      const observer = new MutationObserver(() => {
        if (!tab.isConnected) done();
      });
      observer.observe(example.querySelector("[data-antgo-region]"), { childList: true });
      document.addEventListener("antgo:error", rollback);
      update();
    };
    document.addEventListener("pointermove", move);
    document.addEventListener("pointerup", finish);
    document.addEventListener("pointercancel", finish);
  });
}
