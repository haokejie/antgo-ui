import type { WaveConfig } from "../../internal/browser/generated/protocol";
import { expect, type Page, recordConsoleError, test } from "../../tools/web/testing";

type WaveInfo = {
  component: string;
  className: string;
  themeScope: string;
  token: Record<string, unknown>;
  node: { width: number; height: number; checked: boolean };
  event: { type: string; clientX: number; currentTargetID: null; isTrusted: boolean };
};
type Harness = {
  frames: Map<number, FrameRequestCallback>;
  sequence: number;
  observations: WaveInfo[];
  order: string[];
};
async function open(page: Page) {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    recordConsoleError(message, errors);
  });
  const response = await page.goto("/components/switch?csp=strict&fixtures=1");
  expect(response?.headers()["content-security-policy"]).toContain("style-src 'self' 'nonce-");
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
  await page.evaluate(() => {
    const host = window as unknown as { waveTest: Harness };
    host.waveTest = { frames: new Map(), sequence: 0, observations: [], order: [] };
    for (const root of document.querySelectorAll(
      '[data-antgo-component="switcher"], [data-antgo-component="button"], [data-antgo-group-option], #wave-checkbox--root',
    ))
      root.addEventListener("antgo:wave", (event) => {
        host.waveTest.observations.push((event as CustomEvent<WaveInfo>).detail);
        host.waveTest.order.push("wave");
      });
  });
  return errors;
}
async function pauseFrames(page: Page) {
  await page.evaluate(() => {
    const h = (window as unknown as { waveTest: Harness }).waveTest;
    window.requestAnimationFrame = (callback) => {
      const id = ++h.sequence;
      h.frames.set(id, callback);
      return id;
    };
    window.cancelAnimationFrame = (id) => {
      h.frames.delete(id);
    };
  });
}
async function frame(page: Page) {
  await page.evaluate(() => {
    const h = (window as unknown as { waveTest: Harness }).waveTest;
    const frames = [...h.frames.values()];
    h.frames.clear();
    for (const callback of frames) callback(performance.now());
  });
}
async function observed(page: Page) {
  return page.evaluate(() => (window as unknown as { waveTest: Harness }).waveTest.observations);
}
async function fire(page: Page, id: string, type: string, x = 12) {
  await page.evaluate(
    ({ id, type, x }) => {
      const root = document.getElementById(id);
      if (!root) throw Error("missing wave fixture");
      root.dispatchEvent(
        new MouseEvent(type, { bubbles: true, clientX: x, clientY: 9, cancelable: true }),
      );
    },
    { id, type, x },
  );
}
// Exercise the same public event.Command wire through an actual mounted Button.
async function configure(
  page: Page,
  scope: string,
  config: WaveConfig,
  after: object[] = [],
  button = "wave-default",
) {
  await page.evaluate(async (payload) => {
    const { scope, config, after, button } = JSON.parse(payload);
    const src = document.querySelector<HTMLScriptElement>('script[type="module"][src]')?.src;
    if (!src) throw Error("missing runtime");
    const runtime = await import(src),
      root = document.getElementById(button);
    if (!root) throw Error("missing command fixture");
    await runtime.destroy(root);
    const props = JSON.parse(root.dataset.antgoProps ?? "");
    props.onClick = {
      kind: "local",
      commands: [{ type: "wave.set", target: scope, data: config }, ...after],
    };
    root.dataset.antgoProps = JSON.stringify(props);
    await runtime.mount(root);
    root.click();
  }, JSON.stringify({ scope, config, after, button }));
  // Every transaction publishes only after committing all actions.
  await page.evaluate(() => new Promise((resolve) => setTimeout(resolve, 20)));
}
function effect(config: { loop?: boolean; color?: string; duration?: number } = {}): WaveConfig {
  return {
    disabled: false,
    triggerType: "click",
    showEffect: {
      layers: [
        {
          class: "test-custom",
          text: "✦",
          style: { background: config.color ?? "orange" },
          styles: {},
          keyframes: [
            { offset: 0, style: { opacity: "1" }, styles: {} },
            { offset: 1, style: { opacity: "0.1" }, styles: {} },
          ],
          duration: { op: "literal", value: config.duration ?? 1500 },
          delay: { op: "literal", value: 0 },
          easing: { op: "literal", value: "linear" },
          iterations: 1,
          loop: config.loop ?? false,
        },
      ],
    },
  };
}
for (const trigger of ["click", "mousedown", "mouseup", "pointerdown", "pointerup"]) {
  test(`Wave ${trigger} captures once and executes at RAF with the current checked value`, async ({
    page,
  }) => {
    const errors = await open(page),
      id = `wave-trigger-${trigger}`;
    await pauseFrames(page);
    await fire(page, id, trigger);
    expect(await observed(page)).toEqual([]);
    await frame(page);
    const info = (await observed(page)).filter((item) => item.themeScope === `${id}-scope`);
    expect(info).toHaveLength(1);
    expect(info[0]?.event.type).toBe(trigger);
    expect(info[0]?.event.currentTargetID).toBeNull();
    expect(info[0]?.node.checked).toBe(trigger === "click");
    await expect(page.locator(`#${id} [data-antgo-wave-custom]`)).toHaveCount(1);
    expect(errors).toEqual([]);
  });
}
test("five triggers also follow real pointer input; down is observed before releasing", async ({
  page,
}) => {
  const errors = await open(page);
  for (const trigger of ["click", "mousedown", "mouseup", "pointerdown", "pointerup"]) {
    const root = page.locator(`#wave-trigger-${trigger}`);
    await root.scrollIntoViewIfNeeded();
    const box = await root.boundingBox();
    if (!box) throw Error("missing bounds");
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    if (trigger.endsWith("down")) {
      await expect
        .poll(
          async () =>
            (await observed(page)).filter(
              (item) => item.themeScope === `wave-trigger-${trigger}-scope`,
            ).length,
        )
        .toBe(1);
      expect(
        (await observed(page)).find((item) => item.themeScope === `wave-trigger-${trigger}-scope`)
          ?.node.checked,
      ).toBe(false);
    }
    await page.mouse.up();
    await expect
      .poll(
        async () =>
          (await observed(page)).filter(
            (item) => item.themeScope === `wave-trigger-${trigger}-scope`,
          ).length,
      )
      .toBe(1);
    expect(
      (await observed(page)).find((item) => item.themeScope === `wave-trigger-${trigger}-scope`)
        ?.event.isTrusted,
    ).toBe(true);
  }
  expect(errors).toEqual([]);
});
test("capture queues before public bubble callbacks; one frame keeps the last native event", async ({
  page,
}) => {
  const errors = await open(page);
  await pauseFrames(page);
  await page.evaluate(() => {
    const h = (window as unknown as { waveTest: Harness }).waveTest;
    document.getElementById("wave-trigger-click")?.addEventListener("click", (event) => {
      h.order.push("bubble");
      event.preventDefault();
    });
  });
  await fire(page, "wave-trigger-click", "click", 31);
  await fire(page, "wave-trigger-click", "click", 47);
  expect(
    await page.evaluate(() => (window as unknown as { waveTest: Harness }).waveTest.order),
  ).toEqual(["bubble", "bubble"]);
  await frame(page);
  const info = (await observed(page))[0];
  expect(info?.event.clientX).toBe(47);
  expect(info?.node.checked).toBe(false);
  expect(
    await page.evaluate(() => (window as unknown as { waveTest: Harness }).waveTest.order),
  ).toEqual(["bubble", "bubble", "wave"]);
  expect(errors).toEqual([]);
});
test("whole Wave objects inherit or replace, and custom/noop never draw a default effect", async ({
  page,
}) => {
  const errors = await open(page);
  await page.locator("#wave-inherit-control").click();
  await expect(page.locator("#wave-inherit-control [data-antgo-wave]")).toHaveCount(0);
  await page.locator("#wave-empty-control").click();
  await expect(page.locator("#wave-empty-control [data-antgo-wave-default]")).toHaveCount(1);
  await page.locator("#wave-partial-control").dispatchEvent("mouseup");
  await expect(page.locator("#wave-partial-control [data-antgo-wave-default]")).toHaveCount(1);
  await page.locator("#wave-target-control").click();
  await expect(page.locator("#wave-target-control [data-antgo-wave-custom]")).toHaveCount(1);
  await expect(page.locator("#wave-target-control [data-antgo-wave-default]")).toHaveCount(0);
  await page.locator("#wave-none").click();
  await page.locator("#wave-region-control").click();
  await expect
    .poll(
      async () =>
        (await observed(page)).filter((item) => item.node && item.themeScope === "wave-lab").length,
    )
    .toBeGreaterThan(0);
  await expect(page.locator("#wave-region-control [data-antgo-wave]")).toHaveCount(0);
  expect(errors).toEqual([]);
});
test("component disabled after capture retains the pending wave; global disabled at RAF suppresses it", async ({
  page,
}) => {
  const errors = await open(page);
  await pauseFrames(page);
  await fire(page, "wave-control", "click");
  await expect(page.locator("#wave-control")).toBeDisabled();
  await frame(page);
  await expect(page.locator("#wave-control [data-antgo-wave-custom]")).toHaveCount(1);
  await fire(page, "wave-target-control", "click");
  await configure(page, "wave-lab", { disabled: true, triggerType: "click" });
  await frame(page);
  await expect(page.locator("#wave-target-control [data-antgo-wave]")).toHaveCount(0);
  // Running effects are retained when either form of disabled changes.
  await expect(page.locator("#wave-control [data-antgo-wave-custom]")).toHaveCount(1);
  expect(errors).toEqual([]);
});
test("pending old trigger uses latest replacement effect, and subsequent input uses the new trigger", async ({
  page,
}) => {
  const errors = await open(page);
  await pauseFrames(page);
  await fire(page, "wave-target-control", "click");
  await configure(page, "wave-lab", { ...effect({ color: "red" }), triggerType: "pointerup" });
  await frame(page);
  await expect(page.locator("#wave-target-control [data-antgo-wave-custom]")).toHaveCSS(
    "background-color",
    "rgb(255, 0, 0)",
  );
  await fire(page, "wave-target-control", "click");
  await frame(page);
  await expect(page.locator("#wave-target-control [data-antgo-wave-custom]")).toHaveCount(1);
  await fire(page, "wave-target-control", "pointerup");
  await frame(page);
  await expect(page.locator("#wave-target-control [data-antgo-wave-custom]")).toHaveCount(2);
  expect(errors).toEqual([]);
});
test("custom plans read current real tokens, explicit component overrides and actual target geometry", async ({
  page,
}) => {
  const errors = await open(page);
  await page.locator("#wave-theme").click();
  await expect(page.locator("#wave-region-control")).toHaveCSS("height", "40px");
  await page.locator("#wave-target-control").click();
  const target = page.locator(
    '#wave-target-control [data-antgo-part="switch-checked"] [data-wave-target]',
  );
  const wave = target.locator("[data-antgo-wave-custom]");
  await expect(wave).toHaveCount(1);
  await expect(wave).toHaveClass(/demo-wave wave-pulse/);
  await expect(wave).toHaveCSS("border-top-color", "rgb(108, 40, 165)");
  expect(await wave.evaluate((node) => node.getBoundingClientRect().width > 0)).toBe(true);
  const latest = (await observed(page))
    .filter((item) => item.component === "Switch" && item.themeScope === "wave-lab")
    .at(-1);
  // Fixed antd 6.7.4 getDesignToken dark + compact result (the seed is #7b2cbf).
  expect(latest?.token.colorPrimary).toBe("#6c28a5");
  expect(latest?.token.fontSize).toBe(16);
  expect(latest?.token.Switch).toEqual({ trackHeight: 40 });
  expect(latest?.node.width).toBeGreaterThan(0);
  await expect(wave).toHaveCSS("width", `${latest?.node.width}px`);
  const header = await page
    .locator('style[data-antgo-component-style*="wave"]')
    .evaluateAll((nodes) =>
      nodes.every((node) => node instanceof HTMLStyleElement && node.nonce !== ""),
    );
  expect(header).toBe(true);
  expect(await wave.getAttribute("style")).toBeNull();
  expect(errors).toEqual([]);
});
test("Button excludes text/link and loading; Checkbox custom includes unchecking and Group shares configuration", async ({
  page,
}) => {
  const errors = await open(page);
  await page.locator("#wave-button").click();
  await expect(page.locator("#wave-button [data-antgo-wave-custom]")).toHaveCount(1);
  await page.locator("#wave-button-text").click();
  await expect(page.locator("#wave-button-text [data-antgo-wave]")).toHaveCount(0);
  const root = page.locator("#wave-checkbox").locator("..");
  await root.click();
  await expect(root.locator("[data-antgo-wave-custom]")).toHaveCount(1);
  await root.click();
  await expect(root.locator("[data-antgo-wave-custom]")).toHaveCount(2);
  await page.locator("#wave-option-a").check();
  await expect(
    page
      .locator("#wave-region-group [data-antgo-group-option]")
      .first()
      .locator("[data-antgo-wave-custom]"),
  ).toHaveCount(1);
  await page.locator("#wave-default").click();
  await page.locator("#wave-option-b").check();
  await expect(
    page
      .locator("#wave-region-group [data-antgo-group-option]")
      .nth(1)
      .locator("[data-antgo-wave-default]"),
  ).toHaveCount(1);
  await page.locator("#wave-option-b").uncheck();
  await expect(
    page
      .locator("#wave-region-group [data-antgo-group-option]")
      .nth(1)
      .locator("[data-antgo-wave-default]"),
  ).toHaveCount(1);
  expect(errors).toEqual([]);
});
test("default effects overlap, follow resized targets and remove their nonce styles at completion", async ({
  page,
}) => {
  const errors = await open(page);
  await page.locator("#wave-default").click();
  await fire(page, "wave-region-control", "click");
  await expect(page.locator("#wave-region-control [data-antgo-wave-default]")).toHaveCount(1);
  await fire(page, "wave-region-control", "click");
  await expect(page.locator("#wave-region-control [data-antgo-wave-default]")).toHaveCount(2);
  await page.locator("#wave-theme").click();
  await expect
    .poll(() =>
      page
        .locator("#wave-region-control [data-antgo-wave-default]")
        .first()
        .evaluate((node) => (node as HTMLElement).offsetHeight),
    )
    .toBe(40);
  await expect(page.locator("#wave-region-control [data-antgo-wave]")).toHaveCount(0);
  await expect(
    page.locator('style[data-antgo-component-style^="wave-region-control:wave"]'),
  ).toHaveCount(0);
  expect(errors).toEqual([]);
});
test("region request restores dynamic Wave config and owner replacement clears loop effects", async ({
  page,
}) => {
  const errors = await open(page);
  await page.locator("#wave-loop").click();
  await page.locator("#wave-region-control").click();
  await expect(page.locator("#wave-region-control [data-antgo-wave-custom]")).toHaveCount(1);
  await page.locator("#wave-region-update").fill("disabled");
  await expect(page.locator("#wave-region-control")).toBeDisabled();
  await expect(page.locator("#wave-region-control [data-antgo-wave]")).toHaveCount(0);
  await expect(
    page.locator('style[data-antgo-component-style^="wave-region-control:wave"]'),
  ).toHaveCount(0);
  await page.locator("#wave-region-update").fill("normal");
  await expect(page.locator("#wave-region-control")).toBeEnabled();
  await page.locator("#wave-region-control").click();
  await expect(page.locator("#wave-region-control [data-antgo-wave-custom]")).toHaveCount(1);
  expect(
    await page
      .locator("#wave-region-control [data-antgo-wave-custom]")
      .evaluate((node) => node.getAnimations()[0]?.effect?.getTiming().iterations),
  ).toBe(Infinity);
  expect(errors).toEqual([]);
});
test("public destroy cancels captured RAF and running effects; remount binds one owner", async ({
  page,
}) => {
  const errors = await open(page);
  await pauseFrames(page);
  await fire(page, "wave-region-control", "click");
  await page.evaluate(async () => {
    const src = document.querySelector<HTMLScriptElement>('script[type="module"][src]')?.src;
    if (!src) throw Error("missing runtime");
    const runtime = await import(src),
      root = document.getElementById("wave-region-control");
    if (!root) throw Error("missing root");
    await runtime.destroy(root);
    await runtime.mount(root);
    await runtime.mount(root);
  });
  await frame(page);
  expect((await observed(page)).filter((item) => item.component === "Switch")).toEqual([]);
  await fire(page, "wave-region-control", "click");
  await frame(page);
  await expect(page.locator("#wave-region-control [data-antgo-wave-custom]")).toHaveCount(1);
  await page.evaluate(async () => {
    const src = document.querySelector<HTMLScriptElement>('script[type="module"][src]')?.src;
    if (!src) throw Error("missing runtime");
    const runtime = await import(src);
    await runtime.destroy(document.getElementById("wave-region-control"));
  });
  await expect(page.locator("#wave-region-control [data-antgo-wave]")).toHaveCount(0);
  await expect(
    page.locator('style[data-antgo-component-style^="wave-region-control:wave"]'),
  ).toHaveCount(0);
  expect(errors).toEqual([]);
});
test("an effect plan error reports without a fallback, residual styles or rollback of checked", async ({
  page,
}) => {
  const errors = await open(page),
    config = effect();
  const layer = config.showEffect?.layers[0];
  if (!layer) throw Error("missing layer");
  layer.styles = { width: { op: "literal", value: 123 } };
  await configure(page, "wave-lab", config);
  errors.length = 0;
  await page.locator("#wave-region-control").click();
  await expect.poll(() => errors.join(" ")).toContain("CSS expression width must return a string");
  await expect(page.locator("#wave-region-control")).toHaveAttribute("aria-checked", "true");
  await expect(page.locator("#wave-region-control [data-antgo-wave]")).toHaveCount(0);
  await expect(
    page.locator('style[data-antgo-component-style^="wave-region-control:wave"]'),
  ).toHaveCount(0);
});
test("a later invalid action rolls back the entire Wave object and model transaction", async ({
  page,
}) => {
  const errors = await open(page);
  await configure(page, "wave-lab", { disabled: true, triggerType: "pointerdown" }, [
    { type: "model.toggle", target: "nonexistent-model", data: null },
  ]);
  await expect.poll(() => errors.length).toBeGreaterThan(0);
  errors.length = 0;
  await page.locator("#wave-region-control").click();
  await expect(page.locator("#wave-region-control [data-antgo-wave-custom]")).toHaveCount(1);
  expect(errors).toEqual([]);
});
test("real mobile touch uses pointer triggers and cleans managed effects", {
  tag: "@chromium-only",
}, async ({ browser }) => {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  });
  const page = await context.newPage(),
    errors = await open(page);
  for (const trigger of ["pointerdown", "pointerup"]) {
    const root = page.locator(`#wave-trigger-${trigger}`);
    await root.tap();
    await expect(root.locator("[data-antgo-wave-custom]")).toHaveCount(1);
    const info = (await observed(page)).find(
      (item) => item.themeScope === `wave-trigger-${trigger}-scope`,
    );
    expect(info?.event.isTrusted).toBe(true);
    expect(info?.event.type).toBe(trigger);
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  );
  expect(errors).toEqual([]);
  await context.close();
});

test("nonce stylesheet failure does not leave an effect or revert the successful control change", async ({
  page,
}) => {
  const errors = await open(page);
  await page.evaluate(() => {
    const append = document.head.append;
    document.head.append = function (...nodes: (Node | string)[]) {
      if (
        nodes.some(
          (node) =>
            node instanceof HTMLStyleElement &&
            node.dataset.antgoComponentStyle?.startsWith("wave-region-control:wave"),
        )
      ) {
        document.head.append = append;
        throw Error("wave stylesheet failure");
      }
      append.apply(this, nodes);
    };
  });
  await page.locator("#wave-region-control").click();
  await expect.poll(() => errors.join(" ")).toContain("wave stylesheet failure");
  await expect(page.locator("#wave-region-control")).toHaveAttribute("aria-checked", "true");
  await expect(page.locator("#wave-region-control [data-antgo-wave]")).toHaveCount(0);
  await expect(
    page.locator('style[data-antgo-component-style^="wave-region-control:wave"]'),
  ).toHaveCount(0);
  errors.length = 0;
  await page.locator("#wave-region-control").click();
  await expect(page.locator("#wave-region-control [data-antgo-wave-custom]")).toHaveCount(1);
  expect(errors).toEqual([]);
});
test("an error on a later layer cleans the already created layers and animations", async ({
  page,
}) => {
  const errors = await open(page),
    config = effect();
  const layer = config.showEffect?.layers[0];
  if (!layer || !config.showEffect) throw Error("missing fixture");
  config.showEffect.layers.push(structuredClone(layer));
  await configure(page, "wave-lab", config);
  await page.evaluate(() => {
    const original = Element.prototype.animate;
    let count = 0;
    Element.prototype.animate = function (...args) {
      if (this.parentElement?.id === "wave-region-control" && ++count === 2) {
        Element.prototype.animate = original;
        throw Error("second layer animation failure");
      }
      return original.apply(this, args);
    };
  });
  errors.length = 0;
  await page.locator("#wave-region-control").click();
  await expect.poll(() => errors.join(" ")).toContain("second layer animation failure");
  await expect(page.locator("#wave-region-control [data-antgo-wave]")).toHaveCount(0);
  await expect(
    page.locator('style[data-antgo-component-style^="wave-region-control:wave"]'),
  ).toHaveCount(0);
});
test("Region replacement cancels an earlier captured frame without replaying it", async ({
  page,
}) => {
  const errors = await open(page);
  await pauseFrames(page);
  await fire(page, "wave-region-control", "click");
  await page.locator("#wave-region-update").fill("disabled");
  await expect(page.locator("#wave-region-control")).toHaveAttribute("title", "disabled");
  await frame(page);
  expect((await observed(page)).filter((item) => item.component === "Switch")).toEqual([]);
  await expect(page.locator("#wave-region-control [data-antgo-wave]")).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("Button capture precedes its local self-disable command and keeps the eligible pending effect", async ({
  page,
}) => {
  const errors = await open(page);
  await page.evaluate(async () => {
    const src = document.querySelector<HTMLScriptElement>('script[type="module"][src]')?.src;
    if (!src) throw Error("missing runtime");
    const runtime = await import(src),
      root = document.getElementById("wave-button");
    if (!root) throw Error("missing button");
    await runtime.destroy(root);
    const props = JSON.parse(root.dataset.antgoProps ?? "");
    props.disabledWhen = { op: "ref", model: "wave-control-disabled" };
    props.onClick = {
      kind: "local",
      commands: [{ type: "model.set", target: "wave-control-disabled", data: true }],
    };
    root.dataset.antgoProps = JSON.stringify(props);
    await runtime.mount(root);
  });
  await pauseFrames(page);
  await fire(page, "wave-button", "click");
  await expect(page.locator("#wave-button")).toBeDisabled();
  await frame(page);
  await expect(page.locator("#wave-button [data-antgo-wave-custom]")).toHaveCount(1);
  expect(errors).toEqual([]);
});
test("root DOM disabled property/attribute and native class/ARIA eligibility guards suppress capture", async ({
  page,
}) => {
  const errors = await open(page);
  await configure(page, "wave-lab", { ...effect(), triggerType: "pointerdown" });
  await pauseFrames(page);
  await page.evaluate(() => {
    const root = document.getElementById("wave-button");
    if (root instanceof HTMLButtonElement) root.disabled = true;
  });
  await fire(page, "wave-button", "pointerdown");
  await frame(page);
  await expect(page.locator("#wave-button [data-antgo-wave]")).toHaveCount(0);
  for (const guard of ["disabled", "aria-disabled", "class"]) {
    await page.evaluate((guard) => {
      const root = document.getElementById("wave-checkbox-root");
      if (!root) throw Error("missing checkbox label");
      if (guard === "class") root.classList.add("custom-disabled");
      else root.setAttribute(guard, "true");
    }, guard);
    await fire(page, "wave-checkbox-root", "pointerdown");
    await frame(page);
    await expect(page.locator("#wave-checkbox-root [data-antgo-wave]")).toHaveCount(0);
    await page.evaluate((guard) => {
      const root = document.getElementById("wave-checkbox-root");
      if (guard === "class") root?.classList.remove("custom-disabled");
      else root?.removeAttribute(guard);
    }, guard);
  }
  expect(errors).toEqual([]);
});
test("a newer Wave selection supersedes an older deferred Go-theme plus Wave transaction", async ({
  page,
}) => {
  let release = () => {};
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  let waiting = false,
    delivered = false;
  await page.route("**/actions/theme-compute", async (route) => {
    const response = await route.fetch();
    waiting = true;
    await gate;
    await route.fulfill({ response });
    delivered = true;
  });
  const errors = await open(page);
  await configure(
    page,
    "wave-lab",
    effect({ color: "red" }),
    [
      {
        type: "theme.set",
        target: "wave-lab",
        data: { algorithm: ["go:brand@1"], token: { colorPrimary: "#d85e00" } },
      },
    ],
    "wave-loop",
  );
  await expect.poll(() => waiting).toBe(true);
  await configure(page, "wave-lab", { disabled: true, triggerType: "click" });
  release();
  await expect.poll(() => delivered).toBe(true);
  await page.locator("#wave-region-control").click();
  await expect(page.locator("#wave-region-control [data-antgo-wave]")).toHaveCount(0);
  await expect(page.locator("#wave-region-control")).toHaveCSS("height", "22px");
  expect(errors).toEqual([]);
});

test("the dark Wave example keeps readable labels on its scoped theme background", async ({
  page,
}) => {
  const errors = await open(page);
  await page.locator("#wave-theme").click();
  await expect(page.locator("#wave-panel")).toHaveCSS("background-color", "rgb(20, 20, 20)");
  await expect(page.locator('#wave-checkbox-root [data-antgo-part="checkbox-label"]')).toHaveCSS(
    "color",
    "rgba(255, 255, 255, 0.85)",
  );
  await expect(page.locator("#wave-demo .demo-description h3")).toHaveCSS(
    "color",
    "rgba(0, 0, 0, 0.88)",
  );
  expect(errors).toEqual([]);
});
