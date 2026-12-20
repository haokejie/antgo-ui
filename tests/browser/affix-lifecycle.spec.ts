import { expect, type Page, recordConsoleError, test } from "../../tools/web/testing";

const rootID = "affix79-doc-pin";
const regionID = "affix79-doc-region";
const geometryOwner = `${rootID}:motion:affix-geometry`;

for (const kind of ["container", "bottom"] as const) {
  test(`Affix ${kind} stays on the scroll edge before the next paint in both directions`, async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    page.on("console", (message) => recordConsoleError(message, errors));
    await page.goto(`/components/affix?frame=${kind}&csp=strict`);
    await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
    const samples = await page.evaluate(async (kind) => {
      const top = kind === "container";
      const root = document.getElementById(top ? "affix79-doc-pin" : "affix79-doc-bottom");
      const target = document.getElementById(
        top ? "affix79-doc-scroll" : "affix79-doc-bottom-scroll",
      );
      const button = root?.querySelector("button");
      if (!root || !target || !button) throw Error("missing Affix scroll fixture");
      const frame = () => new Promise(requestAnimationFrame);
      await frame();
      await frame();
      const origin = root.getBoundingClientRect();
      const extent = target.scrollHeight;
      const bounds = target.getBoundingClientRect();
      const edge = top ? bounds.top : bounds.bottom - 12 - origin.height;
      const sample = (phase: string) => {
        const natural = origin.top - target.scrollTop;
        const expected = top ? Math.max(natural, edge) : Math.min(natural, edge);
        const rect = button.getBoundingClientRect();
        const outer = root.getBoundingClientRect();
        const placeholder = root.querySelector(":scope > [data-antgo-affix-placeholder]");
        return {
          phase,
          scroll: target.scrollTop,
          offset: rect.top - expected,
          origin: outer.top - natural,
          height: outer.height - origin.height,
          extent: target.scrollHeight - extent,
          placeholder: placeholder ? placeholder.getBoundingClientRect().top - natural : 0,
        };
      };
      // Read before the scroll event and through the deferred class/placeholder
      // commit. A settled layout alone misses a clipped or late button.
      const results = [];
      for (const position of [80, 120, 60, 86, 87, 88, extent, 0]) {
        target.scrollTop = position;
        results.push(sample("scroll"));
        await frame();
        results.push(sample("first frame"));
        await frame();
        results.push(sample("second frame"));
      }
      return results;
    }, kind);
    expect(samples.some(({ scroll }) => scroll === 120)).toBe(true);
    expect(
      samples.filter((s) => s.offset || s.origin || s.height || s.extent || s.placeholder),
    ).toEqual([]);
    expect(errors).toEqual([]);
  });
}

test("Affix follows a jump past the old scroll range without a second change", async ({ page }) => {
  const { errors, changes } = await open(page);
  await scroll(page, 160);
  await fixed(page, true);
  const result = await page.locator("#affix79-doc-scroll").evaluate(async (target) => {
    const root = target.querySelector("[data-antgo-component=affix]");
    const button = root?.querySelector("button");
    if (!root || !button) throw Error("missing pinned button");
    const original = target.scrollHeight;
    const extra = document.createElement("div");
    for (let line = 0; line < 160; line++) extra.append(document.createElement("br"));
    // Virtualized content can append and scroll inside the same animation
    // frame. The next scroll event arrives after that frame has painted.
    await new Promise(requestAnimationFrame);
    target.append(extra);
    target.scrollTop = target.scrollHeight;
    await Promise.resolve();
    const top = target.getBoundingClientRect().top;
    const beforePaint = button.getBoundingClientRect().top - top;
    await new Promise(requestAnimationFrame);
    const rect = button.getBoundingClientRect();
    return {
      beyond: target.scrollTop > original,
      beforePaint,
      offset: rect.top - top,
      clickable: document.elementFromPoint(rect.left + 10, top + 10)?.closest("button") === button,
    };
  });
  expect(result).toEqual({ beyond: true, beforePaint: 0, offset: 0, clickable: true });
  await fixed(page, true);
  await scroll(page, 0);
  await fixed(page, false);
  expect(changes).toEqual([true, false]);
  expect(errors).toEqual([]);
});

for (const width of [1440, 390]) {
  test(`Affix documentation stays within each demo while the page scrolls at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    page.on("console", (message) => recordConsoleError(message, errors));
    const response = await page.goto("/components/affix?csp=strict&fixtures=1");
    expect(response?.status()).toBe(200);
    await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
    const top = page.frameLocator('iframe[title="自定义滚动容器与固定状态"]');
    const bottom = page.frameLocator('iframe[title="底部偏移"]');
    await expect(top.locator("html")).toHaveAttribute("data-antgo-ready", "true");
    await expect(bottom.locator("html")).toHaveAttribute("data-antgo-ready", "true");
    await top.locator("#affix79-doc-scroll").evaluate((node) => {
      node.scrollTop = 160;
    });
    await expect(top.locator(`#${rootID}-fixed`)).toHaveCSS("position", "fixed");
    await expect(top.locator("#affix79-report")).toHaveValue("true");
    await top.getByRole("button", { name: "重新测量" }).click();
    await top.getByRole("button", { name: "更新区域" }).click();
    await expect(top.locator(`#${regionID}`)).toHaveAttribute("data-antgo-revision", "2");
    await expect(top.locator(`#${rootID}-fixed`)).toHaveCSS("position", "fixed");
    await expect(bottom.locator("#affix79-doc-bottom-fixed")).toHaveCSS("position", "fixed");
    for (const offset of [0, 180, 420, -260]) {
      await page.evaluate((offset) => window.scrollBy(0, offset), offset);
      await page.evaluate(async () => {
        for (let frame = 0; frame < 3; frame++) await new Promise(requestAnimationFrame);
      });
      const positions = await page.locator("iframe.demo-affix-frame").evaluateAll((frames) =>
        frames.map((node) => {
          if (!(node instanceof HTMLIFrameElement) || !node.contentDocument || !node.contentWindow)
            throw Error("missing Affix demo document");
          const rootID = node.classList.contains("demo-affix-frame-bottom")
            ? "affix79-doc-bottom"
            : "affix79-doc-pin";
          const targetID =
            rootID === "affix79-doc-bottom" ? "affix79-doc-bottom-scroll" : "affix79-doc-scroll";
          const fixed = node.contentDocument.getElementById(`${rootID}-fixed`);
          const target = node.contentDocument.getElementById(targetID);
          const description = node.closest(".demo-card")?.querySelector(".demo-description");
          if (!fixed || !target || !description) throw Error("missing Affix demo bounds");
          const frameRect = node.getBoundingClientRect(),
            rect = fixed.getBoundingClientRect();
          const targetRect = target.getBoundingClientRect(),
            caption = description.getBoundingClientRect();
          return {
            inside:
              rect.top >= 0 &&
              rect.bottom <= node.contentWindow.innerHeight &&
              rect.left >= 0 &&
              rect.right <= node.contentWindow.innerWidth,
            captionClear: frameRect.top + rect.bottom <= caption.top,
            edge:
              rootID === "affix79-doc-bottom"
                ? targetRect.bottom - rect.bottom
                : rect.top - targetRect.top,
            expectedEdge: rootID === "affix79-doc-bottom" ? 12 : 0,
            overflow:
              node.contentDocument.documentElement.scrollHeight > node.contentWindow.innerHeight,
          };
        }),
      );
      expect(positions).toHaveLength(2);
      for (const position of positions) {
        expect(position.inside).toBe(true);
        expect(position.captionClear).toBe(true);
        expect(position.edge).toBe(position.expectedEdge);
        expect(position.overflow).toBe(false);
      }
    }
    await top.locator("#affix79-doc-scroll").evaluate((node) => {
      node.scrollTop = 0;
    });
    await expect(top.locator(`#${rootID} > [data-antgo-affix-placeholder]`)).toHaveCount(0);
    await expect(top.locator("#affix79-report")).toHaveValue("false");
    await bottom.locator("#affix79-doc-bottom-scroll").evaluate((node) => {
      node.scrollTop = 280;
    });
    await expect(
      bottom.locator("#affix79-doc-bottom > [data-antgo-affix-placeholder]"),
    ).toHaveCount(0);
    expect(errors).toEqual([]);
  });
}

async function open(page: Page) {
  const errors: string[] = [];
  const changes: boolean[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => recordConsoleError(message, errors));
  page.on("request", (request) => {
    if (new URL(request.url()).pathname !== "/actions/affix-change") return;
    const envelope = request.postDataJSON() as { data: { affixed: boolean } };
    changes.push(envelope.data.affixed);
  });
  const response = await page.goto("/components/affix?csp=strict&fixture=lifecycle");
  expect(response?.status()).toBe(200);
  expect(response?.headers()["content-security-policy"]).toContain("style-src-attr 'none'");
  expect(await page.title()).toContain("Affix");
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
  await expect(page.locator(`#${rootID}`)).toHaveCount(1);
  await page.locator("#affix79-doc-refresh").scrollIntoViewIfNeeded();
  await stable(page);
  await expect(page.locator("#affix79-report")).toHaveValue("none");
  expect(changes).toEqual([]);
  return { errors, changes };
}

async function stable(page: Page) {
  await page.evaluate(async (id) => {
    const root = document.getElementById(id);
    if (!root) throw Error("missing documentation Affix");
    let previous = "";
    let unchanged = 0;
    const history: string[] = [];
    for (let frame = 0; frame < 40; frame++) {
      await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
      const current = JSON.stringify(
        [root, ...root.children].map((node) => {
          const rect = node.getBoundingClientRect();
          const css = getComputedStyle(node);
          return [rect.x, rect.y, rect.width, rect.height, css.position, css.top, css.bottom];
        }),
      );
      unchanged = current === previous ? unchanged + 1 : 0;
      previous = current;
      history.push(current);
      if (frame >= 4 && unchanged >= 3) return;
    }
    throw Error(`documentation Affix did not settle: ${history.slice(-4).join(" | ")}`);
  }, rootID);
}
async function scroll(page: Page, top: number) {
  await page.locator("#affix79-doc-scroll").evaluate((node, top) => {
    node.scrollTop = top;
  }, top);
}
async function fixed(page: Page, active: boolean) {
  await expect(page.locator(`#${rootID} > [data-antgo-affix-placeholder]`)).toHaveCount(
    active ? 1 : 0,
  );
  if (active) await expect(page.locator(`#${rootID}-fixed`)).toHaveCSS("position", "fixed");
  else await expect(page.locator(`#${rootID}-fixed`)).not.toHaveCSS("position", "fixed");
  await expect(page.locator("#affix79-report")).toHaveValue(String(active));
  await stable(page);
}
async function view(page: Page) {
  return page.evaluate(
    ({ rootID, geometryOwner }) => {
      const root = document.getElementById(rootID);
      const inner = document.getElementById(`${rootID}-fixed`);
      const target = document.getElementById("affix79-doc-scroll");
      if (!root || !inner || !target) throw Error("missing Affix documentation fixture");
      const rect = (node: Element) => {
        const r = node.getBoundingClientRect();
        return { x: r.x, y: r.y, width: r.width, height: r.height };
      };
      const css = getComputedStyle(inner);
      const placeholders = [...root.querySelectorAll(":scope > [data-antgo-affix-placeholder]")];
      const ownerStyles = [
        ...document.querySelectorAll<HTMLStyleElement>("style[data-antgo-component-style]"),
      ]
        .filter(
          (node) =>
            node.dataset.antgoComponentStyle === geometryOwner ||
            node.dataset.antgoComponentStyle === rootID,
        )
        .map((node) => ({
          id: node.id,
          owner: node.dataset.antgoComponentStyle,
          text: node.textContent,
          nonce: node.nonce,
          ready: node.sheet !== null,
        }))
        .sort((a, b) => a.id.localeCompare(b.id));
      return {
        outer: rect(root),
        fixed: rect(inner),
        target: rect(target),
        scrollTop: target.scrollTop,
        fixedClass: inner.className,
        css: {
          position: css.position,
          top: css.top,
          bottom: css.bottom,
          width: css.width,
          height: css.height,
        },
        placeholders: placeholders.map(rect),
        ownerStyles,
      };
    },
    { rootID, geometryOwner },
  );
}
async function rememberRoot(page: Page) {
  await page.evaluate((id) => {
    const root = document.getElementById(id);
    if (!root) throw Error("missing Affix root to remember");
    (globalThis as unknown as { affix79OriginalDocRoot: HTMLElement }).affix79OriginalDocRoot =
      root;
  }, rootID);
}
async function isOriginalRoot(page: Page) {
  return page.evaluate(
    (id) =>
      document.getElementById(id) ===
      (globalThis as unknown as { affix79OriginalDocRoot: HTMLElement }).affix79OriginalDocRoot,
    rootID,
  );
}
async function repeatMount(page: Page) {
  await page.evaluate(async (id) => {
    const script = document.querySelector<HTMLScriptElement>('script[type="module"][src]');
    const root = document.getElementById(id);
    if (!script || !root) throw Error("missing Affix/runtime for repeated mount");
    const runtime = (await import(script.src)) as { mount: (tree: ParentNode) => Promise<void> };
    await runtime.mount(root);
    await runtime.mount(root);
  }, rootID);
}
async function refresh(page: Page, revision: number) {
  const response = page.waitForResponse(
    (response) =>
      new URL(response.url()).pathname === "/actions/affix-refresh" &&
      response.request().method() === "POST",
  );
  await page.locator("#affix79-doc-refresh").click();
  expect((await response).status()).toBe(200);
  await expect(page.locator(`#${regionID}`)).toHaveAttribute(
    "data-antgo-revision",
    String(revision),
  );
  await stable(page);
}

// This is the real documentation endpoint and inherited Region display context,
// rather than an injected fragment or a second Affix state implementation.
test("Affix HTTP Region replacement preserves fixed paint and one mounted geometry owner", async ({
  page,
}) => {
  const { errors, changes } = await open(page);
  await scroll(page, 200);
  await fixed(page, true);
  expect(changes).toEqual([true]);
  const before = await view(page);
  expect(before.ownerStyles).toHaveLength(1);
  expect(before.ownerStyles.every((style) => style.ready && style.nonce.length > 0)).toBe(true);
  for (const revision of [2, 3]) {
    await rememberRoot(page);
    await refresh(page, revision);
    expect(await isOriginalRoot(page)).toBe(false);
    await fixed(page, true);
    expect(await view(page)).toEqual(before);
    expect(changes).toEqual([true]);
  }
  await repeatMount(page);
  await stable(page);
  expect(await view(page)).toEqual(before);
  expect(changes).toEqual([true]);
  await scroll(page, 0);
  await fixed(page, false);
  expect(changes).toEqual([true, false]);
  await scroll(page, 200);
  await fixed(page, true);
  expect(changes).toEqual([true, false, true]);
  expect((await view(page)).ownerStyles).toHaveLength(1);
  expect(errors).toEqual([]);
});

test("Affix failed child mount rolls back old DOM, geometry and callbacks before a working retry", async ({
  page,
}) => {
  const { errors, changes } = await open(page);
  await scroll(page, 200);
  await fixed(page, true);
  expect(changes).toEqual([true]);
  await rememberRoot(page);
  const before = await view(page);
  const initialRevision = Number(
    await page.locator(`#${regionID}`).getAttribute("data-antgo-revision"),
  );
  let release: (() => void) | undefined;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  let responseReady = false;
  await page.route("**/actions/affix-refresh", async (route) => {
    const response = await route.fetch();
    expect(response.status()).toBe(200);
    responseReady = true;
    await gate;
    await route.fulfill({ response });
  });
  await page.evaluate(() => {
    const state = globalThis as unknown as { affix79OriginalDocRoot: HTMLElement };
    const original = EventTarget.prototype.addEventListener;
    EventTarget.prototype.addEventListener = function (
      ...args: Parameters<EventTarget["addEventListener"]>
    ) {
      if (
        this instanceof HTMLButtonElement &&
        this.closest("#affix79-doc-pin") &&
        !state.affix79OriginalDocRoot.contains(this)
      ) {
        // Affix has already mounted and painted its projected geometry before
        // the new child Button fails. Restore the API before rollback mounts.
        EventTarget.prototype.addEventListener = original;
        throw Error("injected Affix child mount failure");
      }
      return original.apply(this, args);
    };
  });
  try {
    await page.locator("#affix79-doc-refresh").click();
    await expect.poll(() => responseReady).toBe(true);
    await stable(page);
    expect(await isOriginalRoot(page)).toBe(true);
    expect(await view(page)).toEqual(before);
    expect(changes).toEqual([true]);
    if (!release) throw Error("Affix response gate was not initialized");
    release();
    await expect.poll(() => errors.join(" ")).toContain("injected Affix child mount failure");
    await expect(page.locator(`#${regionID}`)).toHaveAttribute(
      "data-antgo-revision",
      String(initialRevision),
    );
    await stable(page);
    expect(await isOriginalRoot(page)).toBe(true);
    expect(await view(page)).toEqual(before);
    expect(changes).toEqual([true]);
    await expect(page.locator("#affix79-report")).toHaveValue("true");
  } finally {
    release?.();
    await page.unroute("**/actions/affix-refresh");
  }
  await page.locator("#affix79-doc-update").click();
  await stable(page);
  expect(await view(page)).toEqual(before);
  expect(changes).toEqual([true]);
  await scroll(page, 0);
  await fixed(page, false);
  expect(changes).toEqual([true, false]);
  await refresh(page, initialRevision + 1);
  expect(await isOriginalRoot(page)).toBe(false);
  await fixed(page, false);
  await repeatMount(page);
  await stable(page);
  expect(changes).toEqual([true, false]);
  expect((await view(page)).ownerStyles).toHaveLength(1);
  await scroll(page, 200);
  await fixed(page, true);
  expect(changes).toEqual([true, false, true]);
  expect(errors.length).toBeGreaterThan(0);
  expect(errors.every((error) => error.includes("injected Affix child mount failure"))).toBe(true);
});

// Hold only Affix's tagged paint tasks, after initial layout has settled. A
// failed Region transaction must restore the pending work without publishing a
// second state change from the remounted observer's first identical size.
test("Affix rollback preserves a pending paint and its observer size baseline", async ({
  page,
}) => {
  await page.addInitScript(() => {
    const state = { armed: false, held: [] as (() => void)[] };
    (globalThis as unknown as { affix79PendingPaint: typeof state }).affix79PendingPaint = state;
    const Channel = globalThis.MessageChannel;
    globalThis.MessageChannel = class extends Channel {
      constructor() {
        super();
        this.port2.postMessage = new Proxy(this.port2.postMessage, {
          apply(method, receiver, args) {
            const message: unknown = args[0];
            if (
              state.armed &&
              typeof message === "object" &&
              message !== null &&
              "kind" in message &&
              message.kind === "paint" &&
              "epoch" in message
            ) {
              state.held.push(() => Reflect.apply(method, receiver, args));
              return;
            }
            return Reflect.apply(method, receiver, args);
          },
        });
      }
    };
  });
  const { errors, changes } = await open(page);
  await rememberRoot(page);
  await page.evaluate(() => {
    (
      globalThis as unknown as { affix79PendingPaint: { armed: boolean } }
    ).affix79PendingPaint.armed = true;
    const original = EventTarget.prototype.addEventListener;
    const state = globalThis as unknown as { affix79OriginalDocRoot: HTMLElement };
    EventTarget.prototype.addEventListener = function (
      ...args: Parameters<EventTarget["addEventListener"]>
    ) {
      if (
        this instanceof HTMLButtonElement &&
        this.closest("#affix79-doc-pin") &&
        !state.affix79OriginalDocRoot.contains(this)
      ) {
        EventTarget.prototype.addEventListener = original;
        throw Error("injected Affix pending paint mount failure");
      }
      return original.apply(this, args);
    };
  });
  await scroll(page, 200);
  await expect(page.locator("#affix79-report")).toHaveValue("true");
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          (globalThis as unknown as { affix79PendingPaint: { held: unknown[] } })
            .affix79PendingPaint.held.length,
      ),
    )
    .toBeGreaterThan(0);
  await expect(page.locator(`#${rootID} > [data-antgo-affix-placeholder]`)).toHaveCount(0);
  expect(changes).toEqual([true]);
  const revision = await page.locator(`#${regionID}`).getAttribute("data-antgo-revision");
  const response = page.waitForResponse(
    (response) => new URL(response.url()).pathname === "/actions/affix-refresh",
  );
  await page.locator("#affix79-doc-refresh").click();
  expect((await response).status()).toBe(200);
  await expect.poll(() => errors.join(" ")).toContain("injected Affix pending paint mount failure");
  await stable(page);
  expect(await isOriginalRoot(page)).toBe(true);
  expect(await page.locator(`#${regionID}`).getAttribute("data-antgo-revision")).toBe(revision);
  await expect(page.locator(`#${rootID} > [data-antgo-affix-placeholder]`)).toHaveCount(0);
  expect((await view(page)).ownerStyles).toHaveLength(1);
  expect(changes).toEqual([true]);
  await page.evaluate(() => {
    const state = (
      globalThis as unknown as { affix79PendingPaint: { armed: boolean; held: (() => void)[] } }
    ).affix79PendingPaint;
    state.armed = false;
    for (const release of state.held.splice(0)) release();
  });
  await fixed(page, true);
  expect(changes).toEqual([true]);
  await scroll(page, 0);
  await fixed(page, false);
  expect(changes).toEqual([true, false]);
  expect(errors.length).toBeGreaterThan(0);
  expect(
    errors.every((error) => error.includes("injected Affix pending paint mount failure")),
  ).toBe(true);
});
