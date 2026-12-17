import { configuration } from "../../internal/browser/shared/configuration";
import { expect, type Page, recordConsoleError, test } from "../../tools/web/testing";

type FaultState = {
  root: HTMLElement;
  more: HTMLElement;
  rootHTML: string;
  headHTML: string;
  headNodes: Node[];
  bodyNodes: Node[];
  hits: number;
  connectedAtThrow: boolean;
  restore: () => void;
};
declare global {
  interface Window {
    __tabsMoreFault?: FaultState;
  }
}
async function open(page: Page) {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    recordConsoleError(message, errors);
  });
  const response = await page.goto("/components/tabs?csp=strict&fixtures=1");
  expect(response?.status()).toBe(200);
  expect(response?.headers()["content-security-policy"]).toContain("style-src-attr 'none'");
  await expect(page).toHaveTitle("Tabs 标签页 · AntGo UI");
  await expect(page.locator("h1")).toHaveText("Tabs 标签页");
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
  return errors;
}
async function frames(page: Page) {
  await page.evaluate(async () => {
    await new Promise<void>((resolve) =>
      requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
    );
    await Promise.all(
      document.getAnimations().map((animation) => animation.finished.catch(() => {})),
    );
    await new Promise<void>((resolve) =>
      requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
    );
  });
}
async function csp(page: Page) {
  await expect(page.locator("[style]")).toHaveCount(0);
  const nonces = await page.evaluate(() => {
    const config = document.getElementById("antgo-config");
    if (!(config instanceof HTMLScriptElement) || !config.nonce) throw Error("missing CSP nonce");
    return [...document.head.querySelectorAll("style")].map((node) => node.nonce === config.nonce);
  });
  expect(nonces.length).toBeGreaterThan(0);
  expect(nonces.every(Boolean)).toBe(true);
}
const popup = (page: Page, id: string) => page.locator(`[data-antgo-tabs-popup="${id}"]`);

for (const fault of ["portal", "captured-style"] as const)
  test(`Tabs More ${fault} append after-original failure restores the complete caller before retry`, async ({
    page,
  }) => {
    const errors = await open(page);
    const rootID = "tabs-overflow";
    const more = page.locator(`#${rootID}-more`);
    await more.focus();
    await frames(page);
    await expect(popup(page, rootID)).toHaveCount(0);
    const message = `tabs More ${fault} append after-original fault`;
    await page.evaluate(
      ({ fault, message, rootID }) => {
        const root = document.getElementById(rootID);
        const more = document.getElementById(`${rootID}-more`);
        if (!(root instanceof HTMLElement) || !(more instanceof HTMLElement))
          throw Error("missing Tabs fault caller");
        const host = fault === "portal" ? document.body : document.head;
        const descriptor = Object.getOwnPropertyDescriptor(host, "append");
        const append = host.append;
        const restore = () => {
          if (descriptor) Object.defineProperty(host, "append", descriptor);
          else Reflect.deleteProperty(host, "append");
        };
        const state: FaultState = {
          root,
          more,
          rootHTML: root.outerHTML,
          headHTML: document.head.innerHTML,
          headNodes: [...document.head.childNodes],
          bodyNodes: [...document.body.childNodes],
          hits: 0,
          connectedAtThrow: false,
          restore,
        };
        window.__tabsMoreFault = state;
        host.append = function (this: HTMLElement, ...nodes: (Node | string)[]) {
          append.apply(this, nodes);
          const target = nodes.find((node) => {
            if (!(node instanceof HTMLElement)) return false;
            if (fault === "portal")
              return (
                node.dataset.antgoTabsPopup === rootID ||
                !!node.querySelector(`[data-antgo-tabs-popup="${rootID}"]`)
              );
            return (
              node instanceof HTMLStyleElement &&
              node.dataset.antgoComponentStyle === `${rootID}:motion:captured-theme-popup`
            );
          });
          if (!(target instanceof HTMLElement)) return;
          state.hits++;
          state.connectedAtThrow = target.isConnected;
          restore();
          throw Error(message);
        };
      },
      { fault, message, rootID },
    );
    try {
      // This enters synchronously through the real More keyboard handler; no delayed
      // hover intent or already-published button transaction is rolled back by assertion.
      await page.keyboard.press("ArrowDown");
      await expect.poll(() => errors.some((error) => error.includes(message))).toBe(true);
      await frames(page);
      const restored = await page.evaluate(() => {
        const state = window.__tabsMoreFault;
        if (!state) throw Error("missing Tabs append checkpoint");
        return {
          hits: state.hits,
          connectedAtThrow: state.connectedAtThrow,
          rootSame: state.root === document.getElementById("tabs-overflow"),
          moreSame: state.more === document.getElementById("tabs-overflow-more"),
          rootHTML: state.root.outerHTML === state.rootHTML,
          headHTML: document.head.innerHTML === state.headHTML,
          headNodes:
            state.headNodes.length === document.head.childNodes.length &&
            state.headNodes.every((node, index) => node === document.head.childNodes[index]),
          bodyNodes:
            state.bodyNodes.length === document.body.childNodes.length &&
            state.bodyNodes.every((node, index) => node === document.body.childNodes[index]),
          focus: document.activeElement?.id,
        };
      });
      expect(restored).toEqual({
        hits: 1,
        connectedAtThrow: true,
        rootSame: true,
        moreSame: true,
        rootHTML: true,
        headHTML: true,
        headNodes: true,
        bodyNodes: true,
        focus: `${rootID}-more`,
      });
      await expect(popup(page, rootID)).toHaveCount(0);
      await expect(
        page.locator(`style[data-antgo-component-style="${rootID}:motion:captured-theme-popup"]`),
      ).toHaveCount(0);
      await expect(more).toHaveAttribute("aria-expanded", "false");
      await more.focus();
      await page.keyboard.press("ArrowDown");
      await expect(popup(page, rootID)).toHaveCount(1);
      await expect(popup(page, rootID).getByRole("listbox")).toBeVisible();
      await expect(
        page.locator(`style[data-antgo-component-style="${rootID}:motion:captured-theme-popup"]`),
      ).toHaveCount(1);
      await page.keyboard.press("ArrowDown");
      await expect(popup(page, rootID).getByRole("listbox")).toHaveAttribute(
        "aria-activedescendant",
        /.+/,
      );
      await page.keyboard.press("Escape");
      await expect(more).toHaveAttribute("aria-expanded", "false");
      await expect(popup(page, rootID)).not.toBeVisible();
      expect(errors.length).toBeGreaterThan(0);
      expect(errors.every((error) => error.includes(message))).toBe(true);
      await csp(page);
    } finally {
      await page.evaluate(() => {
        window.__tabsMoreFault?.restore();
        delete window.__tabsMoreFault;
      });
    }
  });

test("Tabs retained bound More remount preserves the original portal input draft selection and live handlers", async ({
  page,
}) => {
  const errors = await open(page);
  await expect(popup(page, "tabs-owned")).toHaveCount(0);
  await page.locator("#tabs-owned-open-button").click();
  const input = page.locator("#tabs-owned-input");
  await expect(input).toBeVisible();
  await expect(input).toHaveValue("菜单草稿");
  await input.fill("owned menu draft");
  await input.focus();
  await input.evaluate((node) => (node as HTMLInputElement).setSelectionRange(2, 7, "backward"));
  const result = await page.evaluate(async () => {
    const script = document.querySelector<HTMLScriptElement>('script[type="module"][src]');
    const root = document.getElementById("tabs-owned");
    const input = document.getElementById("tabs-owned-input");
    const portal = document.querySelector('[data-antgo-tabs-popup="tabs-owned"]');
    if (
      !script ||
      !(root instanceof HTMLElement) ||
      !(input instanceof HTMLInputElement) ||
      !(portal instanceof HTMLElement)
    )
      throw Error("missing bound More fixture");
    const runtime = await import(script.src);
    await runtime.destroy(root);
    const detached = {
      portal: !portal.isConnected,
      input: !input.isConnected,
      livePortalCount: document.querySelectorAll('[data-antgo-tabs-popup="tabs-owned"]').length,
    };
    await runtime.mount(root);
    await runtime.mount(root);
    return {
      detached,
      samePortal: portal === document.querySelector('[data-antgo-tabs-popup="tabs-owned"]'),
      sameInput: input === document.getElementById("tabs-owned-input"),
      value: input.value,
      selection: [input.selectionStart, input.selectionEnd, input.selectionDirection],
      count: document.querySelectorAll("#tabs-owned-input").length,
      portalCount: document.querySelectorAll('[data-antgo-tabs-popup="tabs-owned"]').length,
    };
  });
  expect(result).toEqual({
    detached: { portal: true, input: true, livePortalCount: 0 },
    samePortal: true,
    sameInput: true,
    value: "owned menu draft",
    selection: [2, 7, "backward"],
    count: 1,
    portalCount: 1,
  });
  await frames(page);
  await expect(input).toBeVisible();
  await expect(input).toHaveValue("owned menu draft");
  expect(
    await input.evaluate((node) => {
      const field = node as HTMLInputElement;
      return [field.selectionStart, field.selectionEnd, field.selectionDirection];
    }),
  ).toEqual([2, 7, "backward"]);
  await expect(
    page.locator('style[data-antgo-component-style="tabs-owned:motion:captured-theme-popup"]'),
  ).toHaveCount(1);
  // Real hover leave exercises the re-bound More listener and writes its existing
  // bound visibility model; public Set(true) must then show the same retained subtree.
  await page.locator("#tabs-owned-more").hover();
  await page.locator("h1").hover();
  await expect(popup(page, "tabs-owned")).not.toBeVisible();
  const original = await input.elementHandle();
  await page.locator("#tabs-owned-open-button").click();
  await expect(input).toBeVisible();
  expect(
    await original?.evaluate((node) => node === document.getElementById("tabs-owned-input")),
  ).toBe(true);
  await input.fill("second menu draft");
  await page.evaluate(async () => {
    const script = document.querySelector<HTMLScriptElement>('script[type="module"][src]');
    const root = document.getElementById("tabs-owned");
    if (!script || !root) throw Error("missing More public retry");
    const runtime = await import(script.src);
    await runtime.destroy(root);
    await runtime.mount(root);
  });
  await expect(input).toHaveValue("second menu draft");
  expect(
    await original?.evaluate((node) => node === document.getElementById("tabs-owned-input")),
  ).toBe(true);
  await expect(input).toBeVisible();
  expect(errors).toEqual([]);
  await csp(page);
});

test("Tabs popup local shorthand follows Provider longhand and explicit More empty style replaces both", async ({
  page,
}) => {
  const errors = await open(page);
  for (const [id, padding] of [
    ["tabs-popup-order", "30px"],
    ["tabs-popup-clear", "0px"],
  ] as const) {
    const more = page.locator(`#${id}-more`);
    await more.focus();
    await page.keyboard.press("ArrowDown");
    await expect(popup(page, id).getByRole("listbox")).toBeVisible();
    for (const side of ["top", "right", "bottom", "left"])
      await expect(popup(page, id)).toHaveCSS(`padding-${side}`, padding);
    await page.keyboard.press("Escape");
    await expect(popup(page, id)).not.toBeVisible();
  }
  expect(errors).toEqual([]);
  await csp(page);
});

test("Tabs public admission rejects source ownership and CSS tampering before allocating styles", async ({
  page,
}) => {
  const errors = await open(page);
  const result = await page.evaluate(async () => {
    const script = document.querySelector<HTMLScriptElement>('script[type="module"][src]');
    const root = document.getElementById("tabs-basic");
    if (!script || !(root instanceof HTMLElement)) throw Error("missing admission fixture");
    const runtime = await import(script.src);
    await runtime.destroy(root);
    const original = root.dataset.antgoProps ?? "",
      source = root.querySelector<HTMLTemplateElement>('template[data-antgo-tabs-source="1"]');
    if (!source) throw Error("missing pane source");
    const panel = source.content.firstElementChild,
      menu = root.querySelector<HTMLTemplateElement>('template[data-antgo-tabs-menu-source="0"]'),
      nav = root.querySelector<HTMLElement>("[data-antgo-tabs-nav]");
    if (!panel || !menu || !nav) throw Error("missing owned fixture");
    const id = panel.id,
      navOwner = nav.dataset.antgoTabsNav;
    const before = [...document.head.querySelectorAll("style")].map((n) => n.outerHTML),
      rows = [];
    for (const kind of ["item-css", "more-css", "pane-id", "nav-owner", "menu-script"]) {
      const c = JSON.parse(original);
      let injected: HTMLElement | undefined;
      if (kind === "item-css") c.items[0].style.color = "red;}body{display:none";
      if (kind === "more-css") c.more.style.color = "red;display:none";
      if (kind === "pane-id") panel.id = "foreign-panel";
      if (kind === "nav-owner") nav.dataset.antgoTabsNav = "foreign";
      if (kind === "menu-script") {
        injected = document.createElement("script");
        menu.content.append(injected);
      }
      root.dataset.antgoProps = JSON.stringify(c);
      let message = "";
      try {
        await runtime.mount(root);
      } catch (e) {
        message = String(e);
      }
      rows.push({
        kind,
        rejected: !!message,
        headEqual:
          JSON.stringify(before) ===
          JSON.stringify([...document.head.querySelectorAll("style")].map((n) => n.outerHTML)),
      });
      root.dataset.antgoProps = original;
      panel.id = id;
      if (navOwner === undefined) delete nav.dataset.antgoTabsNav;
      else nav.dataset.antgoTabsNav = navOwner;
      injected?.remove();
    }
    await runtime.mount(root);
    return rows;
  });
  expect(result).toHaveLength(5);
  for (const row of result) {
    expect(row.rejected, row.kind).toBe(true);
    expect(row.headEqual, row.kind).toBe(true);
  }
  await page.locator("#tabs-basic-tab-b").click();
  await expect(page.locator("#tabs-basic-tab-b")).toHaveAttribute("aria-selected", "true");
  await csp(page);
  expect(errors).toEqual([]);
});

test("Tabs Provider indicator wire rejects scale and dual ownership before browser configuration use", () => {
  const semantic = { class: "", classNames: {}, styles: [], style: {} };
  expect(() =>
    configuration({ tabs: { semantic, indicator: { align: "center", size: 13 } } }),
  ).not.toThrow();
  for (const indicator of [
    { align: "center", scale: { factor: 0.5, offset: 0 } },
    { align: "center", size: 13, scale: { factor: 0.5, offset: 0 } },
  ])
    expect(() => configuration({ tabs: { semantic, indicator } })).toThrow(/scale/);
});

test("Tabs popup renderer shows only current overflow and can close without selecting", async ({
  page,
}) => {
  const errors = await open(page);
  const root = page.locator("#tabs-search");
  const trigger = page.locator("#tabs-search-more");
  const menu = popup(page, "tabs-search");
  const options = menu.getByRole("option");
  await trigger.click();
  await expect(menu).toBeVisible();
  await expect(page.locator("#tabs-find")).toBeFocused();
  const count = await options.count();
  expect(count).toBeGreaterThan(1);
  expect(count).toBeLessThan(12);
  await expect(menu.locator("[data-antgo-tabs-count]")).toHaveText(String(count));
  await expect(options.first()).not.toHaveText("切换到项目 1");
  await expect(options.last()).toHaveText("切换到项目 12");
  await expect(options.nth(count - 2)).toHaveAttribute("aria-disabled", "true");
  const wrap = root.locator("[data-antgo-tabs-wrap]");
  await wrap.hover();
  await page.mouse.wheel(1200, 0);
  await expect(options.first()).toHaveText("切换到项目 1");
  await expect(menu.getByText("切换到项目 12", { exact: true })).toHaveCount(0);
  await expect(menu.locator("[data-antgo-tabs-count]")).toHaveText(String(await options.count()));
  await menu.getByRole("button", { name: "关闭菜单" }).click();
  await expect(menu).toHaveCount(0);
  await expect(trigger).toHaveAttribute("aria-expanded", "false");
  await expect(root.getByRole("tab", { selected: true })).toHaveText("项目 1");
  await csp(page);
  expect(errors).toEqual([]);
});

test("Tabs popup search filters live labels, skips disabled options and selects with the keyboard", async ({
  page,
}) => {
  const errors = await open(page);
  const trigger = page.locator("#tabs-search-more");
  const menu = popup(page, "tabs-search");
  const input = menu.getByRole("textbox", { name: "搜索隐藏标签" });
  const options = menu.getByRole("option");
  await trigger.click();
  await input.fill("no match");
  await expect(options).toHaveCount(0);
  await expect(menu.getByText("没有匹配的标签")).toBeVisible();
  await input.fill("项目 1");
  await expect(options).toHaveText(["切换到项目 10", "切换到项目 11", "切换到项目 12"]);
  await expect(menu.getByText("没有匹配的标签")).not.toBeVisible();
  await input.press("ArrowDown");
  await expect(options.first()).toBeFocused();
  await page.keyboard.press("ArrowDown");
  await expect(options.last()).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(menu).toHaveCount(0);
  await expect(page.locator("#tabs-search-tab-11")).toHaveAttribute("aria-selected", "true");
  await expect(page.locator("#tabs-search-panel-11")).toHaveText("内容 12");
  await trigger.click();
  await expect(input).toHaveValue("");
  await input.press("Escape");
  await expect(menu).toHaveCount(0);
  await expect(trigger).toBeFocused();
  await csp(page);
  expect(errors).toEqual([]);
});

test("Tabs animated panels preserve the leaving draft on reversal and dispose it on transitionend", async ({
  page,
}) => {
  const errors = await open(page);
  const root = page.locator("#tabs-destroy");
  const input = root.locator("input");
  await input.fill("keep on reversal");
  const original = await input.elementHandle();
  const tabs = root.getByRole("tab");
  // Reverse within the same task so the first leave cannot finish between actions.
  const phases = await root.evaluate((node) => {
    const buttons = node.querySelectorAll<HTMLElement>('[role="tab"]');
    const first = node.querySelector<HTMLElement>('[role="tabpanel"]');
    if (!buttons[0] || !buttons[1] || !first) throw Error("missing tabs");
    buttons[1].click();
    const leaving = [
      first.classList.contains("ant-tabs-switch-leave-start"),
      first.getAttribute("aria-hidden"),
      first.isConnected,
    ];
    buttons[0].click();
    return { leaving, reentered: first.classList.contains("ant-tabs-switch-enter-start") };
  });
  expect(phases).toEqual({ leaving: [true, "true", true], reentered: true });
  await expect(root.locator(".ant-tabs-switch")).toHaveCount(0);
  await expect(root.locator('[role="tabpanel"]')).toHaveCount(1);
  await expect(input).toHaveValue("keep on reversal");
  expect(await original?.evaluate((node) => node.isConnected)).toBe(true);
  await root.evaluate((node) => {
    node.addEventListener(
      "transitionend",
      (event) => {
        if (
          event.target instanceof Element &&
          event.target.id === "tabs-destroy-panel-a" &&
          event instanceof TransitionEvent &&
          event.propertyName === "opacity"
        )
          node.setAttribute("data-observed-leave", String(event.target.isConnected));
      },
      { capture: true },
    );
  });
  await tabs.nth(1).click();
  await expect(root).toHaveAttribute("data-observed-leave", "true");
  await expect(input).toHaveCount(0);
  await tabs.nth(0).click();
  await expect(input).toHaveValue("切换后保留草稿");
  expect(await original?.evaluate((node) => node.isConnected)).toBe(false);
  await csp(page);
  expect(errors).toEqual([]);
});

test("Tabs touch drag continues after release and a second contact stops momentum", {
  tag: "@chromium-only",
}, async ({ browser }) => {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
  });
  try {
    const page = await context.newPage();
    const errors = await open(page);
    const wrap = page.locator("#tabs-overflow .ant-tabs-nav-wrap");
    await wrap.evaluate((node) => node.scrollIntoView({ block: "center" }));
    await frames(page);
    const box = await wrap.boundingBox();
    if (!box) throw Error("missing tab strip");
    const session = await context.newCDPSession(page);
    const touch = (type: "touchStart" | "touchMove" | "touchEnd", x = 0) =>
      session.send("Input.dispatchTouchEvent", {
        type,
        touchPoints: type === "touchEnd" ? [] : [{ x: box.x + x, y: box.y + box.height / 2 }],
      });
    const position = () =>
      wrap.evaluate((node) => {
        const list = node.querySelector(".ant-tabs-nav-list");
        if (!list) throw Error("missing tab list");
        return new DOMMatrix(getComputedStyle(list).transform).m41;
      });
    const x = box.width * 0.7;
    await touch("touchStart", x);
    for (const delta of [22, 45, 68, 92]) await touch("touchMove", x - delta);
    const drag = await position();
    expect(drag).toBeLessThan(-40);
    await touch("touchEnd");
    await expect.poll(position).toBeLessThan(drag);
    await touch("touchStart", 40);
    const interrupted = await position();
    await wrap.evaluate(async (node) => {
      const list = node.querySelector(".ant-tabs-nav-list");
      if (!list) throw Error("missing tab list");
      while (getComputedStyle(list).transitionProperty === "none")
        await new Promise(requestAnimationFrame);
    });
    expect(await position()).toBe(interrupted);
    await touch("touchMove", 90);
    await touch("touchEnd");
    expect(await position()).toBeGreaterThan(interrupted);
    await expect(page.locator("#tabs-overflow-tab-0")).toHaveAttribute("aria-selected", "true");
    await csp(page);
    expect(errors).toEqual([]);
  } finally {
    await context.close();
  }
});
