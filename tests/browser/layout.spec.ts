import { expect, type Page, recordConsoleError, test } from "../../tools/web/testing";

type Posted = { instance: string; event: string; data: unknown };
async function open(page: Page, suffix = "") {
  const errors: string[] = [];
  const posts: Posted[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    recordConsoleError(message, errors);
  });
  page.on("request", (request) => {
    if (/\/actions\/layout-(collapse|breakpoint)$/.test(request.url()))
      posts.push(request.postDataJSON() as Posted);
  });
  const response = await page.goto(`/components/layout?csp=strict&fixtures=1${suffix}`);
  expect(response?.status()).toBe(200);
  expect(response?.headers()["content-security-policy"]).toContain("style-src-attr 'none'");
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
  return { errors, posts };
}
async function runtime(page: Page, id: string, action: "mount" | "destroy") {
  return page.evaluate(
    async ({ id, action }) => {
      const entry = document.querySelector<HTMLScriptElement>('script[type="module"][src]')?.src;
      if (!entry) throw Error("missing runtime entry");
      const root = document.getElementById(id);
      if (!root) throw Error(`missing root ${id}`);
      const module = await import(entry);
      await module[action](root);
    },
    { id, action },
  );
}
const trigger = (page: Page, id: string) =>
  page.locator(`#${id} > [data-antgo-layout-trigger-owner="${id}"]`);
const eventsFor = (posts: Posted[], id: string) => posts.filter((p) => p.instance === id);
async function styles(page: Page) {
  return page.locator("head style").evaluateAll((nodes) =>
    nodes.map((n) => ({
      id: n.id,
      text: n.textContent,
      rules: Array.from((n as HTMLStyleElement).sheet?.cssRules ?? [], (rule) => rule.cssText),
    })),
  );
}
// Keep real viewport/Grid changes independent of the Sider transaction under test.
// The original media event is released only after taking a same-viewport baseline.
async function holdPreparedBreakpoint(page: Page) {
  await page.addInitScript(() => {
    const original = window.matchMedia;
    const pending: (() => void)[] = [];
    let held = true;
    window.matchMedia = (query) => {
      const media = original.call(window, query);
      if (query === "screen and (max-width: 575.98px)") {
        const target: EventTarget = media;
        const add = target.addEventListener.bind(target);
        const remove = target.removeEventListener.bind(target);
        const listeners = new Map<EventListenerOrEventListenerObject, EventListener>();
        target.addEventListener = (type, listener, options) => {
          if (type !== "change" || !listener) return add(type, listener, options);
          let wrapped = listeners.get(listener);
          if (!wrapped) {
            wrapped = (event) => {
              const notify = () => {
                if (typeof listener === "function") listener.call(media, event);
                else listener.handleEvent(event);
              };
              if (held) pending.push(notify);
              else notify();
            };
            listeners.set(listener, wrapped);
          }
          add(type, wrapped, options);
        };
        target.removeEventListener = (type, listener, options) =>
          remove(type, (listener && listeners.get(listener)) ?? listener, options);
      }
      return media;
    };
    Object.assign(window, {
      layoutPreparedMediaGate: {
        count: () => pending.length,
        release: () => {
          if (pending.length !== 1) throw Error("expected one held Sider media event");
          held = false;
          window.matchMedia = original;
          for (const notify of pending.splice(0)) notify();
        },
      },
    });
  });
}
type PreparedMediaGate = { count(): number; release(): void };
async function resizeBeforePreparedTransition(page: Page, width: 550 | 1200) {
  const oldState = await page
    .locator("#layout-prepared-sider")
    .getAttribute("data-antgo-semantic-state");
  await page.setViewportSize({ width, height: 900 });
  await expect
    .poll(() =>
      page.evaluate(() =>
        (
          window as unknown as { layoutPreparedMediaGate: PreparedMediaGate }
        ).layoutPreparedMediaGate.count(),
      ),
    )
    .toBe(1);
  const point = width === 550 ? "xs" : "xl";
  await expect(
    page.locator("[data-antgo-grid-row]").filter({ has: page.locator("#layout-context-input") }),
  ).toHaveAttribute("data-antgo-semantic-state", point);
  if (width === 1200)
    await expect(page.locator("#layout-prepared-row")).toHaveAttribute(
      "data-antgo-semantic-state",
      point,
    );
  await expect(page.locator("#layout-prepared-sider")).toHaveAttribute(
    "data-antgo-semantic-state",
    oldState as string,
  );
  return styles(page);
}
async function releasePreparedBreakpoint(page: Page) {
  await page.evaluate(() =>
    (
      window as unknown as { layoutPreparedMediaGate: PreparedMediaGate }
    ).layoutPreparedMediaGate.release(),
  );
}
async function updateRegion(page: Page, mode: string) {
  const response = page.waitForResponse("**/actions/layout-regions");
  await page.locator("#layout-region-editor").fill(mode);
  return response;
}

test("SSR discovers direct and Fragment Siders but leaves opaque registration to mount", async ({
  browser,
}) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  const page = await context.newPage();
  for (const [id, has] of [
    ["layout-direct", true],
    ["layout-fragment", true],
    ["layout-opaque", false],
    ["layout-dom", false],
    ["layout-hassider-false", false],
    ["layout-hassider-null", true],
  ] as const) {
    await page.goto(`/components/layout?audit=${id}`);
    const root = page.locator(`#${id}-layout`);
    if (has) await expect(root).toHaveClass(/ant-layout-has-sider/);
    else await expect(root).not.toHaveClass(/ant-layout-has-sider/);
  }
  await page.goto("/components/layout?csp=strict&fixtures=1");
  await expect(page.locator("header#layout-basic-header")).toHaveCount(1);
  await expect(page.locator("main#layout-basic-content")).toHaveCount(1);
  await expect(page.locator("footer#layout-basic-footer")).toHaveCount(1);
  await expect(page.locator("#layout-prepared-input")).toHaveCount(0);
  await expect(
    page.locator('template[data-antgo-layout-trigger-source="layout-prepared-sider"]'),
  ).toHaveCount(1);
  await context.close();
});

test("standalone Layout examples register the model used by Sider callbacks", async ({ page }) => {
  const { errors, posts } = await open(page, "&example=layout-model-demo");
  await expect(page.locator("#layout-event-reply")).toHaveCount(0);
  const reply = page.waitForResponse("**/actions/layout-collapse");
  await trigger(page, "layout-model-sider").click();
  expect((await reply).ok()).toBe(true);
  await expect(page.locator("#layout-model-sider")).toHaveCSS("flex-basis", "80px");
  expect(eventsFor(posts, "layout-model-sider")).toHaveLength(1);
  expect(errors).toEqual([]);
});

test("bound collapse and outside model actions retain the same Sider body @smoke", async ({
  page,
}) => {
  const { errors, posts } = await open(page);
  const body = await page
    .locator('#layout-model-sider > [data-antgo-semantic-part="body"]')
    .elementHandle();
  await trigger(page, "layout-model-sider").click();
  await expect(page.locator("#layout-model-sider")).toHaveAttribute(
    "data-antgo-semantic-state",
    "true-false",
  );
  await expect(page.locator("#layout-model-sider")).toHaveCSS("flex-basis", "80px");
  await expect.poll(() => eventsFor(posts, "layout-model-sider").length).toBe(1);
  expect(eventsFor(posts, "layout-model-sider")[0]?.data).toEqual({
    collapsed: true,
    type: "clickTrigger",
  });
  await page.locator("#layout-model-toggle").click();
  await expect(page.locator("#layout-model-sider")).toHaveAttribute(
    "data-antgo-semantic-state",
    "false-false",
  );
  expect(
    await body?.evaluate(
      (n) =>
        n === document.querySelector('#layout-model-sider > [data-antgo-semantic-part="body"]'),
    ),
  ).toBe(true);
  expect(errors).toEqual([]);
});

test("controlled false overrides the default and repeats click proposals without changing width", async ({
  page,
}) => {
  const { errors, posts } = await open(page);
  await trigger(page, "layout-controlled-sider").click();
  await trigger(page, "layout-controlled-sider").click();
  await expect.poll(() => eventsFor(posts, "layout-controlled-sider").length).toBe(2);
  expect(eventsFor(posts, "layout-controlled-sider").map((p) => p.data)).toEqual([
    { collapsed: true, type: "clickTrigger" },
    { collapsed: true, type: "clickTrigger" },
  ]);
  await expect(page.locator("#layout-controlled-sider")).toHaveAttribute(
    "data-antgo-semantic-state",
    "false-false",
  );
  await expect(page.locator("#layout-controlled-sider")).toHaveCSS("flex-basis", "200px");
  expect(errors).toEqual([]);
});

test("MD boundary sends breakpoint before collapse and keeps the real 767.98 threshold", async ({
  page,
}) => {
  await page.setViewportSize({ width: 768, height: 900 });
  const { errors, posts } = await open(page);
  await expect.poll(() => eventsFor(posts, "layout-responsive-sider").length).toBe(1);
  expect(eventsFor(posts, "layout-responsive-sider")[0]).toMatchObject({
    event: "layout.breakpoint",
    data: false,
  });
  await page.setViewportSize({ width: 767, height: 900 });
  await expect(page.locator("#layout-responsive-sider")).toHaveAttribute(
    "data-antgo-semantic-state",
    "true-true",
  );
  await expect.poll(() => eventsFor(posts, "layout-responsive-sider").length).toBe(3);
  expect(eventsFor(posts, "layout-responsive-sider").slice(1)).toMatchObject([
    { event: "layout.breakpoint", data: true },
    { event: "layout.collapse", data: { collapsed: true, type: "responsive" } },
  ]);
  await expect(trigger(page, "layout-responsive-sider")).toHaveJSProperty("tagName", "SPAN");
  await page.setViewportSize({ width: 768, height: 900 });
  await expect(page.locator("#layout-responsive-sider")).toHaveAttribute(
    "data-antgo-semantic-state",
    "false-false",
  );
  await expect.poll(() => eventsFor(posts, "layout-responsive-sider").length).toBe(5);
  expect(eventsFor(posts, "layout-responsive-sider").slice(3)).toMatchObject([
    { event: "layout.breakpoint", data: false },
    { event: "layout.collapse", data: { collapsed: false, type: "responsive" } },
  ]);
  expect(errors).toEqual([]);
});

test("theme changes apply light Sider tokens without recreating fixed media queries", async ({
  page,
}) => {
  await page.addInitScript(() => {
    const original = window.matchMedia.bind(window);
    (window as unknown as Record<string, unknown>).layoutQueries = [];
    window.matchMedia = (query) => {
      if (query.includes("screen and (max-width"))
        ((window as unknown as Record<string, unknown>).layoutQueries as string[]).push(query);
      return original(query);
    };
  });
  const { errors, posts } = await open(page);
  await expect.poll(() => eventsFor(posts, "layout-theme-sider").length).toBe(1);
  const queries = await page.evaluate(
    () => (window as unknown as Record<string, unknown>).layoutQueries,
  );
  await page.locator("#layout-theme-dark").click();
  await expect(page.locator("#layout-theme-panel")).toHaveCSS(
    "background-color",
    "rgb(20, 20, 20)",
  );
  await expect(page.locator("#layout-theme-sider")).toHaveCSS(
    "background-color",
    "rgb(20, 20, 20)",
  );
  expect(
    await page.evaluate(() => (window as unknown as Record<string, unknown>).layoutQueries),
  ).toEqual(queries);
  expect(eventsFor(posts, "layout-theme-sider")).toHaveLength(1);
  await page.locator("#layout-theme-compact").click();
  await expect(page.locator("#layout-theme-sider")).toHaveCSS("font-size", "12px");
  expect(errors).toEqual([]);
});

test("clearing a Region Sider breakpoint preserves state and keyed draft then a new breakpoint applies", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const { errors } = await open(page);
  await expect(page.locator("#layout-live-sider")).toHaveAttribute(
    "data-antgo-semantic-state",
    "true-true",
  );
  await page.locator("#layout-live-input").fill("keyed layout draft");
  expect((await updateRegion(page, "clear")).status()).toBe(200);
  await expect(page.locator("#layout-region-target")).toHaveAttribute("data-antgo-revision", "2");
  await page.setViewportSize({ width: 1200, height: 900 });
  await expect(page.locator("#layout-live-sider")).toHaveAttribute(
    "data-antgo-semantic-state",
    "true-true",
  );
  expect((await updateRegion(page, "sm")).status()).toBe(200);
  await expect(page.locator("#layout-region-target")).toHaveAttribute("data-antgo-revision", "3");
  await expect(page.locator("#layout-live-sider")).toHaveAttribute(
    "data-antgo-semantic-state",
    "false-false",
  );
  await expect(page.locator("#layout-live-input")).toHaveValue("keyed layout draft");
  expect(errors).toEqual([]);
});

test("invalid Region style keeps the old Layout tree, CSS and draft", async ({ page }) => {
  const { errors } = await open(page);
  await page.locator("#layout-live-input").fill("keep old draft");
  const old = await page.locator("#layout-live-sider").elementHandle();
  const before = await styles(page);
  await updateRegion(page, "bad");
  await expect.poll(() => errors.length).toBeGreaterThan(0);
  expect(await old?.evaluate((n) => n === document.getElementById("layout-live-sider"))).toBe(true);
  await expect(page.locator("#layout-region-target")).toHaveAttribute("data-antgo-revision", "1");
  await expect(page.locator("#layout-live-input")).toHaveValue("keep old draft");
  expect(await styles(page)).toEqual(before);
  await expect(page.locator("#layout-region-editor")).toBeFocused();
});

test("opaque Siders register with the closest Layout rather than the outer ancestor", async ({
  page,
}) => {
  const { errors } = await open(page, "&audit=layout-opaque");
  await expect(page.locator("#layout-opaque-layout")).toHaveClass(/ant-layout-has-sider/);
  await runtime(page, "layout-opaque-sider", "destroy");
  await expect(page.locator("#layout-opaque-layout")).not.toHaveClass(/ant-layout-has-sider/);
  await runtime(page, "layout-opaque-sider", "mount");
  await expect(page.locator("#layout-opaque-layout")).toHaveClass(/ant-layout-has-sider/);
  await page.goto("/components/layout?audit=layout-nested-layout&csp=strict");
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
  await expect(page.locator("#layout-nested-layout-inner-layout")).toHaveClass(
    /ant-layout-has-sider/,
  );
  await expect(page.locator("#layout-nested-layout-layout")).not.toHaveClass(
    /ant-layout-has-sider/,
  );
  expect(errors).toEqual([]);
});

test("finite prepared content stays inactive until shown, then hide-show creates fresh input state", async ({
  page,
}) => {
  const { errors } = await open(page);
  await expect(page.locator("#layout-prepared-input")).toHaveCount(0);
  await page.setViewportSize({ width: 550, height: 900 });
  await expect(page.locator("#layout-prepared-input")).toHaveValue("首次挂载");
  await expect(page.locator("#layout-prepared-input")).toBeFocused();
  const first = await page.locator("#layout-prepared-input").elementHandle();
  await page.locator("#layout-prepared-input").fill("first active draft");
  await expect(page.locator("#layout-prepared-region")).toHaveAttribute("data-antgo-revision", "2");
  await page.setViewportSize({ width: 1200, height: 900 });
  await expect(page.locator("#layout-prepared-input")).toHaveCount(0);
  await page.setViewportSize({ width: 550, height: 900 });
  await expect(page.locator("#layout-prepared-input")).toHaveValue("首次挂载");
  expect(await first?.evaluate((n) => n === document.getElementById("layout-prepared-input"))).toBe(
    false,
  );
  expect(errors).toEqual([]);
});

test("first activation uses the current theme for a prepared Grid and preserves its Sider context", async ({
  page,
}) => {
  const { errors } = await open(page);
  await page.evaluate(() => {
    (window as unknown as Record<string, unknown>).layoutThemeCommitted = false;
    document.addEventListener("antgo:theme-change", (event) => {
      if (
        (event as CustomEvent<{ scopes: string[] }>).detail.scopes.includes("layout-prepared-theme")
      )
        (window as unknown as Record<string, unknown>).layoutThemeCommitted = true;
    });
  });
  await page.locator("#layout-prepared-theme-change").click();
  await expect
    .poll(() =>
      page.evaluate(() => (window as unknown as Record<string, unknown>).layoutThemeCommitted),
    )
    .toBe(true);
  await expect(page.locator("#layout-prepared-row")).toHaveCount(0);
  await page.setViewportSize({ width: 550, height: 900 });
  await expect(page.locator("#layout-prepared-row")).toHaveAttribute(
    "data-antgo-semantic-state",
    "sm",
  );
  await expect(page.locator("#layout-prepared-col")).toHaveCSS("flex-basis", "50%");
  await expect(page.locator("#layout-prepared-col")).toHaveCSS("padding-inline-start", "12px");
  expect(errors).toEqual([]);
});

test("same-key Region rebuilding a prepared Sider restores its visible child draft", async ({
  page,
}) => {
  await page.setViewportSize({ width: 550, height: 900 });
  const { errors } = await open(page);
  await page.locator("#layout-prepared-input").fill("survives parent Region");
  await expect(page.locator("#layout-prepared-region")).toHaveAttribute("data-antgo-revision", "2");
  expect((await updateRegion(page, "prepared")).status()).toBe(200);
  await expect(page.locator("#layout-prepared-parent-region")).toHaveAttribute(
    "data-antgo-revision",
    "2",
  );
  await expect(page.locator("#layout-prepared-input")).toHaveValue("survives parent Region");
  await page.locator("#layout-prepared-input").fill("works after parent restore");
  await expect
    .poll(async () =>
      Number(await page.locator("#layout-prepared-region").getAttribute("data-antgo-revision")),
    )
    .toBeGreaterThan(2);
  expect(errors).toEqual([]);
});

test("duplicate prepared identity rejects activation atomically and can recover", async ({
  page,
}) => {
  await holdPreparedBreakpoint(page);
  const { errors, posts } = await open(page);
  await expect.poll(() => eventsFor(posts, "layout-prepared-sider").length).toBe(1);
  await page.evaluate(() => {
    const duplicate = document.createElement("input");
    duplicate.id = "layout-prepared-input";
    duplicate.value = "existing identity";
    duplicate.dataset.layoutDuplicate = "true";
    document.body.append(duplicate);
  });
  const before = await resizeBeforePreparedTransition(page, 550);
  await releasePreparedBreakpoint(page);
  await expect
    .poll(() => errors.join(" "))
    .toContain("prepared ID conflicts with document: layout-prepared-input");
  await expect(page.locator("#layout-prepared-sider")).toHaveAttribute(
    "data-antgo-semantic-state",
    "false-false",
  );
  await expect(trigger(page, "layout-prepared-sider")).toHaveCount(0);
  await expect(page.locator('[data-layout-duplicate="true"]')).toHaveValue("existing identity");
  expect(eventsFor(posts, "layout-prepared-sider")).toHaveLength(1);
  expect(await styles(page)).toEqual(before);
  await page.locator('[data-layout-duplicate="true"]').evaluate((n) => n.remove());
  await page.setViewportSize({ width: 1200, height: 900 });
  await page.setViewportSize({ width: 550, height: 900 });
  await expect(page.locator("#layout-prepared-input")).toHaveValue("首次挂载");
});

test("owned input mount failure rolls back trigger, model notifications, focus, styles and callback publication", async ({
  page,
}) => {
  await holdPreparedBreakpoint(page);
  const { errors, posts } = await open(page);
  await expect.poll(() => eventsFor(posts, "layout-prepared-sider").length).toBe(1);
  await page.locator("#layout-context-input").fill("outside draft");
  await page
    .locator("#layout-context-input")
    .evaluate((n) => (n as HTMLInputElement).setSelectionRange(1, 4));
  const before = await resizeBeforePreparedTransition(page, 550);
  await page.evaluate(() => {
    const original = EventTarget.prototype.addEventListener;
    EventTarget.prototype.addEventListener = function (type, listener, options) {
      original.call(this, type, listener, options);
      if (
        this instanceof HTMLInputElement &&
        this.id === "layout-prepared-input" &&
        type === "input"
      ) {
        EventTarget.prototype.addEventListener = original;
        throw Error("layout owned input mount fault");
      }
    };
  });
  await releasePreparedBreakpoint(page);
  await expect.poll(() => errors.join(" ")).toContain("layout owned input mount fault");
  await expect(page.locator("#layout-prepared-sider")).toHaveAttribute(
    "data-antgo-semantic-state",
    "false-false",
  );
  await expect(page.locator("#layout-prepared-input")).toHaveCount(0);
  await expect(page.locator("#layout-prepared-region")).toHaveCount(0);
  await expect(page.locator("#layout-context-input")).toHaveValue("outside draft");
  await expect(page.locator("#layout-context-input")).toBeFocused();
  expect(
    await page
      .locator("#layout-context-input")
      .evaluate((n) => [
        (n as HTMLInputElement).selectionStart,
        (n as HTMLInputElement).selectionEnd,
      ]),
  ).toEqual([1, 4]);
  expect(eventsFor(posts, "layout-prepared-sider")).toHaveLength(1);
  expect(await styles(page)).toEqual(before);
  await page.setViewportSize({ width: 1200, height: 900 });
  await page.setViewportSize({ width: 550, height: 900 });
  await expect(page.locator("#layout-prepared-input")).toHaveValue("首次挂载");
  await page.locator("#layout-model-toggle").click();
  await expect(page.locator("#layout-model-sider")).toHaveAttribute(
    "data-antgo-semantic-state",
    "true-false",
  );
});

test("after-original media cleanup fault restores public destroy state and nested Region epoch", async ({
  page,
}) => {
  await page.setViewportSize({ width: 550, height: 900 });
  const { errors, posts } = await open(page);
  await page.locator("#layout-prepared-input").fill("destroy rollback draft");
  await expect(page.locator("#layout-prepared-region")).toHaveAttribute("data-antgo-revision", "2");
  await page.locator("#layout-prepared-input").focus();
  await page
    .locator("#layout-prepared-input")
    .evaluate((n) => (n as HTMLInputElement).setSelectionRange(2, 6));
  const before = await styles(page);
  const count = eventsFor(posts, "layout-prepared-sider").length;
  const result = await page.evaluate(async () => {
    const proto = Object.getPrototypeOf(
      window.matchMedia("(max-width:575.98px)"),
    ) as MediaQueryList;
    const original = proto.removeEventListener;
    proto.removeEventListener = function (
      ...args: Parameters<MediaQueryList["removeEventListener"]>
    ) {
      original.apply(this, args);
      if (this.media.includes("575.98px")) {
        proto.removeEventListener = original;
        document.getElementById("layout-context-input")?.focus();
        throw Error("layout media remove fault");
      }
    };
    const entry = document.querySelector<HTMLScriptElement>('script[type="module"][src]')?.src;
    if (!entry) throw Error("missing entry");
    const module = await import(entry);
    try {
      module.destroy(document.getElementById("layout-prepared-sider"));
    } catch (error) {
      return String(error);
    } finally {
      proto.removeEventListener = original;
    }
    return "";
  });
  expect(result).toContain("layout media remove fault");
  await expect(page.locator("#layout-prepared-input")).toHaveValue("destroy rollback draft");
  await expect(page.locator("#layout-prepared-input")).toBeFocused();
  expect(
    await page
      .locator("#layout-prepared-input")
      .evaluate((n) => [
        (n as HTMLInputElement).selectionStart,
        (n as HTMLInputElement).selectionEnd,
      ]),
  ).toEqual([2, 6]);
  await expect(page.locator("#layout-prepared-region")).toHaveAttribute("data-antgo-revision", "2");
  expect(await styles(page)).toEqual(before);
  expect(eventsFor(posts, "layout-prepared-sider")).toHaveLength(count);
  await page.locator("#layout-prepared-input").fill("epoch remains live");
  await expect(page.locator("#layout-prepared-region")).toHaveAttribute("data-antgo-revision", "3");
  expect(errors).toEqual([]);
});

test("a late keyed child mount failure restores the actual old Region node and permits its next request", async ({
  page,
}) => {
  await page.setViewportSize({ width: 550, height: 900 });
  const { errors } = await open(page);
  await page.locator("#layout-prepared-input").fill("baseline");
  await expect(page.locator("#layout-prepared-region")).toHaveAttribute("data-antgo-revision", "2");
  const old = await page.locator("#layout-prepared-input").elementHandle();
  const before = await styles(page);
  await page.evaluate(() => {
    const previous = document.getElementById("layout-prepared-input"),
      original = EventTarget.prototype.addEventListener;
    EventTarget.prototype.addEventListener = function (type, listener, options) {
      original.call(this, type, listener, options);
      if (
        this instanceof HTMLInputElement &&
        this.id === "layout-prepared-input" &&
        this !== previous &&
        type === "input"
      ) {
        EventTarget.prototype.addEventListener = original;
        throw Error("layout child replacement mount fault");
      }
    };
  });
  await page.locator("#layout-prepared-input").fill("draft before failed response");
  await expect.poll(() => errors.join(" ")).toContain("layout child replacement mount fault");
  expect(await old?.evaluate((n) => n === document.getElementById("layout-prepared-input"))).toBe(
    true,
  );
  await expect(page.locator("#layout-prepared-region")).toHaveAttribute("data-antgo-revision", "2");
  await expect(page.locator("#layout-prepared-input")).toHaveValue("draft before failed response");
  await expect(page.locator("#layout-prepared-input")).toBeFocused();
  expect(await styles(page)).toEqual(before);
  await page.locator("#layout-prepared-input").fill("after failed response");
  await expect(page.locator("#layout-prepared-region")).toHaveAttribute("data-antgo-revision", "3");
});

test("shared Layout styles survive partial owner disposal and leave after the last owner", async ({
  page,
}) => {
  const { errors } = await open(page, "&audit=layout-direct");
  const owned = page.locator(
    'style[data-antgo-shared-style]:is([id^="antgo-layout-style-"],[id^="antgo-layout-sider-style-"])',
  );
  await expect(owned).toHaveCount(2);
  await runtime(page, "layout-direct-header", "destroy");
  await expect(owned).toHaveCount(2);
  await runtime(page, "layout-direct-layout", "destroy");
  await expect(owned).toHaveCount(0);
  await runtime(page, "layout-direct-layout", "mount");
  await expect(owned).toHaveCount(2);
  await expect(page.locator("#layout-direct-layout")).toHaveClass(/ant-layout-has-sider/);
  expect(errors).toEqual([]);
});

test("invalid parent ownership rejects public mount before creating shared styles", async ({
  page,
}) => {
  const { errors } = await open(page, "&audit=layout-direct");
  await runtime(page, "layout-direct-layout", "destroy");
  const result = await page.evaluate(async () => {
    const root = document.getElementById("layout-direct-sider");
    if (!root) throw Error("missing Sider");
    const before = root.dataset.antgoProps,
      config = JSON.parse(before ?? "");
    config.layout.owner = "wrong-parent";
    root.dataset.antgoProps = JSON.stringify(config);
    const entry = document.querySelector<HTMLScriptElement>('script[type="module"][src]')?.src;
    if (!entry) throw Error("missing entry");
    const module = await import(entry);
    try {
      await module.mount(document.getElementById("layout-direct-layout"));
    } catch (error) {
      return String(error);
    } finally {
      root.dataset.antgoProps = before;
    }
    return "";
  });
  expect(result).toContain("parent Layout mismatch");
  await expect(
    page.locator(
      'style[data-antgo-shared-style]:is([id^="antgo-layout-style-"],[id^="antgo-layout-sider-style-"])',
    ),
  ).toHaveCount(0);
  await runtime(page, "layout-direct-layout", "mount");
  await expect(
    page.locator(
      'style[data-antgo-shared-style]:is([id^="antgo-layout-style-"],[id^="antgo-layout-sider-style-"])',
    ),
  ).toHaveCount(2);
  expect(errors).toEqual([]);
});

test("real touch toggles the zero trigger and keeps strict nonce styles without page overflow", async ({
  browser,
}) => {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
  });
  const page = await context.newPage();
  const { errors } = await open(page);
  await expect(page.locator("#layout-responsive-sider")).toHaveAttribute(
    "data-antgo-semantic-state",
    "true-true",
  );
  await trigger(page, "layout-responsive-sider").tap();
  await expect(page.locator("#layout-responsive-sider")).toHaveAttribute(
    "data-antgo-semantic-state",
    "false-true",
  );
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
  expect(
    await page
      .locator("style")
      .evaluateAll((nodes) =>
        nodes.every(
          (n) =>
            n instanceof HTMLStyleElement &&
            n.nonce === document.getElementById("antgo-config")?.nonce &&
            !!n.sheet,
        ),
      ),
  ).toBe(true);
  expect(errors).toEqual([]);
  await context.close();
});

test("late second paint after restoring an owned stash preserves the draft for a retry", async ({
  page,
}) => {
  await page.setViewportSize({ width: 550, height: 900 });
  const { errors, posts } = await open(page);
  await page.locator("#layout-prepared-input").fill("owned stash draft");
  await expect(page.locator("#layout-prepared-region")).toHaveAttribute("data-antgo-revision", "2");
  await page.evaluate(() => {
    const previous = document.getElementById("layout-prepared-sider");
    const descriptor = Object.getOwnPropertyDescriptor(Element.prototype, "className");
    if (!descriptor?.set) throw Error("missing className setter");
    Object.defineProperty(Element.prototype, "className", {
      ...descriptor,
      set(value: string) {
        descriptor.set?.call(this, value);
        if (!(this instanceof HTMLElement) || this.dataset.antgoSemanticPart !== "body") return;
        const root = this.parentElement;
        const input = root?.querySelector<HTMLInputElement>("#layout-prepared-input");
        if (
          root?.id === "layout-prepared-sider" &&
          root !== previous &&
          input?.value === "owned stash draft"
        ) {
          Object.defineProperty(Element.prototype, "className", descriptor);
          (window as unknown as Record<string, unknown>).layoutStashFaultReached = true;
          throw Error("layout second paint after stash restore fault");
        }
      },
    });
  });
  expect((await updateRegion(page, "prepared")).status()).toBe(200);
  await expect(page.locator("#layout-prepared-parent-region")).toHaveAttribute(
    "data-antgo-revision",
    "2",
  );
  await expect
    .poll(() => errors.join(" "))
    .toContain("layout second paint after stash restore fault");
  expect(
    await page.evaluate(
      () => (window as unknown as Record<string, unknown>).layoutStashFaultReached,
    ),
  ).toBe(true);
  await expect(page.locator("#layout-prepared-input")).toHaveCount(0);
  expect(eventsFor(posts, "layout-prepared-sider")).toHaveLength(2);
  await page.setViewportSize({ width: 1200, height: 900 });
  await expect(page.locator("#layout-prepared-sider")).toHaveAttribute(
    "data-antgo-semantic-state",
    "false-false",
  );
  await page.setViewportSize({ width: 550, height: 900 });
  await expect(page.locator("#layout-prepared-input")).toHaveValue("owned stash draft");
  await page.locator("#layout-prepared-input").fill("stash retry is live");
  await expect
    .poll(async () =>
      Number(await page.locator("#layout-prepared-region").getAttribute("data-antgo-revision")),
    )
    .toBeGreaterThan(2);
});

test("owned hide cleanup failure restores its trigger, Region epoch, focus and draft", async ({
  page,
}) => {
  await page.setViewportSize({ width: 550, height: 900 });
  await holdPreparedBreakpoint(page);
  const { errors, posts } = await open(page);
  await page.locator("#layout-prepared-input").fill("owned hide draft");
  await expect(page.locator("#layout-prepared-region")).toHaveAttribute("data-antgo-revision", "2");
  await page.locator("#layout-prepared-input").focus();
  await page
    .locator("#layout-prepared-input")
    .evaluate((n) => (n as HTMLInputElement).setSelectionRange(1, 5));
  const count = eventsFor(posts, "layout-prepared-sider").length;
  const old = await page.locator("#layout-prepared-input").elementHandle();
  const before = await resizeBeforePreparedTransition(page, 1200);
  await page.evaluate(() => {
    const proto = Object.getPrototypeOf(window.matchMedia("(min-width:600px)")) as MediaQueryList;
    const original = proto.removeEventListener;
    proto.removeEventListener = function (
      ...args: Parameters<MediaQueryList["removeEventListener"]>
    ) {
      original.apply(this, args);
      if (/^\(min-width:\s*600px\)$/.test(this.media)) {
        proto.removeEventListener = original;
        document.getElementById("layout-context-input")?.focus();
        (window as unknown as Record<string, unknown>).layoutOwnedHideFaultReached = true;
        throw Error("layout owned hide cleanup fault");
      }
    };
  });
  await releasePreparedBreakpoint(page);
  await expect.poll(() => errors.join(" ")).toContain("layout owned hide cleanup fault");
  expect(
    await page.evaluate(
      () => (window as unknown as Record<string, unknown>).layoutOwnedHideFaultReached,
    ),
  ).toBe(true);
  await expect(page.locator("#layout-prepared-sider")).toHaveAttribute(
    "data-antgo-semantic-state",
    "true-true",
  );
  expect(await old?.evaluate((n) => n === document.getElementById("layout-prepared-input"))).toBe(
    true,
  );
  await expect(page.locator("#layout-prepared-input")).toHaveValue("owned hide draft");
  await expect(page.locator("#layout-prepared-input")).toBeFocused();
  expect(
    await page
      .locator("#layout-prepared-input")
      .evaluate((n) => [
        (n as HTMLInputElement).selectionStart,
        (n as HTMLInputElement).selectionEnd,
      ]),
  ).toEqual([1, 5]);
  await expect(page.locator("#layout-prepared-region")).toHaveAttribute("data-antgo-revision", "2");
  expect(eventsFor(posts, "layout-prepared-sider")).toHaveLength(count);
  expect(await styles(page)).toEqual(before);
  await page.locator("#layout-prepared-input").fill("owned epoch remains live");
  await expect(page.locator("#layout-prepared-region")).toHaveAttribute("data-antgo-revision", "3");
  await page.setViewportSize({ width: 550, height: 900 });
  await page.setViewportSize({ width: 1200, height: 900 });
  await expect(page.locator("#layout-prepared-input")).toHaveCount(0);
});
