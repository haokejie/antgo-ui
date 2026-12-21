// Run the same catalogue against a locally built docs binary or an existing docs server.
import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { once } from "node:events";
import { mkdtempSync, rmSync } from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";

const root = fileURLToPath(new URL("../..", import.meta.url));
const dir = mkdtempSync(join(tmpdir(), "antgo-components-"));
let base = process.env.ANTGO_PERF_URL;
const args = new Set(process.argv.slice(2));
let server, browser;

async function serve() {
  const bin = join(dir, "docs");
  execFileSync("go", ["build", "-o", bin, "./cmd/docs"], { cwd: root });
  const listener = createServer().listen(0, "127.0.0.1");
  await once(listener, "listening");
  const address = `127.0.0.1:${listener.address().port}`;
  listener.close();
  await once(listener, "close");
  server = spawn(bin, ["-addr", address], { cwd: root, stdio: ["ignore", "ignore", "pipe"] });
  server.stderr.on("data", (data) => {
    process.stderr.write(data);
    if (data.toString().includes("panic")) process.exitCode = 1;
  });
  const url = `http://${address}`;
  for (let i = 0; i < 200; i++) {
    if (server.exitCode !== null) throw Error(`docs exited ${server.exitCode}`);
    try {
      const res = await fetch(`${url}/components/overview`, { method: "HEAD" });
      assert.equal(res.status, 200);
      return url;
    } catch (error) {
      if (error.cause?.code !== "ECONNREFUSED") throw error;
      await delay(50);
    }
  }
  throw Error("docs did not start");
}

async function measure(path) {
  const page = await browser.newPage({ viewport: { width: 1591, height: 1345 }, locale: "zh-CN" });
  const errors = [];
  page.on("pageerror", (err) => errors.push(err.message));
  page.on("response", (r) => {
    // Image deliberately exercises the missing-image fallback.
    if (
      path === "/components/image" &&
      r.status() === 404 &&
      r.url() === `${base}/fixtures/image-audit/missing.svg`
    )
      return;
    if (r.status() >= 400) errors.push(`${r.status()} ${r.url()}`);
  });
  await page.addInitScript(() => {
    window.problems = [];
    document.addEventListener("antgo:error", (e) => window.problems.push(String(e.detail)));
    document.addEventListener("securitypolicyviolation", (e) =>
      window.problems.push(e.violatedDirective),
    );
    window.tasks = [];
    new PerformanceObserver((list) => {
      for (const e of list.getEntries()) window.tasks.push([e.startTime, e.duration]);
    }).observe({ type: "longtask" });
    const watcher = new MutationObserver(() => {
      if (document.documentElement.dataset.antgoReady === "true") {
        window.readyAt = performance.now();
        watcher.disconnect();
      }
    });
    watcher.observe(document, {
      subtree: true,
      attributes: true,
      attributeFilter: ["data-antgo-ready"],
    });
    window.addEventListener("pagehide", () => {
      sessionStorage.setItem("hideStart", String(performance.now()));
    });
  });
  try {
    const response = await page.goto(base + path, {
      waitUntil: "domcontentloaded",
    });
    assert.equal(response.status(), 200);
    await page.waitForFunction(() => window.readyAt || !document.getElementById("antgo-config"));
    await page.waitForLoadState();
    await page.evaluate(
      () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
    );
    const m = await page.evaluate(() => {
      const n = performance.getEntriesByType("navigation")[0];
      const ready = window.readyAt ?? n.domContentLoadedEventEnd;
      return {
        ttfb: Math.round(n.responseStart),
        ready: Math.round(ready),
        content: Math.round(
          performance.getEntriesByName("first-contentful-paint")[0]?.startTime ?? 0,
        ),
        longest: Math.round(
          Math.max(0, ...window.tasks.filter(([t]) => t <= ready).map(([, ms]) => ms)),
        ),
        htmlKB: Math.round(n.decodedBodySize / 1024),
        examples: document.querySelectorAll(".demo-card").length,
        components: document.querySelectorAll("[data-antgo-component]").length,
      };
    });
    assert(m.examples > 0);
    errors.push(...(await page.evaluate(() => window.problems)));
    await page.evaluate(() =>
      window.addEventListener("pagehide", (e) => {
        if (!e.persisted)
          sessionStorage.setItem(
            "hideCost",
            String(Math.round(performance.now() - Number(sessionStorage.getItem("hideStart")))),
          );
      }),
    );
    await page.goto(`${base}/components/overview`, { waitUntil: "domcontentloaded" });
    const hide = await page.evaluate(() => sessionStorage.getItem("hideCost"));
    assert.deepEqual(errors, []);
    console.log(JSON.stringify({ path, ...m, hide: hide === null ? null : Number(hide) }));
  } finally {
    await page.close();
  }
}

try {
  if (!base) base = await serve();
  browser = await chromium.launch();
  const index = await browser.newPage();
  await index.goto(`${base}/components/overview`);
  const paths = await index
    .locator(".docs-catalog-grid a")
    .evaluateAll((links) => links.map((a) => a.pathname));
  await index.close();
  assert(paths.length > 0 && new Set(paths).size === paths.length);
  for (const p of args) assert(paths.includes(`/components/${p}`), `Unknown component ${p}`);
  for (const path of paths) {
    if (args.size && !args.has(path.split("/").at(-1))) continue;
    try {
      await measure(path);
    } catch (e) {
      console.error(path, e);
      process.exitCode = 1;
    }
  }
} finally {
  await browser?.close();
  server?.kill();
  rmSync(dir, { recursive: true, force: true });
}
