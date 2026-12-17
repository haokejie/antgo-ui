import { readFile } from "node:fs/promises";
import path from "node:path";
import { expect, type Page, test } from "../../tools/web/testing";

type NativeState = {
  label: string;
  arrowCount?: number;
  popup: { classes: string; style: string; zIndex: string } | null;
  back: { background: string; zIndex: string } | null;
};
type Oracle = { cases: { id: string; expected: NativeState[] }[] };
type Surface = {
  expected: {
    label: string;
    popup: { fontSize: string; color: string };
    role: { fontSize: string };
  }[];
};
const oracle = async (name = "requests") =>
  JSON.parse(
    await readFile(path.resolve(__dirname, `../conformance/tooltip-unique-${name}.json`), "utf8"),
  ) as Oracle;
const node = (page: Page, id: string) => page.locator(`#${id}`);
const popup = (page: Page, id: string) => node(page, `${id}-popup`);
const back = (page: Page, id: string) => page.locator(`[data-antgo-tooltip-unique="${id}"]`);
async function open(page: Page, explicit = false) {
  page.setDefaultTimeout(5000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (e) => {
    if (e.type() === "error") errors.push(e.text());
  });
  await page.goto(`/components/tooltip?csp=strict&fixtures=1${explicit ? "&actorz=explicit" : ""}`);
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
  await node(page, "tooltip-actor-demo").scrollIntoViewIfNeeded();
  const start = new Date("2026-10-28T00:00:00Z");
  await page.clock.install({ time: start });
  await page.clock.pauseAt(new Date(start.getTime() + 1000));
  await page.evaluate(() => {
    const style = document.createElement("style");
    style.nonce = document.querySelector<HTMLStyleElement>("style[nonce]")?.nonce ?? "";
    style.textContent = ".ant-tooltip-unique-controlled{animation-play-state:paused!important}";
    document.head.append(style);
  });
  return errors;
}
async function mode(page: Page, group: "request" | "actor", value: string, replace = true) {
  await test.step(`${group} mode ${value}`, async () => {
    const region = node(page, `tooltip-${group}-members`);
    const before = await region.getAttribute("data-antgo-revision");
    const response = page.waitForResponse((r) => r.url().includes(`/actions/tooltip-${group}`));
    await node(page, `tooltip-${group}-mode`).fill(value);
    expect((await response).ok()).toBe(true);
    if (replace) await expect(region).not.toHaveAttribute("data-antgo-revision", before ?? "");
  });
}
async function finish(page: Page, id: string) {
  await popup(page, id).evaluate((n) =>
    n.dispatchEvent(new AnimationEvent("animationend", { bubbles: true })),
  );
}
async function facts(page: Page, id: string) {
  return popup(page, id).evaluate((n) => {
    const s = getComputedStyle(n);
    return { classes: n.className, left: s.left, top: s.top, zIndex: s.zIndex };
  });
}

for (const [field, nativeField] of [
  ["placement", "placement"],
  ["align", "align"],
  ["prefix", "prefixCls"],
  ["root-class", "rootClassName"],
  ["motion", "motion"],
  ["color", "color"],
  ["arrow", "arrow"],
  ["z-index", "zIndex"],
]) {
  test(`Unique ${field} uses pending and steady request snapshot until reopen`, async ({
    page,
  }) => {
    const vector = (await oracle()).cases.find(
      (c) => c.id === `pending-steady-reopen-${nativeField}`,
    );
    if (!vector) throw Error("missing independent native vector");
    const expected = (label: string) => {
      const s = vector.expected.find((s) => s.label === label);
      if (!s?.popup || !s.back) throw Error(`missing native state ${label}`);
      return { ...s, popup: s.popup, back: s.back };
    };
    const errors = await open(page);
    await mode(page, "request", `${field}-0`);
    await node(page, "tooltip-request-show-a").click();
    const shared = await popup(page, "tooltip-request-a").elementHandle();
    await node(page, "tooltip-request-show-b").click();
    await mode(page, "request", `${field}-1`);
    await finish(page, "tooltip-request-a");
    const id = "tooltip-request-b";
    await expect(popup(page, id)).toBeVisible();
    expect(
      await shared?.evaluate((n) => n === document.getElementById("tooltip-request-b-popup")),
    ).toBe(true);
    const original = await facts(page, id);
    const frozen = expected("handoff-B-stable-after-A-end");
    const fresh = expected("B-reopen-active-uses-new-request");
    await expect(popup(page, id)).toHaveCSS("z-index", frozen.popup.zIndex);
    if (field === "color")
      await expect(back(page, id)).toHaveCSS("background-color", frozen.back.background);
    await mode(page, "request", field);
    expect(await facts(page, id)).toEqual(original);
    await node(page, "tooltip-request-hide").click();
    await expect(popup(page, id)).toHaveClass(/leave-active/);
    await finish(page, id);
    await expect(popup(page, id)).toBeHidden();
    await node(page, "tooltip-request-show-b").click();
    await expect(popup(page, id)).toBeVisible();
    const reopened = await facts(page, id);
    await expect(popup(page, id)).toHaveCSS("z-index", fresh.popup.zIndex);
    const nativeClasses = fresh.popup.classes.split(" ");
    if (field === "placement" || field === "prefix") {
      const placement = nativeClasses.find((c) => c.includes("-placement-"));
      expect(reopened.classes.split(" ")).toContain(placement);
    }
    if (field === "root-class") expect(reopened.classes.split(" ")).toContain("root-phase-2");
    if (field === "motion")
      expect(reopened.classes.split(" ")).toContain("native58-motion-two-enter-active");
    if (field === "color")
      await expect(back(page, id)).toHaveCSS("background-color", fresh.back.background);
    if (field === "align" || field === "arrow") {
      const inset = (s: NativeState) => {
        const match = s.popup?.style.match(/inset: ([\d.-]+)px auto auto ([\d.-]+)px/);
        if (!match) throw Error("native inset unavailable");
        return { top: Number(match[1]), left: Number(match[2]) };
      };
      const before = inset(frozen),
        after = inset(fresh);
      expect(parseFloat(reopened.top) - parseFloat(original.top)).toBeCloseTo(
        after.top - before.top,
        1,
      );
      expect(parseFloat(reopened.left) - parseFloat(original.left)).toBeCloseTo(
        after.left - before.left,
        1,
      );
    }
    await expect(popup(page, id).locator('[data-antgo-semantic-part="arrow"]')).toHaveCount(
      fresh.arrowCount ?? -1,
    );
    expect(errors).toEqual([]);
  });
}

for (const explicit of [false, true]) {
  test(`retired sole Bind owner keeps original callbacks and ${explicit ? "explicit" : "default"} layer`, async ({
    page,
  }) => {
    const vector = (await oracle()).cases.find(
      (c) =>
        c.id ===
        (explicit
          ? "current-removed-explicit-zIndex1111"
          : "current-removed-events-controlled-none"),
    );
    if (!vector) throw Error("missing native retired vector");
    const errors = await open(page, explicit);
    const surface = JSON.parse(
      await readFile(path.resolve(__dirname, "../conformance/tooltip-unique-surface.json"), "utf8"),
    ) as Surface;
    const alive = surface.expected[0],
      removed = surface.expected[1];
    if (!alive || !removed) throw Error("missing native component-global variable states");
    await mode(page, "actor", "show", false);
    const id = "tooltip-actor-b";
    await expect(popup(page, id)).toBeVisible();
    await finish(page, id);
    await expect(popup(page, id)).toHaveCSS("font-size", alive.popup.fontSize);
    await expect(popup(page, id)).toHaveCSS("color", alive.popup.color);
    const original = await popup(page, id).elementHandle();
    await mode(page, "actor", "empty");
    await expect(popup(page, id)).toHaveCSS("font-size", removed.popup.fontSize);
    await expect(popup(page, id)).toHaveCSS("color", removed.popup.color);
    await expect(node(page, `${id}-content`)).toHaveCSS("font-size", removed.role.fontSize);
    const expected = vector.expected.find(
      (s) => s.label === (explicit ? "explicit-after-removal" : "A-removed-stable"),
    );
    if (!expected?.popup || !expected.back) throw Error("missing retired layer state");
    await expect(popup(page, id)).toHaveCSS("z-index", expected.popup.zIndex);
    await expect(back(page, id)).toHaveCSS("z-index", expected.back.zIndex);
    const portal = node(page, "tooltip-actor-portal-g1");
    await portal.scrollIntoViewIfNeeded();
    const hit = await portal.evaluate((n) => {
      const r = n.getBoundingClientRect();
      const top = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
      return {
        button: top === n || (!!top && n.contains(top)),
        back: top?.hasAttribute("data-antgo-tooltip-unique"),
      };
    });
    expect(hit.button).toBe(explicit);
    if (explicit) {
      await portal.click();
      await expect(node(page, "tooltip-actor-reply")).toHaveValue("portal:g1");
    } else expect(hit.back).toBe(true);
    const callbacks: string[] = [];
    page.on("request", (r) => {
      if (r.url().endsWith("/actions/tooltip-actor-g1")) callbacks.push(r.postData() ?? "");
    });
    for (let i = 0; i < 2; i++) {
      await page.keyboard.press("Escape");
      await expect.poll(() => callbacks.length).toBe(i + 1);
      await expect(node(page, "tooltip-actor-reply")).toHaveValue("g1:false");
    }
    await expect(popup(page, id)).toBeVisible();
    expect(
      await original?.evaluate((n) => n === document.getElementById("tooltip-actor-b-popup")),
    ).toBe(true);
    expect(errors).toEqual([]);
  });
}

for (const pending of [false, true]) {
  test(`re-added same ID and key does not replace retired ${pending ? "pending" : "current"} actor`, async ({
    page,
  }) => {
    expect(
      (await oracle("identity")).cases.find(
        (c) => c.id === `same-ID-readd-${pending ? "pending" : "current"}`,
      ),
    ).toBeTruthy();
    const errors = await open(page, true);
    if (pending) {
      await mode(page, "actor", "pair");
      await mode(page, "actor", "show-a", false);
      await expect(popup(page, "tooltip-actor-a")).toBeVisible();
    }
    await mode(page, "actor", "show", false);
    if (!pending) await expect(popup(page, "tooltip-actor-b")).toBeVisible();
    const oldTarget = await node(page, "tooltip-actor-b-trigger").elementHandle();
    const oldToken = await node(page, "tooltip-actor-b").getAttribute("data-antgo-instance");
    await mode(page, "actor", pending ? "only-a" : "empty");
    await mode(page, "actor", pending ? "pair-g2" : "g2");
    expect(await node(page, "tooltip-actor-b").getAttribute("data-antgo-instance")).not.toBe(
      oldToken,
    );
    expect(await oldTarget?.evaluate((n) => n.isConnected)).toBe(false);
    if (pending) await finish(page, "tooltip-actor-a");
    const id = "tooltip-actor-b";
    await expect(popup(page, id)).toContainText("实例 g1");
    await expect(popup(page, id)).toHaveCSS("border-width", "1px");
    await node(page, "tooltip-actor-draft-g1").fill("旧实例草稿");
    await node(page, "tooltip-actor-portal-g1").click();
    await expect(node(page, "tooltip-actor-reply")).toHaveValue("portal:g1");
    await page.keyboard.press("Escape");
    await expect(node(page, "tooltip-actor-reply")).toHaveValue("g1:false");
    await expect(popup(page, id)).toBeVisible();
    const shared = await popup(page, id).elementHandle();
    await finish(page, id);
    await mode(page, "actor", "show", false);
    await expect(popup(page, id)).toContainText("实例 g2");
    await expect(popup(page, id)).toHaveCSS("border-width", "5px");
    expect(
      await shared?.evaluate((n) => n === document.getElementById("tooltip-actor-b-popup")),
    ).toBe(true);
    await expect(node(page, "tooltip-actor-draft-g1")).toHaveCount(0);
    await mode(page, "actor", "hide", false);
    await finish(page, id);
    await expect(popup(page, id)).toBeHidden();
    expect(errors).toEqual([]);
  });
}

test("failed same-ID actor handoff restores the retired portal, draft and styles", async ({
  page,
}) => {
  const errors = await open(page, true);
  await mode(page, "actor", "show", false);
  const id = "tooltip-actor-b";
  await expect(popup(page, id)).toBeVisible();
  await finish(page, id);
  await node(page, "tooltip-actor-draft-g1").fill("故障前草稿");
  const shared = await popup(page, id).elementHandle();
  const input = await node(page, "tooltip-actor-draft-g1").elementHandle();
  await mode(page, "actor", "empty");
  await mode(page, "actor", "g2");
  const styles = () =>
    page
      .locator("head style")
      .evaluateAll((nodes) => nodes.map((n) => ({ id: n.id, text: n.textContent })));
  const before = await styles();
  await page.evaluate(() => {
    const original = Element.prototype.replaceChildren;
    const state = window as Window & { tooltip58Undo?: () => void; tooltip58Injected?: boolean };
    state.tooltip58Injected = false;
    state.tooltip58Undo = () => {
      Element.prototype.replaceChildren = original;
    };
    Element.prototype.replaceChildren = function (...children: (Node | string)[]) {
      original.apply(this, children);
      if (this.id === "tooltip-actor-b-popup" && !state.tooltip58Injected) {
        state.tooltip58Injected = true;
        throw Error("tooltip58 deliberate actor handoff failure");
      }
    };
  });
  try {
    await mode(page, "actor", "show", false);
    await expect
      .poll(() => errors.join("\n"))
      .toContain("tooltip58 deliberate actor handoff failure");
  } finally {
    await page.evaluate(() => {
      const state = window as Window & { tooltip58Undo?: () => void };
      state.tooltip58Undo?.();
      delete state.tooltip58Undo;
    });
  }
  expect(await styles()).toEqual(before);
  expect(
    await shared?.evaluate((n) => n === document.getElementById("tooltip-actor-b-popup")),
  ).toBe(true);
  expect(
    await input?.evaluate((n) => n === document.getElementById("tooltip-actor-draft-g1")),
  ).toBe(true);
  await expect(node(page, "tooltip-actor-draft-g1")).toHaveValue("故障前草稿");
  await expect(popup(page, id)).toHaveCSS("border-width", "1px");
  await node(page, "tooltip-actor-portal-g1").click();
  await expect(node(page, "tooltip-actor-reply")).toHaveValue("portal:g1");
  await mode(page, "actor", "hide", false);
  await mode(page, "actor", "show", false);
  await expect(popup(page, id)).toContainText("实例 g2");
  await expect(popup(page, id)).toHaveCSS("border-width", "5px");
});

test("after-remove prefix rule failure restores the previous request stylesheet", async ({
  page,
}) => {
  const errors = await open(page);
  const id = "tooltip-request-b";
  await mode(page, "request", "prefix-1");
  await node(page, "tooltip-request-show-b").click();
  await expect(popup(page, id)).toBeVisible();
  await finish(page, id);
  await mode(page, "request", "prefix");
  await node(page, "tooltip-request-hide").click();
  await finish(page, id);
  const styles = () =>
    page
      .locator("head style")
      .evaluateAll((nodes) => nodes.map((n) => ({ id: n.id, text: n.textContent })));
  const before = await styles();
  await page.evaluate(() => {
    const node = [
      ...document.querySelectorAll<HTMLStyleElement>("style[data-antgo-shared-style]"),
    ].find((n) => n.textContent?.includes("next-tooltip"));
    if (!node) throw Error("missing previous prefix rule owner");
    const original = Element.prototype.remove;
    const state = window as Window & { tooltip58Undo?: () => void; tooltip58Injected?: boolean };
    state.tooltip58Injected = false;
    state.tooltip58Undo = () => {
      Element.prototype.remove = original;
    };
    Element.prototype.remove = function () {
      original.call(this);
      if (this === node && !state.tooltip58Injected) {
        state.tooltip58Injected = true;
        throw Error("tooltip58 deliberate after-remove prefix failure");
      }
    };
  });
  try {
    await node(page, "tooltip-request-show-b").click();
    await expect
      .poll(() => errors.join("\n"))
      .toContain("tooltip58 deliberate after-remove prefix failure");
  } finally {
    await page.evaluate(() => {
      const state = window as Window & { tooltip58Undo?: () => void };
      state.tooltip58Undo?.();
      delete state.tooltip58Undo;
    });
  }
  expect(await styles()).toEqual(before);
  await expect(popup(page, id)).toHaveClass(/next-tooltip/);
  await expect(popup(page, id)).toHaveCSS("position", "absolute");
  await expect(popup(page, id)).toBeHidden();
  await node(page, "tooltip-request-show-b").click();
  await expect(popup(page, id)).toHaveClass(/last-tooltip/);
  await expect(popup(page, id)).toBeVisible();
});

test("live Bind owner accepts Escape and hides its Unique presentation", async ({ page }) => {
  const errors = await open(page);
  await mode(page, "actor", "show", false);
  await expect(popup(page, "tooltip-actor-b")).toBeVisible();
  await finish(page, "tooltip-actor-b");
  await page.keyboard.press("Escape");
  await expect(node(page, "tooltip-actor-reply")).toHaveValue("g1:false");
  await finish(page, "tooltip-actor-b");
  await expect(popup(page, "tooltip-actor-b")).toBeHidden();
  expect(errors).toEqual([]);
});

for (const unique of [false, true]) {
  test(`${unique ? "Unique" : "ordinary"} popup hover follows native trigger leave contract`, async ({
    page,
  }) => {
    const vector = (await oracle()).cases.find(
      (c) => c.id === `live-hover-pointer-flow-${unique ? "unique" : "ordinary"}`,
    );
    if (!vector) throw Error("missing native hover vector");
    const errors = await open(page);
    const id = `tooltip-hover-${unique ? "unique" : "ordinary"}`;
    await node(page, `${id}-trigger`).hover();
    await expect(popup(page, id)).toBeVisible();
    await page.clock.runFor(1100);
    const rect = await popup(page, id).boundingBox();
    if (!rect) throw Error("missing popup rect");
    await page.mouse.move(rect.x + rect.width / 2, rect.y + rect.height / 2);
    await page.clock.runFor(1500);
    if (unique) await expect(popup(page, id)).toBeHidden();
    else await expect(popup(page, id)).toBeVisible();
    expect(errors).toEqual([]);
  });
}
