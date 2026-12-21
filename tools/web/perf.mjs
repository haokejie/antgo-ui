import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { once } from "node:events";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";

const root = fileURLToPath(new URL("../..", import.meta.url));
const dir = mkdtempSync(join(tmpdir(), "antgo-perf-"));
const cycles = 100;
const pages = [
  "static",
  "buttons",
  "fields",
  "table",
  "themes",
  "lifecycle",
  "drag",
  "dashboard",
  "pickers-1",
  "pickers-10",
  "pickers-100",
  "transfer-10",
  "transfer-100",
  "transfer-1000",
];
let server;
let browser;

async function serve() {
  const bin = join(dir, "server");
  execFileSync("go", ["build", "-o", bin, "./tools/perf"], { cwd: root, stdio: "inherit" });
  server = spawn(bin, [], { cwd: root, stdio: ["ignore", "pipe", "inherit"] });
  const [data] = await Promise.race([
    once(server.stdout, "data"),
    once(server, "exit").then((code) => {
      throw Error(`fixture exited ${code}`);
    }),
  ]);
  return data.toString().trim();
}

async function memory(page) {
  const session = await page.context().newCDPSession(page);
  await session.send("HeapProfiler.collectGarbage");
  const { usedSize } = await session.send("Runtime.getHeapUsage");
  const { nodes, jsEventListeners } = await session.send("Memory.getDOMCounters");
  await session.detach();
  return { heapKB: Math.round(usedSize / 1024), nodes, listeners: jsEventListeners };
}

async function exercise(page, count) {
  await page.evaluate(async (count) => {
    const next = () => new Promise((resolve) => requestAnimationFrame(resolve));
    for (let i = 0; i < count; i++) {
      document.getElementById("show").click();
      for (let frame = 0; !document.getElementById("hide") && frame < 60; frame++) await next();
      document.getElementById("hide").click();
      for (let frame = 0; document.getElementById("hide") && frame < 60; frame++) await next();
      if (document.getElementById("hide")) throw Error("modal content retained");
      const previous = document.getElementById("retained");
      document.getElementById("refresh").click();
      for (let frame = 0; previous.isConnected && frame < 120; frame++) await next();
      if (previous.isConnected || document.getElementById("retained")?.value !== "keep")
        throw Error("region replacement failed");
    }
    // Measure after click feedback has finished and released its own nodes.
    await next();
    await next();
  }, count);
  await page.waitForFunction(() => !document.querySelector("[data-antgo-wave]"));
}

async function drag(page, selector, duringDrag) {
  const target = page.locator(selector);
  const box = await target.boundingBox();
  assert(box);
  const y = box.y + box.height / 2;
  await page.evaluate(() => {
    window.framesMs = [];
    let last = performance.now();
    const tick = (now) => {
      if (now > last) window.framesMs.push(now - last);
      last = now;
      window.frame = requestAnimationFrame(tick);
    };
    window.frame = requestAnimationFrame(tick);
  });
  await page.mouse.move(box.x + box.width * 0.1, y);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.9, y, { steps: 60 });
  if (duringDrag) await duringDrag();
  await page.mouse.up();
  return page.evaluate(async () => {
    await new Promise((resolve) => requestAnimationFrame(resolve));
    cancelAnimationFrame(window.frame);
    const times = window.framesMs.sort((a, b) => a - b);
    if (!times.length) throw Error("no animation frame");
    return { frames: times.length, p95ms: Math.round(times[Math.floor(times.length * 0.95)]) };
  });
}

async function measure(base, name) {
  const page = await browser.newPage({ viewport: { width: 1366, height: 900 } });
  const errors = [];
  let posts = 0;
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("request", (r) => {
    if (r.method() === "POST") posts++;
  });
  await page.addInitScript(() => {
    performance.setResourceTimingBufferSize(2000);
    window.issues = [];
    window.longTasks = [];
    document.addEventListener("antgo:error", (event) => window.issues.push(String(event.detail)));
    new PerformanceObserver((list) =>
      window.longTasks.push(...list.getEntries().map((e) => e.duration)),
    ).observe({ type: "longtask", buffered: true });
    const observer = new MutationObserver(() => {
      if (document.documentElement?.dataset.antgoReady === "true") {
        window.readyMs = performance.now();
        observer.disconnect();
      }
    });
    observer.observe(document, {
      attributes: true,
      subtree: true,
      attributeFilter: ["data-antgo-ready"],
    });
  });
  const response = await page.goto(`${base}/${name}`);
  assert(response.ok());
  const htmlBytes = (await response.body()).length;
  const hydrated = (await page.locator("#antgo-config").count()) > 0;
  if (hydrated) await page.waitForFunction(() => window.readyMs || window.issues.length);
  else assert.equal(name, "static");
  await page.evaluate(
    () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
  );
  const result = await page.evaluate(() => {
    const nav = performance.getEntriesByType("navigation")[0];
    const files = performance.getEntriesByType("resource");
    const sizes = (ext) =>
      files
        .filter((r) => r.name.endsWith(ext) && r.transferSize > 0)
        .reduce((sum, r) => sum + r.encodedBodySize, 0);
    return {
      ttfbMs: Math.round(nav.responseStart),
      fcpMs: Math.round(performance.getEntriesByName("first-contentful-paint")[0]?.startTime ?? 0),
      readyMs: Math.round(window.readyMs ?? nav.domContentLoadedEventEnd),
      longTasks: window.longTasks.length,
      maxTaskMs: Math.round(Math.max(...window.longTasks, 0)),
      jsBytes: sizes(".js"),
      cssBytes: sizes(".css"),
      dom: document.querySelectorAll("*").length,
    };
  });
  if (name === "static") {
    assert.equal(hydrated, false);
    assert.equal(result.jsBytes, 0);
    assert.equal(
      await page.locator(".ant-flex").evaluate((node) => getComputedStyle(node).display),
      "flex",
    );
  }
  if (name.startsWith("pickers-")) {
    const inputs = page.locator('input[data-antgo-part="datepicker-input"]');
    assert.equal(await inputs.count(), Number(name.split("-")[1]));
    const popup = page.locator("[data-antgo-datepicker-popup]:visible");
    for (const key of ["openMs", "reopenMs"]) {
      const visible = page.evaluate(
        () =>
          new Promise((resolve) => {
            document.addEventListener(
              "pointerdown",
              () => {
                const start = performance.now();
                const tick = () => {
                  const popup = document.querySelector(
                    "[data-antgo-datepicker-popup]:not(.ant-picker-dropdown-hidden)",
                  );
                  if (
                    popup?.getBoundingClientRect().height &&
                    Number(getComputedStyle(popup).opacity) > 0
                  )
                    resolve(Math.round(performance.now() - start));
                  else if (performance.now() - start < 5000) requestAnimationFrame(tick);
                  else resolve(null);
                };
                requestAnimationFrame(tick);
              },
              { once: true },
            );
          }),
      );
      await inputs.first().click();
      result[key] = await visible;
      assert.notEqual(result[key], null);
      assert.equal(await popup.locator("td").count(), 42);
      await page.keyboard.press("Escape");
      await popup.waitFor({ state: "hidden" });
    }
  }
  if (name === "themes") {
    const scopes = await page
      .locator("#antgo-config")
      .evaluate((node) => JSON.parse(node.textContent).themes);
    assert.equal(scopes.length, 51);
    const originals = new Set();
    for (const scope of scopes) {
      if (scope.result) originals.add(scope.definition.id);
      else assert(originals.has(scope.resultFrom));
    }
    assert(originals.size < scopes.length);
  }
  if (name === "buttons") assert.equal(await page.locator("button").count(), 1000);
  if (name === "fields") {
    assert.equal(await page.locator(".ant-form-item").count(), 100);
    const input = page.locator("input").first();
    await input.fill("first");
    assert.equal(await input.inputValue(), "first");
  }
  if (name === "table" || name === "dashboard") {
    assert(result.dom < 2000);
    assert((await page.getByText("Employee 00000", { exact: true }).count()) > 0);
  }
  if (name === "table") {
    const grid = page.locator("#people");
    assert.equal(await grid.getAttribute("data-antgo-render-mode"), "browser");
    const holder = grid.locator("[data-antgo-table-virtual-holder]");
    await holder.hover();
    await page.mouse.wheel(0, 1800);
    await grid.getByText("Employee 00000", { exact: true }).waitFor({ state: "detached" });
    const rows = await grid.locator("[data-antgo-table-row]").count();
    assert(rows > 0 && rows < 100);
    assert.equal(posts, 0);
  }
  if (name === "dashboard") {
    const field = page.locator("#filters input").first();
    await field.fill("retained");
    const grid = await page.locator("#people").elementHandle();
    await exercise(page, 1);
    assert.equal(await field.inputValue(), "retained");
    assert(
      await grid.evaluate((node) => node.isConnected && node === document.getElementById("people")),
    );
    assert.equal(posts, 1);
  }
  if (name === "lifecycle") {
    await exercise(page, cycles / 2);
    const before = await memory(page);
    await exercise(page, cycles / 2);
    const after = await memory(page);
    result.retained = Object.fromEntries(
      Object.keys(after).map((key) => [key, after[key] - before[key]]),
    );
    assert.equal(posts, cycles);
    assert(
      result.retained.listeners < cycles && result.retained.nodes < cycles,
      JSON.stringify(result.retained),
    );
  }
  if (name === "drag") {
    await page.evaluate(() => {
      window.unrelated = 0;
      new MutationObserver((records) => {
        window.unrelated += records.length;
      }).observe(document.querySelector("#unrelated"), {
        attributes: true,
        childList: true,
        subtree: true,
      });
    });
    result.slider = await drag(page, "#slider .ant-slider-rail");
    assert.equal(await page.locator("#slider [role=slider]").getAttribute("aria-valuenow"), "90");
    const color = () =>
      page.locator("#preview").evaluate((node) => getComputedStyle(node).backgroundColor);
    const original = await color();
    await page.locator("#color").click();
    result.color = await drag(page, ".ant-color-picker-select:visible", async () => {
      assert.notEqual(await color(), original);
    });
    assert.notEqual(await color(), original);
    assert.equal(await page.evaluate(() => window.unrelated), 0);
  }
  if (name !== "lifecycle" && name !== "dashboard") assert.equal(posts, 0);
  assert.deepEqual([...errors, ...(await page.evaluate(() => window.issues))], []);
  const { heapKB } = await memory(page);
  console.log(JSON.stringify({ name, htmlBytes, ...result, heapKB }));
  await page.close();
}

try {
  const base = process.env.PERF_URL ?? (await serve());
  browser = await chromium.launch();
  for (const name of process.argv.length > 2 ? process.argv.slice(2) : pages)
    await measure(base, name);
} finally {
  await browser?.close();
  server?.kill();
  rmSync(dir, { recursive: true, force: true });
}
