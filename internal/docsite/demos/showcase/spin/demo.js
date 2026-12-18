(() => {
  // 本地模拟任务进度，没有轮询请求。切换到 Auto 后由 Spin 自己估算进度。
  function write(input, value) {
    input.value = String(value);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  }
  const input = document.getElementById("spin-cycle-percent");
  const cycle = input?.closest('[data-antgo-component="stateview"]');
  if (cycle) {
    let timer, value = -50, visible = false;
    function sync() {
      clearInterval(timer);
      if (cycle.hidden) value = -50;
      if (cycle.hidden || !visible || document.hidden) return;
      timer = setInterval(() => {
        value = value >= 150 ? -50 : value + 5;
        write(input, value);
      }, 100);
    }
    new MutationObserver(sync).observe(cycle, { attributeFilter: ["hidden"] });
    new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      sync();
    }).observe(cycle);
    document.addEventListener("visibilitychange", sync);
  }

  const show = document.getElementById("spin-show-fullscreen");
  if (!show) return;
  const percent = document.getElementById("spin-fullscreen-percent");
  const active = document.getElementById("spin-fullscreen-active");
  let timer;
  show.addEventListener("click", () => {
    clearInterval(timer);
    let value = -10;
    timer = setInterval(() => {
      value += 5;
      if (value <= 120) {
        write(percent, value);
        return;
      }
      clearInterval(timer);
      active.checked = false;
      active.dispatchEvent(new Event("input", { bubbles: true }));
      write(percent, 0);
    }, 100);
  });
})();
