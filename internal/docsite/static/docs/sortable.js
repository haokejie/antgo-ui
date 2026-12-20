// Keep native drag handles and move the original nodes so inputs and listeners survive a sort.
(() => {
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const moves = new WeakMap();

  function reorder(groups) {
    const nodes = reduced.matches ? [] : groups.flatMap(([from]) => [...from.parentElement.children]);
    const before = nodes.map(node => node.getBoundingClientRect());
    for (const node of nodes) moves.get(node)?.cancel();
    for (const [from, to] of groups) {
      if (from.hasAttribute("data-antgo-upload-uid")) {
        // Upload repaints during progress and after removal. Its bound file
        // list owns the order, so only send the permutation to the model.
        const rows = [...from.parentElement.querySelectorAll(":scope > [data-antgo-upload-uid]")];
        if (rows.some(row => row.className.includes("-leave"))) return;
        const order = rows.map((_, i) => i);
        order.splice(rows.indexOf(to), 0, ...order.splice(rows.indexOf(from), 1));
        const input = document.getElementById("upload-sort-order");
        input.value = order.join(",");
        input.dispatchEvent(new Event("input", { bubbles: true }));
      } else if (from.compareDocumentPosition(to) & Node.DOCUMENT_POSITION_FOLLOWING) {
        to.after(from);
      } else {
        to.before(from);
      }
    }
    animate(nodes, before);
  }

  function animate(nodes, before) {
    const after = nodes.map(node => node.getBoundingClientRect());
    nodes.forEach((node, index) => {
      const dx = before[index].left - after[index].left;
      const dy = before[index].top - after[index].top;
      if (!dx && !dy) return;
      const motion = node.animate(
        [{ translate: dx + "px " + dy + "px" }, { translate: "0px 0px" }],
        { duration: 200, easing: "cubic-bezier(.215,.61,.355,1)" },
      );
      moves.set(node, motion);
    });
  }

  // Form.List.Move replaces the form. Match the new fields by key, including
  // rows with duplicate values, without moving controls out of their form.
  function moveField(source, target) {
    const region = source.closest("[data-antgo-region]");
    const button = source.querySelector('[data-move-to="' + target.dataset.memberIndex + '"]');
    if (!button || button.disabled) return;
    if (!reduced.matches) {
      const origin = region.getBoundingClientRect().top;
      const start = new Map([...region.querySelectorAll(".demo-form-member")].map(row =>
        [row.dataset.memberKey, row.getBoundingClientRect().top - origin]));
      const observer = new MutationObserver(() => {
        if (source.isConnected) return;
        done();
        const rows = [...region.querySelectorAll(".demo-form-member")].filter(row => start.has(row.dataset.memberKey));
        const top = region.getBoundingClientRect().top;
        animate(rows, rows.map(row => ({
          top: top + start.get(row.dataset.memberKey), left: row.getBoundingClientRect().left,
        })));
      });
      const done = () => {
        observer.disconnect();
        document.removeEventListener("antgo:error", done);
      };
      observer.observe(region, {childList: true});
      document.addEventListener("antgo:error", done);
    }
    button.click();
  }

  const item = ".demo-list-sortable, .demo-listy-sortable, .demo-tag-sortable, .demo-form-member, .demo-upload-sort [data-antgo-upload-uid]";
  function row(target) {
    const node = target.closest(item);
    if (!node) return;
    if (node.matches(".demo-listy-sortable")) return node.parentElement;
    return node.closest("[data-antgo-list-column]") ?? node;
  }

  for (const stage of document.querySelectorAll(".demo-grid")) {
    let source;
    let kind;
    const destination = target => {
      if (!source) return;
      const next = kind ? target.closest(kind) : row(target);
      if (next && next !== source && next.parentElement === source.parentElement) return next;
    };
    stage.addEventListener("dragstart", event => {
      const handle = event.target.closest('[draggable="true"]');
      if (!handle || handle.tagName === "A" || event.target.closest("a, img")) return;
      kind = handle.dataset.tableDrag;
      source = kind ? handle.closest(kind) : row(handle);
      if (!source) return;
      event.dataTransfer.effectAllowed = "move";
      event.dataTransfer.setData("text/plain", source.textContent);
    });
    stage.addEventListener("dragend", () => { source = undefined; });
    stage.addEventListener("dragover", event => {
      if (destination(event.target)) event.preventDefault();
    });
    stage.addEventListener("drop", event => {
      const target = destination(event.target);
      if (!target) return;
      event.preventDefault();
      if (source.matches(".demo-form-member")) {
        moveField(source, target);
      } else if (kind === "th") {
        const from = source.cellIndex;
        const to = target.cellIndex;
        const rows = [...source.closest("table").rows];
        reorder(rows.filter(tr => tr.cells[from] && tr.cells[to]).map(tr => [tr.cells[from], tr.cells[to]]));
      } else {
        reorder([[source, target]]);
      }
      source = undefined;
    });
  }
})();
