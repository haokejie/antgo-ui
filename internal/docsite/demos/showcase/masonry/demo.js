for (const example of document.querySelectorAll(".showcase-masonry")) {
  const input = example.querySelector("input");
  let next = 16;
  example.addEventListener("click", (event) => {
    const ids = input.value.split(",").filter(Boolean);
    const remove = event.target.closest(".showcase-remove");
    if (remove) {
      const index = ids.indexOf(remove.dataset.number);
      if (index === -1) return;
      ids.splice(index, 1);
    } else if (event.target.closest(".showcase-add")) {
      if (ids.length >= 100) return;
      ids.push(String(next++));
    } else return;
    input.value = ids.join(",");
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
}
