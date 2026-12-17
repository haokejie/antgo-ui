import { readFile } from "node:fs/promises";
import path from "node:path";
import { expect, type Page, test } from "../../tools/web/testing";

const node = (page: Page, id: string) => page.locator(`#tooltip-lifetime-${id}`);
const popup = (page: Page, id = "a") => node(page, `${id}-popup`);
const draft = (page: Page, id = "a") => node(page, `${id}-draft`);
async function open(page: Page, implicit = false) {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (e) => {
    if (e.type() === "error") errors.push(e.text());
  });
  await page.goto(
    `/components/tooltip?csp=strict&fixtures=1${implicit ? "&lifetime=implicit" : ""}`,
  );
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
  return errors;
}
async function mode(page: Page, value: string) {
  const revision = await node(page, "members").getAttribute("data-antgo-revision");
  await node(page, "mode").fill(value);
  await expect(node(page, "members")).not.toHaveAttribute("data-antgo-revision", revision ?? "");
}
async function freeze(page: Page) {
  const start = new Date("2026-10-28T00:00:00Z");
  await page.clock.install({ time: start });
  await page.clock.pauseAt(new Date(start.getTime() + 1000));
  await page.evaluate(() => {
    const style = document.createElement("style");
    style.nonce = document.querySelector<HTMLStyleElement>("style[nonce]")?.nonce ?? "";
    style.textContent = ".ant-tooltip-unique-controlled{animation-play-state:paused!important}";
    document.head.append(style);
  });
}
async function finish(page: Page, id = "a") {
  await popup(page, id).evaluate((n) =>
    n.dispatchEvent(new AnimationEvent("animationend", { bubbles: true })),
  );
}
async function show(page: Page, id = "a") {
  await node(page, `show-${id}`).click();
}
async function destroyProvider(page: Page) {
  await page.evaluate(async () => {
    const script = document.querySelector<HTMLScriptElement>('script[type="module"][src]');
    const owner = document.getElementById("tooltip-lifetime-provider-tree");
    if (!script || !owner) throw Error("missing public runtime or Provider");
    const runtime = await import(script.src);
    await runtime.destroy(owner);
    owner.remove();
  });
}

for (const implicit of [false, true]) {
  const provider = implicit ? "config" : "explicit";
  test(`${provider} Provider retains current popup and title context with zero members`, async ({
    page,
  }) => {
    const errors = await open(page, implicit);
    await freeze(page);
    await show(page);
    const before = await popup(page).elementHandle();
    const input = await draft(page).elementHandle();
    await draft(page).fill("preserved provider draft");
    await draft(page).evaluate((n) => {
      n.focus();
      (n as HTMLInputElement).setSelectionRange(2, 9);
    });
    await expect(draft(page)).toHaveCSS("font-size", "14px");
    await mode(page, "empty");
    await expect(popup(page)).toBeVisible();
    await page.clock.runFor(1100);
    expect(
      await before?.evaluate((n) => n === document.getElementById("tooltip-lifetime-a-popup")),
    ).toBe(true);
    expect(
      await input?.evaluate((n) => n === document.getElementById("tooltip-lifetime-a-draft")),
    ).toBe(true);
    await expect(draft(page)).toHaveValue("preserved provider draft");
    expect(
      await draft(page).evaluate((n) => [
        (n as HTMLInputElement).selectionStart,
        (n as HTMLInputElement).selectionEnd,
      ]),
    ).toEqual([2, 9]);
    await node(page, "theme").click();
    await page.clock.runFor(300);
    await expect(draft(page)).toHaveCSS("font-size", "20px");
    await expect(draft(page)).toHaveCSS("color", "rgb(0, 153, 170)");
    await destroyProvider(page);
    await expect(popup(page)).toHaveCount(0);
    await expect(
      page.locator('style[data-antgo-component-style^="tooltip-lifetime-a:"]'),
    ).toHaveCount(0);
    expect(errors).toEqual([]);
  });
  test(`${provider} Provider retains pending handoff when every member and theme exits`, async ({
    page,
  }) => {
    const errors = await open(page, implicit);
    await freeze(page);
    await mode(page, "theme");
    await show(page);
    await show(page, "b");
    const before = await popup(page).elementHandle();
    const position = await popup(page).evaluate((n) => {
      const style = getComputedStyle(n);
      return { left: style.left, top: style.top };
    });
    await mode(page, "empty");
    await finish(page);
    await expect(popup(page, "b")).toBeVisible();
    for (const surface of [
      popup(page, "b"),
      page.locator('[data-antgo-tooltip-unique="tooltip-lifetime-b"]'),
    ]) {
      await expect(surface).toHaveCSS("left", position.left);
      await expect(surface).toHaveCSS("top", position.top);
    }
    expect(
      await before?.evaluate((n) => n === document.getElementById("tooltip-lifetime-b-popup")),
    ).toBe(true);
    await expect(popup(page, "b")).toHaveClass(/tooltip-lifetime-b-vars/);
    await expect(draft(page, "b")).toHaveCSS("font-size", "14px");
    await expect(page.locator('[data-antgo-theme-style="tooltip-lifetime-b-theme"]')).toHaveCount(
      0,
    );
    await page.clock.runFor(1100);
    await expect(page.locator('[data-antgo-tooltip-unique="tooltip-lifetime-b"]')).toHaveCSS(
      "background-color",
      "rgba(0, 0, 0, 0)",
    );
    await destroyProvider(page);
    expect(errors).toEqual([]);
  });
  test(`${provider} Provider retains hidden presentation after members exit`, async ({ page }) => {
    const errors = await open(page, implicit);
    await freeze(page);
    await show(page);
    await finish(page);
    await node(page, "hide").click();
    await finish(page);
    const before = await popup(page).elementHandle();
    await mode(page, "empty");
    await expect(popup(page)).toHaveClass(/ant-tooltip-hidden/);
    expect(
      await before?.evaluate((n) => n === document.getElementById("tooltip-lifetime-a-popup")),
    ).toBe(true);
    await destroyProvider(page);
    expect(errors).toEqual([]);
  });
  for (const removeProvider of [false, true])
    test(`${provider} shared delay ${removeProvider ? "cancels on Provider exit" : "survives zero members"}`, async ({
      page,
    }) => {
      const errors = await open(page, implicit);
      await mode(page, "delay");
      await freeze(page);
      await show(page);
      await expect(popup(page)).toHaveCount(0);
      if (removeProvider) await destroyProvider(page);
      else await mode(page, "empty");
      await page.clock.runFor(220);
      await expect(popup(page)).toHaveCount(removeProvider ? 0 : 1);
      if (!removeProvider) {
        await expect(popup(page)).toBeVisible();
        await destroyProvider(page);
      }
      await page.clock.runFor(2000);
      await expect(popup(page)).toHaveCount(0);
      expect(errors).toEqual([]);
    });
  test(`${provider} readded members reuse the retained physical popup`, async ({ page }) => {
    const errors = await open(page, implicit);
    await freeze(page);
    await show(page);
    await finish(page);
    const before = await popup(page).elementHandle();
    await mode(page, "empty");
    await mode(page, "initial");
    await show(page, "b");
    await expect(popup(page, "b")).toBeVisible();
    expect(
      await before?.evaluate((n) => n === document.getElementById("tooltip-lifetime-b-popup")),
    ).toBe(true);
    expect(errors).toEqual([]);
  });
}

test("request semantic class and style survive raw close and same-key resolver replacement", async ({
  page,
}) => {
  const errors = await open(page);
  await freeze(page);
  await show(page);
  await finish(page);
  await expect(popup(page)).toHaveClass(/tooltip-lifetime-a-open-p0/);
  await mode(page, "semantic");
  await expect(node(page, "a")).toHaveAttribute("data-antgo-props", /tooltip-lifetime-a-open-p1/);
  await expect(popup(page)).toHaveClass(/tooltip-lifetime-a-open-p0/);
  await node(page, "hide").click();
  await finish(page);
  await expect(popup(page)).toHaveClass(/tooltip-lifetime-a-open-p0/);
  await expect(node(page, "a-content")).toHaveCSS("background-color", "rgb(51, 85, 119)");
  expect(errors).toEqual([]);
});

test("pending semantic parameters remain request snapshots after a resolver replacement", async ({
  page,
}) => {
  const native = JSON.parse(
    await readFile(path.resolve(__dirname, "../conformance/tooltip-unique-lifecycle.json"), "utf8"),
  );
  expect(
    native.cases.find((v: { id: string }) => v.id === "semantic-pending-styles").errors,
  ).toEqual([]);
  expect(native.cases).toHaveLength(18);
  const stable = native.stableSupplement
    .find((v: { id: string }) => v.id === "semantic-pending-styles")
    .milestones.find(
      (v: { milestone: string }) => v.milestone === "after-native-CSSTransition-finished",
    );
  const expected = stable.roles[0].containerComputed;
  expect(stable.roles[0].rootClasses).toContain("root-b-open-p0");
  const errors = await open(page);
  await freeze(page);
  await show(page);
  await show(page, "b");
  await mode(page, "semantic");
  await finish(page);
  await expect(popup(page, "b")).toHaveClass(/tooltip-lifetime-b-open-p0/);
  await expect(node(page, "b-content")).toHaveCSS("background-color", expected.background);
  await expect(node(page, "b-content")).toHaveCSS("font-size", expected.fontSize);
  await expect(node(page, "b-content")).toHaveCSS("font-weight", expected.fontWeight);
  expect(errors).toEqual([]);
});

for (const implicit of [false, true]) {
  const provider = implicit ? "config" : "explicit";
  test(`${provider} Provider same-key Region replacement remounts its retained title children`, async ({
    page,
  }) => {
    const errors = await open(page, implicit);
    await freeze(page);
    await show(page);
    await finish(page);
    await draft(page).fill("retained owner draft");
    await mode(page, "empty");
    const before = await draft(page).elementHandle();
    const revision = await node(page, "owner").getAttribute("data-antgo-revision");
    await node(page, "mode").fill(implicit ? "owner-implicit" : "owner");
    await expect(node(page, "owner")).not.toHaveAttribute("data-antgo-revision", revision ?? "");
    await expect(draft(page)).toHaveValue("retained owner draft");
    expect(
      await before?.evaluate((n) => n === document.getElementById("tooltip-lifetime-a-draft")),
    ).toBe(true);
    await draft(page).fill("the remounted input still handles edits");
    await node(page, "mode").fill(implicit ? "owner-implicit-reset" : "owner-reset");
    await expect(popup(page)).toHaveCount(0);
    await page.clock.runFor(2000);
    expect(errors).toEqual([]);
  });
  test(`${provider} retained Provider replacement failure restores actual popup, draft and styles`, async ({
    page,
  }) => {
    const errors = await open(page, implicit);
    await freeze(page);
    await show(page);
    await finish(page);
    await draft(page).fill("rollback owner draft");
    await mode(page, "empty");
    const before = await draft(page).elementHandle();
    const styles = await page
      .locator("head style")
      .evaluateAll((nodes) => nodes.map((n) => ({ id: n.id, text: n.textContent })));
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
          this.id === "tooltip-lifetime-a-draft" &&
          name === "input"
        ) {
          EventTarget.prototype.addEventListener = original;
          throw Error("retained Provider remount deliberate failure");
        }
      };
    });
    await node(page, "mode").fill(implicit ? "owner-implicit" : "owner");
    await expect.poll(() => errors.length).toBe(1);
    expect(errors[0]).toContain("retained Provider remount deliberate failure");
    await expect(node(page, "owner")).toHaveAttribute("data-antgo-revision", "1");
    expect(
      await before?.evaluate((n) => n === document.getElementById("tooltip-lifetime-a-draft")),
    ).toBe(true);
    await expect(draft(page)).toHaveValue("rollback owner draft");
    expect(
      await page
        .locator("head style")
        .evaluateAll((nodes) => nodes.map((n) => ({ id: n.id, text: n.textContent }))),
    ).toEqual(styles);
    await draft(page).fill("restored edit");
    await destroyProvider(page);
    await expect(popup(page)).toHaveCount(0);
    expect(errors).toHaveLength(1);
  });
}

for (const implicit of [false, true])
  test(`${implicit ? "config" : "explicit"} retained popup keeps native geometry when its detached target becomes invisible`, async ({
    page,
  }) => {
    const native = JSON.parse(
      await readFile(
        path.resolve(__dirname, "../conformance/tooltip-unique-geometry.json"),
        "utf8",
      ),
    );
    expect(native.cases).toHaveLength(2);
    const vector = native.cases.find((v: { id: string }) =>
      v.id.startsWith(implicit ? "config-" : "explicit-"),
    );
    expect(vector.errors).toEqual([]);
    const nativePositions = vector.states
      .filter((s: { popup: object | null }) => s.popup !== null)
      .map((s: { popup: { left: string; top: string } }) => [s.popup.left, s.popup.top]);
    expect(nativePositions.length).toBeGreaterThanOrEqual(4);
    expect(
      nativePositions.every(
        (p: string[]) => JSON.stringify(p) === JSON.stringify(nativePositions[0]),
      ),
    ).toBe(true);
    await page.setViewportSize({ width: 390, height: 844 });
    const errors = await open(page, implicit);
    await mode(page, "theme");
    await freeze(page);
    await page.evaluate(() => {
      const style = document.createElement("style");
      style.nonce = document.querySelector<HTMLStyleElement>("style[nonce]")?.nonce ?? "";
      style.textContent =
        "#tooltip-lifetime-a-trigger{position:fixed;left:120px;top:180px;width:140px;height:36px}";
      document.head.append(style);
    });
    await show(page);
    await finish(page);
    await page.clock.runFor(1100);
    await draft(page).fill("native geometry draft");
    await draft(page).evaluate((n) => (n as HTMLInputElement).setSelectionRange(2, 9));
    const input = await draft(page).elementHandle();
    const position = () =>
      popup(page).evaluate((n) => {
        const style = getComputedStyle(n);
        return { left: style.left, top: style.top };
      });
    const before = await position();
    const bounds = await popup(page).boundingBox();
    expect(bounds?.x).toBeGreaterThanOrEqual(0);
    expect(bounds?.y).toBeGreaterThanOrEqual(0);
    expect(
      await node(page, "a-trigger").evaluate((n) => {
        if (!(n instanceof HTMLElement)) throw Error("expected HTML trigger");
        return n.offsetParent;
      }),
    ).toBeNull();
    await mode(page, "empty");
    await page.clock.runFor(100);
    expect(await position()).toEqual(before);
    await node(page, "theme").click();
    await page.clock.runFor(300);
    await expect(draft(page)).toHaveCSS("font-size", "20px");
    await page.evaluate(() => window.dispatchEvent(new Event("resize")));
    await page.clock.runFor(100);
    expect(await position()).toEqual(before);
    const dimensions = await popup(page).evaluate((n) => {
      const back = document.querySelector<HTMLElement>(
        '[data-antgo-tooltip-unique="tooltip-lifetime-a"]',
      );
      if (!back) throw Error("missing shared background");
      const popup = n.getBoundingClientRect(),
        background = back.getBoundingClientRect();
      return {
        width: Math.abs(popup.width - background.width),
        height: Math.abs(popup.height - background.height),
      };
    });
    expect(dimensions.width).toBeLessThan(1);
    expect(dimensions.height).toBeLessThan(1);
    expect(
      await input?.evaluate((n) => n === document.getElementById("tooltip-lifetime-a-draft")),
    ).toBe(true);
    expect(
      await draft(page).evaluate((n) => [
        (n as HTMLInputElement).selectionStart,
        (n as HTMLInputElement).selectionEnd,
      ]),
    ).toEqual([2, 9]);
    await expect(draft(page)).toHaveValue("native geometry draft");
    await destroyProvider(page);
    expect(errors).toEqual([]);
  });
