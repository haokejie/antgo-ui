(() => {
  const canvas = document.querySelector(".docs-home-wave");
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const tau = Math.PI * 2;
  const period = 16000;
  let width = 0,
    previous = null,
    frame = 0,
    phase = 0,
    dragging = null,
    visible = false;

  // Each pair of y profiles bounds a ribbon. Their crossings twist the threads.
  const xx = [-120, 0, 165, 334, 510, 681, 825, 970, 1088, 1195, 1288, 1384, 1480, 1564, 1680];
  const bands = [
    {
      count: 36,
      alpha: 0.47,
      a: [941, 866, 764, 784, 840, 835, 756, 630, 526, 424, 248, 94, 33, 9, -12],
      b: [861, 902, 881, 809, 837, 899, 903, 832, 687, 401, 295, 248, 220, 205, 198],
    },
    {
      count: 25,
      alpha: 0.44,
      a: [918, 880, 823, 801, 838, 865, 822, 740, 620, 455, 379, 339, 344, 410, 573],
      b: [868, 891, 894, 842, 814, 863, 889, 871, 793, 603, 470, 369, 295, 235, 193],
    },
    {
      count: 18,
      alpha: 0.35,
      a: [904, 874, 845, 796, 827, 887, 907, 858, 774, 677, 572, 437, 374, 399, 464],
      b: [928, 883, 800, 807, 843, 872, 860, 834, 791, 725, 646, 518, 472, 509, 598],
    },
  ];
  const x = new Float64Array(xx.length),
    y = new Float64Array(xx.length);
  const slopes = new Float64Array(xx.length);
  function draw() {
    if (!width || !canvas.height) return;
    ctx.clearRect(0, 0, 1564, 940);

    bands.forEach((band, k) => {
      const n = Math.round(band.count * Math.min(1, Math.max(0.58, width / 690)));
      for (let j = 0; j < n; j++) {
        const f = j / (n - 1);
        const u = f + 0.115 * Math.sin(f * Math.PI) * Math.sin(phase - 3.6 * f + 1.2 * k);
        const mid = 4 * u * (1 - u);
        for (let i = 0; i < xx.length; i++) {
          const q = xx[i] / 1564;
          const a = phase - 7.4 * q + 0.67 * k + 1.18 * u;
          x[i] = xx[i] + (15 + q * 21) * Math.sin(a + 0.8) + mid * 14 * Math.cos(2 * phase - 5 * q);
          y[i] =
            band.a[i] +
            u * (band.b[i] - band.a[i]) +
            (21 + 6 * q) * Math.sin(a) +
            (9 + 6 * q) * Math.sin(2 * phase - 12 * q + 2.5 * u + 0.85 * k) +
            mid * (10 + q * 12) * Math.cos(8 * q - phase + 1.7 * k);
        }
        for (let i = 1; i < x.length - 1; i++) {
          slopes[i] = (y[i + 1] - y[i - 1]) / (x[i + 1] - x[i - 1]);
        }
        slopes[0] = (y[1] - y[0]) / (x[1] - x[0]);
        const last = x.length - 1;
        slopes[last] = (y[last] - y[last - 1]) / (x[last] - x[last - 1]);
        ctx.beginPath();
        ctx.moveTo(x[0], y[0]);
        for (let i = 1; i < x.length; i++) {
          const d = (x[i] - x[i - 1]) / 3;
          ctx.bezierCurveTo(
            x[i - 1] + d,
            y[i - 1] + slopes[i - 1] * d,
            x[i] - d,
            y[i] - slopes[i] * d,
            x[i],
            y[i],
          );
        }
        ctx.globalAlpha = band.alpha * (0.83 + 0.17 * Math.cos(phase - 5 * f + k));
        ctx.stroke();
      }
    });
  }
  function tick(now) {
    if (previous !== null) phase = (phase + (tau * (now - previous)) / period) % tau;
    previous = now;
    draw();
    frame = requestAnimationFrame(tick);
  }

  function sync() {
    cancelAnimationFrame(frame);
    previous = null;
    if (visible && dragging === null && !document.hidden && !reduced.matches) {
      frame = requestAnimationFrame(tick);
    }
  }
  // Keep the last wave frame while a continuous control is tracking the pointer.
  window.addEventListener("pointerdown", (event) => {
    if (!event.isPrimary || event.button !== 0 || !(event.target instanceof Element)) return;
    if (!event.target.closest('[data-antgo-colorpicker-palette], [data-antgo-component="slider"]')) return;
    dragging = event.pointerId;
    sync();
  }, true);
  function resume(event) {
    if (dragging === null || (event.type !== "blur" && event.pointerId !== dragging)) return;
    dragging = null;
    sync();
  }
  window.addEventListener("pointerup", resume, true);
  window.addEventListener("pointercancel", resume, true);
  window.addEventListener("blur", resume);
  new ResizeObserver(([entry]) => {
    width = entry.contentRect.width;
    if (!width || !entry.contentRect.height) return;
    const dpr = Math.min(2, window.devicePixelRatio);
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(entry.contentRect.height * dpr);
    const ink = ctx.createLinearGradient(0, 0, 1564, 0);
    ink.addColorStop(0, "#6cbcff");
    ink.addColorStop(0.23, "#348fff");
    ink.addColorStop(0.48, "#076bff");
    ink.addColorStop(0.68, "#065cf6");
    ink.addColorStop(0.84, "#177aff");
    ink.addColorStop(1, "#54abff");
    ctx.setTransform(canvas.width / 1564, 0, 0, canvas.height / 940, 0, 0);
    ctx.strokeStyle = ink;
    ctx.lineWidth = Math.max(1.08, (0.61 * 1564) / width);
    draw();
  }).observe(canvas);
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    sync();
  }).observe(canvas);
  reduced.addEventListener("change", sync);
  document.addEventListener("visibilitychange", sync);
})();
