// @rc-component/pagination 1.7.0 Pagination/Options. MIT.
// One trusted data program is used by Goja SSR and the browser adapter.
globalThis.AntgoPagination = {
  pages(pageSize, total) { return Math.floor((total - 1) / pageSize) + 1; },
  current(current, pageSize, total) { return Math.max(1, Math.min(current, this.pages(pageSize, total))); },
  initial(props) {
    const pageSize = props.pageSize === undefined ? (props.defaultPageSize === undefined ? 10 : props.defaultPageSize) : props.pageSize;
    const current = props.current === undefined ? (props.defaultCurrent === undefined ? 1 : props.defaultCurrent) : props.current;
    return { current, pageSize, input: this.current(current, pageSize, props.total) };
  },
  plan(props, innerCurrent, pageSize, hidden = {}) {
    // The upstream List caps the visible page by ceil(total / pageSize).
    // Recreate its non-finite result here without sending NaN in JSON.
    const total = props.total,
      page = props.listParent && total === 0 && pageSize === 0 ? Math.ceil(total / pageSize) : innerCurrent,
      current = this.current(page, pageSize, total),
      allPages = this.pages(pageSize, total), buffer = props.showLessItems ? 1 : 2,
      jumpPrev = Math.max(1, current - (props.showLessItems ? 3 : 5)),
      jumpNext = Math.min(allPages, current + (props.showLessItems ? 3 : 5)),
      key = (type, page) => `${type}:${String(page)}`,
      item = (type, page, extra = {}) => ({ key: key(type, page), type, page: String(page), ...extra }),
      result = { current, pageSize, allPages: String(allPages), hidden: !!props.hideOnSinglePage && total <= pageSize,
        hasPrev: current > 1, hasNext: current < allPages, jumpPrev: String(jumpPrev), jumpNext: String(jumpNext),
        range: [total === 0 ? 0 : (current - 1) * pageSize + 1, current * pageSize > total ? total : current * pageSize],
        quick: total > pageSize && !!props.quick, changer: props.showSizeChanger === undefined ? total > props.boundary : props.showSizeChanger,
        calls: [], items: [] };
    if (result.hidden) return result;
    const pages = [];
    if (allPages <= 3 + buffer * 2) {
      if (!allPages) pages.push(item("page", 1, { disabledClass: true }));
      for (let page = 1; page <= allPages; page++) pages.push(item("page", page));
    } else {
      result.calls.push(item("jump-prev", jumpPrev), item("jump-next", jumpNext));
      const prevExists = props.showPrevNextJumpers !== false && !hidden[key("jump-prev", jumpPrev)],
        nextExists = props.showPrevNextJumpers !== false && !hidden[key("jump-next", jumpNext)];
      let left = Math.max(1, current - buffer), right = Math.min(current + buffer, allPages);
      if (current - 1 <= buffer) right = 1 + buffer * 2;
      if (allPages - current <= buffer) left = allPages - buffer * 2;
      const hasPrev = prevExists && current - 1 >= buffer * 2 && current !== 3,
        hasNext = nextExists && allPages - current >= buffer * 2 && current !== allPages - 2;
      if (!props.showLessItems && hasPrev && right !== allPages) left++;
      if (!props.showLessItems && hasNext && left !== 1) right--;
      for (let page = left; page <= right; page++) pages.push(item("page", page));
      if (hasPrev) { if (pages[0]) pages[0].afterJump = true; pages.unshift(item("jump-prev", jumpPrev)); }
      if (hasNext) { if (pages.length) pages[pages.length - 1].beforeJump = true; pages.push(item("jump-next", jumpNext)); }
      if (left !== 1) pages.unshift(item("page", 1));
      if (right !== allPages) pages.push(item("page", allPages));
    }
    const prev = item("prev", current - 1 > 0 ? current - 1 : 0, { disabled: !result.hasPrev || !allPages });
    const next = item("next", current + 1 < allPages ? current + 1 : allPages, { disabled: props.simple ? !result.hasNext : !result.hasNext || !allPages });
    prev.tabIndex = prev.disabled ? null : 0;
    next.tabIndex = props.simple ? (result.hasPrev ? 0 : null) : (next.disabled ? null : 0);
    const controls = [prev, ...(!props.simple ? pages : []), next];
    for (const entry of [...controls, ...result.calls]) {
      entry.active = entry.type === "page" && !entry.disabledClass && Number(entry.page) === current;
      entry.controlDisabled = !!(props.disabled || entry.disabled || entry.disabledClass);
      entry.tabIndex = entry.controlDisabled || entry.tabIndex === null ? -1 : 0;
    }
    result.calls.push(prev, next, ...(!props.simple ? pages.filter((entry) => entry.type === "page") : []));
    result.items = controls.filter((entry) => !hidden[entry.key]);
    return result;
  },
  valid(page, current, total) {
    const integer = (n) => { const value = Number(n); return !Number.isNaN(value) && Number.isFinite(value) && Math.floor(value) === value; };
    return integer(page) && page !== current && integer(total) && total > 0;
  },
  change(props, innerCurrent, pageSize, input, page) {
    const current = this.current(innerCurrent, pageSize, props.total);
    if (!this.valid(page, current, props.total) || props.disabled) return { accepted: false, current: innerCurrent, input, result: current };
    const allPages = this.pages(pageSize, props.total);
    let next = page;
    if (page > allPages) next = allPages; else if (page < 1) next = 1;
    return { accepted: true, current: next, input: next, result: next };
  },
  resize(props, innerCurrent, pageSize, nextSize) {
    const current = this.current(innerCurrent, pageSize, props.total), max = this.pages(nextSize, props.total),
      preserved = Math.floor((current - 1) * pageSize / nextSize) + 1,
      recommendPage = max === 0 ? 1 : Math.min(preserved, max),
      next = current > max && max !== 0 ? max : current;
    return { current: next, pageSize: nextSize, input: next, events: [{ type: "size", current, pageSize: nextSize }, { type: "change", current: next, pageSize: nextSize, recommendPage }] };
  },
  input(value, previous, pageSize, total) {
    const allPages = this.pages(pageSize, total);
    if (value === "") return value;
    if (Number.isNaN(Number(value))) return previous;
    if (value >= allPages) return allPages;
    return Number(value);
  },
  options(options, pageSize) {
    const result = options === undefined ? [10, 20, 50, 100] : options;
    if (result.some((option) => option.toString() === pageSize.toString())) return result;
    return result.concat([pageSize]).sort((a, b) => (Number.isNaN(Number(a)) ? 0 : Number(a)) - (Number.isNaN(Number(b)) ? 0 : Number(b)));
  },
  numberOptions(options) { return options.map(Number); },
};
