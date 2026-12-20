import { readFile } from "node:fs/promises";
import path from "node:path";
import { build, expect, type Page, test } from "../../tools/web/testing";

const root = (page: Page, id: string) => page.locator(`#${id}`);
const popup = (page: Page, id: string) => root(page, `${id}-popup`);
const trigger = (page: Page, id: string) => root(page, `${id}-trigger`);
const content = (page: Page, id: string) => root(page, `${id}-content`);
async function open(page: Page) {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  const response = await page.goto("/components/tooltip?csp=strict&fixtures=1");
  expect(response?.status()).toBe(200);
  await expect(page).toHaveTitle(/Tooltip/);
  await expect(page.locator("h1")).toContainText("Tooltip");
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
  return errors;
}
async function holdMotion(page: Page) {
  const start = new Date("2026-10-28T00:00:00Z");
  await page.clock.install({ time: start });
  await page.clock.pauseAt(new Date(start.getTime() + 1000));
  await page.evaluate(() => {
    const nonce = document.querySelector<HTMLStyleElement>("style[nonce]")?.nonce;
    if (!nonce) throw Error("missing CSP style nonce");
    const style = document.createElement("style");
    style.nonce = nonce;
    style.textContent = ".ant-tooltip-unique-controlled{animation-play-state:paused!important}";
    document.head.append(style);
  });
}
async function finish(page: Page, id: string) {
  await popup(page, id).evaluate((node) =>
    node.dispatchEvent(
      new AnimationEvent("animationend", {
        animationName: getComputedStyle(node).animationName,
        bubbles: true,
      }),
    ),
  );
}
async function show(page: Page, name: string) {
  await root(page, `tooltip-queue-show-${name}`).click();
  await expect(trigger(page, `tooltip-queue-${name}`)).toHaveClass(/ant-tooltip-open/);
}
async function remount(page: Page, id: string) {
  await page.evaluate(async (id) => {
    const script = document.querySelector<HTMLScriptElement>('script[type="module"][src]'),
      node = document.getElementById(id);
    if (!script || !node) throw Error("missing public runtime");
    const runtime = await import(script.src);
    await runtime.destroy(node);
    await runtime.mount(node);
  }, id);
}

// The independent recording predates the upgrade. Replay the queued title
// against the installed version without rewriting the capture's provenance.
async function queuedTitle(page: Page) {
  const oracle = await page.context().newPage();
  try {
    const bundle = await build({
      stdin: {
        resolveDir: path.resolve(__dirname, "../../tools/web"),
        contents: `
          import {createElement as h} from "react";
          import {createRoot} from "react-dom/client";
          import {flushSync} from "react-dom";
          import {ConfigProvider, Tooltip, version} from "antd";
          if(version !== "6.7.4") throw Error("Unexpected antd version: "+version);
          const root = createRoot(document.getElementById("mount"));
          window.paint = (a,b,title) => flushSync(() => root.render(
            h(ConfigProvider,{tooltip:{unique:true}},
              h(Tooltip,{open:a,title:"Owner A"},h("button",null,"A")),
              h(Tooltip,{open:b,title},h("button",null,"B")))));
          window.paint(false,false,"Owner B");
          window.paint(true,false,"Owner B");
        `,
      },
      bundle: true,
      write: false,
      define: { "process.env.NODE_ENV": '"production"' },
    });
    const code = bundle.outputFiles[0]?.text;
    if (!code) throw Error("Missing native Tooltip bundle");
    await oracle.setContent(
      `<!doctype html><style>.ant-tooltip-unique-controlled{animation-play-state:paused!important}</style><div id="mount"></div>`,
    );
    await oracle.addScriptTag({ content: code });
    const panel = oracle.locator(".ant-tooltip-unique-controlled");
    await expect(panel).toHaveText("Owner A");
    await expect(panel).toHaveCSS("animation-name", /antZoomBigIn/);
    for (const title of ["Owner B", "Updated B during pending"]) {
      await oracle.evaluate(async (title) => {
        const app = window as unknown as { paint(a: boolean, b: boolean, title: string): void };
        app.paint(true, true, title);
        await new Promise<void>((done) =>
          requestAnimationFrame(() => requestAnimationFrame(() => done())),
        );
      }, title);
      await expect(panel).toHaveText("Owner A");
    }
    await panel.evaluate((node) =>
      node.dispatchEvent(
        new AnimationEvent("animationend", {
          animationName: getComputedStyle(node).animationName,
          bubbles: true,
        }),
      ),
    );
    await expect(panel).toHaveText("Owner B");
    return await panel.textContent();
  } finally {
    await oracle.close();
  }
}

test("pending Unique options preserve the independently captured request-time title", async ({
  page,
}) => {
  const native = JSON.parse(
    await readFile(path.resolve(__dirname, "../conformance/tooltip-unique.json"), "utf8"),
  );
  const vector = native.supplemental.cases.find(
    (v: { id: string }) => v.id === "pending-options-retains-request-time-title",
  );
  expect(native.upstream.antdVersion).toBe("6.6.7");
  expect(native.upstream.pinnedCommit).toBe("dc3a92dcf2fd4d707418c2288901ecc86f26f647");
  expect(vector.states.at(-1).roleText).toBe(await queuedTitle(page));
  const errors = await open(page);
  await holdMotion(page);
  await root(page, "tooltip-queued-title-editor").fill("Owner B");
  await show(page, "a");
  await show(page, "b");
  await root(page, "tooltip-queued-title-editor").fill("Updated B during pending");
  await finish(page, "tooltip-queue-a");
  await expect(content(page, "tooltip-queue-b")).toHaveText(vector.states.at(-1).roleText);
  await expect(content(page, "tooltip-queue-b")).toBeVisible();
  expect(errors).toEqual([]);
});

test("removing the entering trigger retains its shared presentation until the queued owner takes it", async ({
  page,
}) => {
  const errors = await open(page);
  await holdMotion(page);
  await show(page, "a");
  await show(page, "b");
  const original = await popup(page, "tooltip-queue-a").elementHandle();
  await page.evaluate(async () => {
    const script = document.querySelector<HTMLScriptElement>('script[type="module"][src]'),
      controller = document.getElementById("tooltip-queue-a"),
      trigger = document.getElementById("tooltip-queue-a-trigger");
    if (!script || !controller || !trigger) throw Error("missing entering owner");
    const runtime = await import(script.src);
    await runtime.destroy(controller);
    controller.remove();
    trigger.remove();
  });
  await expect(content(page, "tooltip-queue-a")).toBeVisible();
  await expect(content(page, "tooltip-queue-b")).toHaveCount(0);
  await finish(page, "tooltip-queue-a");
  await expect(content(page, "tooltip-queue-b")).toBeVisible();
  expect(
    await original?.evaluate((n) => n === document.getElementById("tooltip-queue-b-popup")),
  ).toBe(true);
  expect(errors).toEqual([]);
});

test("inner fade completion does not consume the outer Unique pending queue", async ({ page }) => {
  const errors = await open(page);
  await holdMotion(page);
  await show(page, "a");
  await show(page, "b");
  await content(page, "tooltip-queue-a").evaluate((n) =>
    n.dispatchEvent(
      new AnimationEvent("animationend", {
        bubbles: true,
        animationName: getComputedStyle(n).animationName,
      }),
    ),
  );
  await expect(content(page, "tooltip-queue-a")).toBeVisible();
  await expect(content(page, "tooltip-queue-b")).toHaveCount(0);
  await expect(content(page, "tooltip-queue-a")).toHaveAttribute("data-antgo-tooltip-fade", "");
  await finish(page, "tooltip-queue-a");
  await expect(content(page, "tooltip-queue-b")).toBeVisible();
  expect(errors).toEqual([]);
});

test("overwriting a removed pending participant releases its private styles without disturbing the live presentation", async ({
  page,
}) => {
  const errors = await open(page);
  await holdMotion(page);
  await show(page, "a");
  await show(page, "b");
  const original = await popup(page, "tooltip-queue-a").elementHandle();
  await page.evaluate(async () => {
    const script = document.querySelector<HTMLScriptElement>('script[type="module"][src]'),
      controller = document.getElementById("tooltip-queue-b");
    if (!script || !controller) throw Error("missing pending participant");
    const runtime = await import(script.src);
    await runtime.destroy(controller);
    controller.remove();
  });
  await expect(
    page.locator('style[data-antgo-component-style^="tooltip-queue-b:"]'),
  ).not.toHaveCount(0);
  await show(page, "c");
  await expect(page.locator('style[data-antgo-component-style^="tooltip-queue-b:"]')).toHaveCount(
    0,
  );
  await expect(content(page, "tooltip-queue-a")).toBeVisible();
  await expect(content(page, "tooltip-queue-b")).toHaveCount(0);
  await finish(page, "tooltip-queue-a");
  await expect(content(page, "tooltip-queue-c")).toBeVisible();
  expect(
    await original?.evaluate((n) => n === document.getElementById("tooltip-queue-c-popup")),
  ).toBe(true);
  expect(errors).toEqual([]);
});

test("a removed pending trigger still presents its captured options after the current enter completes", async ({
  page,
}) => {
  const native = JSON.parse(
    await readFile(path.resolve(__dirname, "../conformance/tooltip-unique-retention.json"), "utf8"),
  );
  const expectedTitle = native.cases[0].states.at(-1).roleText;
  expect(native.priorOracleSHA256).toBe(
    "7f22ecd5ee4cc7505fc88e3a097d7bb2415f3da2bc824112e634476e746a1d68",
  );
  const errors = await open(page);
  await holdMotion(page);
  await root(page, "tooltip-queued-title-editor").fill("Owner B");
  await show(page, "a");
  await show(page, "b");
  await page.evaluate(async () => {
    const script = document.querySelector<HTMLScriptElement>('script[type="module"][src]'),
      controller = document.getElementById("tooltip-queue-b"),
      trigger = document.getElementById("tooltip-queue-b-trigger");
    if (!script || !controller || !trigger) throw Error("missing pending owner");
    const runtime = await import(script.src);
    await runtime.destroy(controller);
    controller.remove();
    trigger.remove();
  });
  await expect(trigger(page, "tooltip-queue-b")).toHaveCount(0);
  await expect(content(page, "tooltip-queue-a")).toBeVisible();
  await expect(content(page, "tooltip-queue-b")).toHaveCount(0);
  await finish(page, "tooltip-queue-a");
  await expect(content(page, "tooltip-queue-b")).toHaveText(expectedTitle);
  await expect(content(page, "tooltip-queue-b")).toBeVisible();
  expect(errors).toEqual([]);
});

test("a delayed hide releases a removed inactive pending member even when it was the latest request", async ({
  page,
}) => {
  const errors = await open(page);
  await holdMotion(page);
  await page.evaluate(async () => {
    const script = document.querySelector<HTMLScriptElement>('script[type="module"][src]'),
      controller = document.getElementById("tooltip-queue-b");
    if (!script || !controller) throw Error("missing delayed-hide member");
    const runtime = await import(script.src);
    await runtime.destroy(controller);
    const props = JSON.parse(controller.dataset.antgoProps ?? "");
    props.leaveDelay = 100;
    controller.dataset.antgoProps = JSON.stringify(props);
    await runtime.mount(controller);
  });
  await show(page, "a");
  await show(page, "b");
  await root(page, "tooltip-queue-hide-b").click();
  await expect(trigger(page, "tooltip-queue-b")).not.toHaveClass(/ant-tooltip-open/);
  await page.evaluate(async () => {
    const script = document.querySelector<HTMLScriptElement>('script[type="module"][src]'),
      controller = document.getElementById("tooltip-queue-b");
    if (!script || !controller) throw Error("missing inactive pending member");
    const runtime = await import(script.src);
    await runtime.destroy(controller);
    controller.remove();
  });
  await expect(
    page.locator('style[data-antgo-component-style^="tooltip-queue-b:"]'),
  ).not.toHaveCount(0);
  await page.clock.runFor(100);
  await expect(page.locator('style[data-antgo-component-style^="tooltip-queue-b:"]')).toHaveCount(
    0,
  );
  await expect(popup(page, "tooltip-queue-a")).toHaveAttribute(
    "data-antgo-tooltip-motion",
    "leave",
  );
  await finish(page, "tooltip-queue-a");
  await expect(content(page, "tooltip-queue-a")).toBeHidden();
  await expect(content(page, "tooltip-queue-b")).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("a failed queued handoff restores the detached presentation and its pending options", async ({
  page,
}) => {
  const errors = await open(page);
  await holdMotion(page);
  await show(page, "a");
  await show(page, "b");
  const original = await popup(page, "tooltip-queue-a").elementHandle();
  await page.evaluate(async () => {
    const script = document.querySelector<HTMLScriptElement>('script[type="module"][src]'),
      controller = document.getElementById("tooltip-queue-a");
    if (!script || !controller) throw Error("missing owner");
    const runtime = await import(script.src);
    await runtime.destroy(controller);
    controller.remove();
    const original = Element.prototype.setAttribute;
    Element.prototype.setAttribute = function (name: string, value: string) {
      if (name === "role" && this.id === "tooltip-queue-b-content") {
        Element.prototype.setAttribute = original;
        throw Error("unique queued handoff deliberate failure");
      }
      return original.call(this, name, value);
    };
  });
  await finish(page, "tooltip-queue-a");
  await expect(content(page, "tooltip-queue-a")).toBeVisible();
  await expect(content(page, "tooltip-queue-b")).toHaveCount(0);
  expect(
    await original?.evaluate((n) => n === document.getElementById("tooltip-queue-a-popup")),
  ).toBe(true);
  expect(errors).toHaveLength(1);
  expect(errors[0]).toContain("unique queued handoff deliberate failure");
  await finish(page, "tooltip-queue-a");
  await expect(content(page, "tooltip-queue-b")).toBeVisible();
  expect(errors).toHaveLength(1);
});

test("destroying the actual Provider tree cleans a retained Unique presentation and timers", async ({
  page,
}) => {
  const errors = await open(page);
  await holdMotion(page);
  await show(page, "a");
  await show(page, "b");
  await page.evaluate(async () => {
    const script = document.querySelector<HTMLScriptElement>('script[type="module"][src]'),
      controller = document.getElementById("tooltip-queue-a"),
      group = document.getElementById("tooltip-queue-demo");
    if (!script || !controller || !group) throw Error("missing group");
    const runtime = await import(script.src);
    await runtime.destroy(controller);
    controller.remove();
    await runtime.destroy(group);
    group.remove();
  });
  await expect(page.locator('[data-antgo-tooltip-popup^="tooltip-queue-"]')).toHaveCount(0);
  await expect(page.locator('style[data-antgo-component-style^="tooltip-queue-"]')).toHaveCount(0);
  await page.clock.runFor(2000);
  await expect(page.locator('[data-antgo-tooltip-popup^="tooltip-queue-"]')).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("late public mount failure restores external trigger attributes and exact style order", async ({
  page,
}) => {
  const errors = await open(page);
  await holdMotion(page);
  await show(page, "a");
  await finish(page, "tooltip-queue-a");
  await page.evaluate(async () => {
    const script = document.querySelector<HTMLScriptElement>('script[type="module"][src]'),
      controller = document.getElementById("tooltip-queue-b");
    if (!script || !controller) throw Error("missing late mount owner");
    const runtime = await import(script.src);
    await runtime.destroy(controller);
    // Reusing the existing class skips classList.add and the intended rollback path.
    const key = controller.dataset.antgoCssVar;
    if (!key) throw Error("missing Tooltip scope");
    controller.classList.remove(key);
  });
  await root(page, "tooltip-queue-show-b").click();
  const before = await page.evaluate(() => ({
    trigger: document.getElementById("tooltip-queue-b-trigger")?.outerHTML,
    styles: [...document.querySelectorAll("head style")].map((n) => ({
      id: n.id,
      text: n.textContent,
    })),
  }));
  const result = await page.evaluate(async () => {
    const script = document.querySelector<HTMLScriptElement>('script[type="module"][src]'),
      controller = document.getElementById("tooltip-queue-b"),
      trigger = document.getElementById("tooltip-queue-b-trigger");
    if (!script || !controller || !trigger) throw Error("missing late mount owner");
    const runtime = await import(script.src),
      original = DOMTokenList.prototype.add;
    let injected = false;
    DOMTokenList.prototype.add = function (...values: string[]) {
      original.apply(this, values);
      if (this === controller.classList && !injected) {
        injected = true;
        throw Error("unique late mount deliberate failure");
      }
    };
    try {
      await runtime.mount(controller);
      return { rejected: "", injected };
    } catch (error) {
      return { rejected: String(error), injected };
    } finally {
      DOMTokenList.prototype.add = original;
    }
  });
  expect(result.injected).toBe(true);
  expect(result.rejected).toContain("unique late mount deliberate failure");
  expect(
    await page.evaluate(() => ({
      trigger: document.getElementById("tooltip-queue-b-trigger")?.outerHTML,
      styles: [...document.querySelectorAll("head style")].map((n) => ({
        id: n.id,
        text: n.textContent,
      })),
    })),
  ).toEqual(before);
  await expect(content(page, "tooltip-queue-a")).toBeVisible();
  await expect(content(page, "tooltip-queue-b")).toHaveCount(0);
  await page.evaluate(async () => {
    const script = document.querySelector<HTMLScriptElement>('script[type="module"][src]'),
      controller = document.getElementById("tooltip-queue-b");
    if (!script || !controller) throw Error("missing retry owner");
    const runtime = await import(script.src);
    await runtime.mount(controller);
  });
  await expect(content(page, "tooltip-queue-b")).toBeVisible();
  expect(errors).toEqual([]);
});

test("a nested Tooltip inside Unique content keeps raw ARIA without a second popup", async ({
  page,
}) => {
  const errors = await open(page);
  await trigger(page, "tooltip-nested-outer").click();
  await expect(content(page, "tooltip-nested-outer")).toBeVisible();
  await trigger(page, "tooltip-nested-inner").click();
  await expect(trigger(page, "tooltip-nested-inner")).toHaveClass(/ant-tooltip-open/);
  await expect(trigger(page, "tooltip-nested-inner")).toHaveAttribute(
    "aria-describedby",
    "tooltip-nested-inner-content",
  );
  await expect(content(page, "tooltip-nested-inner")).toHaveCount(0);
  await expect(content(page, "tooltip-nested-outer")).toBeVisible();
  expect(errors).toEqual([]);
});

test("a nested Tooltip inside ordinary content still creates its own popup", async ({ page }) => {
  const errors = await open(page);
  await trigger(page, "tooltip-normal-outer").click();
  await expect(content(page, "tooltip-normal-outer")).toBeVisible();
  await trigger(page, "tooltip-normal-inner").click();
  await expect(content(page, "tooltip-normal-inner")).toBeVisible();
  await expect(content(page, "tooltip-normal-outer")).toBeVisible();
  expect(errors).toEqual([]);
});

test("empty bound title preserves latent DefaultOpen through title changes and remount", async ({
  page,
}) => {
  const errors = await open(page);
  await expect(content(page, "tooltip-latent")).toHaveCount(0);
  await root(page, "tooltip-latent-editor").fill("有标题");
  await expect(content(page, "tooltip-latent")).toBeVisible();
  await root(page, "tooltip-latent-editor").fill("");
  await expect(content(page, "tooltip-latent")).toBeHidden();
  await remount(page, "tooltip-latent");
  await root(page, "tooltip-latent-editor").fill("恢复后的标题");
  await expect(content(page, "tooltip-latent")).toBeVisible();
  await expect(content(page, "tooltip-latent")).toHaveText("恢复后的标题");
  expect(errors).toEqual([]);
});

test("clicking an empty title clears latent uncontrolled intent", async ({ page }) => {
  const errors = await open(page);
  await trigger(page, "tooltip-latent").click();
  await root(page, "tooltip-latent-editor").fill("不自动显示");
  await expect(trigger(page, "tooltip-latent")).not.toHaveClass(/ant-tooltip-open/);
  await expect(content(page, "tooltip-latent")).toHaveCount(0);
  await trigger(page, "tooltip-latent").click();
  await expect(content(page, "tooltip-latent")).toBeVisible();
  expect(errors).toEqual([]);
});

test("Unique enter keeps only the latest pending member and preserves independent raw opens", async ({
  page,
}) => {
  const errors = await open(page);
  await holdMotion(page);
  await show(page, "a");
  await expect(content(page, "tooltip-queue-a")).toBeVisible();
  const original = await popup(page, "tooltip-queue-a").elementHandle();
  await show(page, "b");
  await show(page, "c");
  await expect(content(page, "tooltip-queue-a")).toBeVisible();
  await expect(content(page, "tooltip-queue-b")).toHaveCount(0);
  await expect(content(page, "tooltip-queue-c")).toHaveCount(0);
  await finish(page, "tooltip-queue-a");
  await expect(content(page, "tooltip-queue-c")).toBeVisible();
  expect(
    await original?.evaluate((n) => n === document.getElementById("tooltip-queue-c-popup")),
  ).toBe(true);
  await expect(content(page, "tooltip-queue-b")).toHaveCount(0);
  for (const name of ["a", "b", "c"])
    await expect(trigger(page, `tooltip-queue-${name}`)).toHaveClass(/ant-tooltip-open/);
  await expect(popup(page, "tooltip-queue-c")).toHaveAttribute("data-antgo-tooltip-motion", "");
  expect(errors).toEqual([]);
});

test("Unique hide cancels pending options rather than resurrecting them on leave completion", async ({
  page,
}) => {
  const errors = await open(page);
  await holdMotion(page);
  await show(page, "a");
  await show(page, "b");
  await show(page, "c");
  await root(page, "tooltip-queue-hide").click();
  await expect(popup(page, "tooltip-queue-a")).toHaveAttribute(
    "data-antgo-tooltip-motion",
    "leave",
  );
  await finish(page, "tooltip-queue-a");
  await expect(content(page, "tooltip-queue-a")).toBeHidden();
  for (const name of ["b", "c"])
    await expect(content(page, `tooltip-queue-${name}`)).toHaveCount(0);
  await show(page, "b");
  await expect(content(page, "tooltip-queue-b")).toBeVisible();
  expect(errors).toEqual([]);
});

test("Unique steady target changes do not restart outer enter motion", async ({ page }) => {
  const errors = await open(page);
  await holdMotion(page);
  await show(page, "a");
  await finish(page, "tooltip-queue-a");
  await show(page, "b");
  await expect(content(page, "tooltip-queue-b")).toBeVisible();
  await expect(popup(page, "tooltip-queue-b")).toHaveAttribute("data-antgo-tooltip-motion", "");
  await show(page, "c");
  await expect(content(page, "tooltip-queue-c")).toBeVisible();
  await expect(popup(page, "tooltip-queue-c")).toHaveAttribute("data-antgo-tooltip-motion", "");
  expect(errors).toEqual([]);
});

test("local theme empty Tooltip defaults and unique false inherit the same logical group", async ({
  page,
}) => {
  const errors = await open(page);
  await root(page, "tooltip-scopes-show").click();
  await expect(content(page, "tooltip-scopes-false-member")).toBeVisible();
  await expect(content(page, "tooltip-scopes-inner-b")).toBeVisible();
  await expect(page.locator(".ant-tooltip-unique-container")).toHaveCount(2);
  for (const id of ["direct", "theme-member", "empty-member"])
    await expect(content(page, `tooltip-scopes-${id}`)).toHaveCount(0);
  await root(page, "tooltip-scopes-hide").click();
  await expect(content(page, "tooltip-scopes-false-member")).toBeHidden();
  await expect(content(page, "tooltip-scopes-inner-b")).toBeHidden();
  expect(errors).toEqual([]);
});

test("Unique shared provider delay is cancelled by the next show or hide", async ({ page }) => {
  const errors = await open(page);
  await page.evaluate(async () => {
    const script = document.querySelector<HTMLScriptElement>('script[type="module"][src]');
    if (!script) throw Error("missing runtime");
    const runtime = await import(script.src);
    for (const id of ["tooltip-queue-a", "tooltip-queue-b", "tooltip-queue-c"]) {
      const node = document.getElementById(id);
      if (!node) throw Error("missing controller");
      await runtime.destroy(node);
      const props = JSON.parse(node.dataset.antgoProps ?? "");
      props.enterDelay = 120;
      props.leaveDelay = 80;
      node.dataset.antgoProps = JSON.stringify(props);
      await runtime.mount(node);
    }
  });
  await holdMotion(page);
  await show(page, "a");
  await page.clock.runFor(60);
  await show(page, "b");
  await page.clock.runFor(119);
  await expect(content(page, "tooltip-queue-a")).toHaveCount(0);
  await expect(content(page, "tooltip-queue-b")).toHaveCount(0);
  await page.clock.runFor(1);
  await expect(content(page, "tooltip-queue-b")).toBeVisible();
  await show(page, "c");
  await root(page, "tooltip-queue-hide").click();
  await page.clock.runFor(200);
  await expect(content(page, "tooltip-queue-c")).toHaveCount(0);
  await expect(popup(page, "tooltip-queue-b")).toHaveAttribute(
    "data-antgo-tooltip-motion",
    "leave",
  );
  expect(errors).toEqual([]);
});

test("a negative Unique delay follows the native nonzero timer path", async ({ page }) => {
  // Locked trigger/hooks/useDelay invokes synchronously only for delay === 0.
  const errors = await open(page);
  await page.evaluate(async () => {
    const script = document.querySelector<HTMLScriptElement>('script[type="module"][src]'),
      controller = document.getElementById("tooltip-queue-a");
    if (!script || !controller) throw Error("missing negative-delay owner");
    const runtime = await import(script.src);
    await runtime.destroy(controller);
    const props = JSON.parse(controller.dataset.antgoProps ?? "");
    props.enterDelay = -1;
    controller.dataset.antgoProps = JSON.stringify(props);
    await runtime.mount(controller);
  });
  await holdMotion(page);
  await show(page, "a");
  await expect(content(page, "tooltip-queue-a")).toHaveCount(0);
  await page.clock.runFor(1);
  await expect(content(page, "tooltip-queue-a")).toBeVisible();
  expect(errors).toEqual([]);
});

test("Region replacement preserves Unique group and keyed title draft", async ({ page }) => {
  const errors = await open(page);
  await trigger(page, "tooltip-unique-region-member").click();
  const draft = root(page, "tooltip-unique-region-draft");
  await expect(draft).toBeVisible();
  await draft.fill("仍在共享组的草稿");
  const group = await root(page, "tooltip-unique-region-member").evaluate(
    (n) => JSON.parse(n.dataset.antgoProps ?? "").unique,
  );
  for (const mode of ["same", "reset", "closed"]) {
    const region = root(page, "tooltip-unique-region"),
      revision = Number(await region.getAttribute("data-antgo-revision"));
    await root(page, "tooltip-unique-region-replace").fill(mode);
    await expect(region).toHaveAttribute("data-antgo-revision", String(revision + 1));
    expect(
      await root(page, "tooltip-unique-region-member").evaluate(
        (n) => JSON.parse(n.dataset.antgoProps ?? "").unique,
      ),
    ).toBe(group);
    if (mode === "same") await expect(draft).toHaveValue("仍在共享组的草稿");
    if (mode === "reset") await expect(draft).toHaveValue("共享组区域草稿");
    if (mode === "closed") await expect(content(page, "tooltip-unique-region-member")).toBeHidden();
  }
  expect(errors).toEqual([]);
});

test("Region scope migration preserves drafts and restores exact style order after a child mount fault", async ({
  page,
}) => {
  const errors = await open(page),
    member = "tooltip-unique-region-member",
    region = root(page, "tooltip-unique-region");
  await trigger(page, member).click();
  const draft = root(page, "tooltip-unique-region-draft"),
    original = await draft.elementHandle();
  await draft.fill("跨组仍保留的草稿");
  await draft.evaluate((n) => (n as HTMLInputElement).setSelectionRange(2, 8));
  const before = await page
    .locator("head style")
    .evaluateAll((nodes) => nodes.map((n) => ({ id: n.id, text: n.textContent })));
  const initial = await root(page, member).evaluate(
    (n) => JSON.parse(n.dataset.antgoProps ?? "").unique,
  );
  await page.evaluate(() => {
    const original = EventTarget.prototype.addEventListener;
    EventTarget.prototype.addEventListener = function (
      name: string,
      listener: EventListenerOrEventListenerObject | null,
      options?: boolean | AddEventListenerOptions,
    ) {
      original.call(this, name, listener, options);
      if (
        this instanceof HTMLInputElement &&
        this.id === "tooltip-unique-region-draft" &&
        name === "input"
      ) {
        EventTarget.prototype.addEventListener = original;
        throw Error("unique scope child mount deliberate failure");
      }
    };
  });
  await root(page, "tooltip-unique-region-replace").fill("scope");
  await expect.poll(() => errors.length).toBe(1);
  expect(errors[0]).toContain("unique scope child mount deliberate failure");
  await expect(region).toHaveAttribute("data-antgo-revision", "1");
  expect(
    await original?.evaluate((n) => n === document.getElementById("tooltip-unique-region-draft")),
  ).toBe(true);
  await expect(draft).toHaveValue("跨组仍保留的草稿");
  expect(
    await draft.evaluate((n) => [
      (n as HTMLInputElement).selectionStart,
      (n as HTMLInputElement).selectionEnd,
    ]),
  ).toEqual([2, 8]);
  expect(
    await page
      .locator("head style")
      .evaluateAll((nodes) => nodes.map((n) => ({ id: n.id, text: n.textContent }))),
  ).toEqual(before);
  const response = page.waitForResponse("**/actions/tooltip-unique-region");
  await root(page, "tooltip-unique-region-replace").fill("scope-retry");
  expect((await response).status()).toBe(200);
  await expect(region).toHaveAttribute("data-antgo-revision", "2");
  const moved = await root(page, member).evaluate(
    (n) => JSON.parse(n.dataset.antgoProps ?? "").unique,
  );
  expect(moved).not.toBe(initial);
  await expect(draft).toHaveValue("跨组仍保留的草稿");
  await trigger(page, "tooltip-unique-region-sibling").hover();
  await expect(content(page, "tooltip-unique-region-sibling")).toBeVisible();
  await expect(content(page, member)).toBeVisible();
  await root(page, "tooltip-unique-region-replace").fill("plain");
  await expect(region).toHaveAttribute("data-antgo-revision", "3");
  expect(
    await root(page, member).evaluate((n) => JSON.parse(n.dataset.antgoProps ?? "").unique),
  ).toBe("");
  await expect(draft).toHaveValue("跨组仍保留的草稿");
  await expect(popup(page, member).locator(".ant-tooltip-arrow")).toHaveCount(1);
  expect(errors).toHaveLength(1);
});
