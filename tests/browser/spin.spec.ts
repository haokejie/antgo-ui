import { readFile } from "node:fs/promises";
import path from "node:path";
import { expect, type Page, recordConsoleError, test } from "../../tools/web/testing";
import { openComponent } from "./component-interaction";

type Health = { errors: string[]; pageErrors: string[] };
type Vector = {
  id: string;
  input: { theme: string; props?: { prefixCls?: string } };
  parts: { target: string; tag: string; classes: string[]; computed: Record<string, string> }[];
  state: { ariaBusy: string; container: boolean; dotItems: number; progress: { now: string }[] };
};
const root = (page: Page, id: string) => page.locator(`#${id}`);
function watch(page: Page): Health {
  const log: Health = { errors: [], pageErrors: [] };
  page.on("pageerror", (error) => log.pageErrors.push(error.message));
  page.on("console", (message) => {
    recordConsoleError(message, log.errors);
  });
  return log;
}
async function open(page: Page, query = "") {
  const log = watch(page);
  const response = await page.goto(`/components/spin?csp=strict&fixtures=1${query}`);
  expect(response?.status()).toBe(200);
  expect(response?.headers()["content-security-policy"]).toContain("style-src-attr 'none'");
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
  return log;
}
function healthy(log: Health) {
  expect(log.errors).toEqual([]);
  expect(log.pageErrors).toEqual([]);
}
async function styles(page: Page) {
  return page
    .locator("head style")
    .evaluateAll((nodes) => nodes.map((node) => ({ id: node.id, text: node.textContent })));
}
async function updateRegion(page: Page, mode: string) {
  const revision = Number(
    await root(page, "spin-region-target").getAttribute("data-antgo-revision"),
  );
  const response = page.waitForResponse("**/actions/spin-region");
  await root(page, "spin-region-editor").fill(mode);
  expect((await response).status()).toBe(200);
  await expect(root(page, "spin-region-target")).toHaveAttribute(
    "data-antgo-revision",
    String(revision + 1),
  );
}
async function runtime(page: Page, id: string, action: "mount" | "destroy") {
  return page.evaluate(
    async ({ id, action }) => {
      const script = document.querySelector<HTMLScriptElement>('script[type="module"][src]');
      const node = document.getElementById(id);
      if (!script || !node) throw Error("missing public Spin runtime/root");
      const module = await import(script.src);
      await module[action](node);
    },
    { id, action },
  );
}

test("Spin SSR has native content presence and delay without an eager progress SVG", async ({
  browser,
}) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  const page = await context.newPage();
  expect((await page.goto("/components/spin?csp=strict&fixtures=1"))?.status()).toBe(200);
  await expect(page.getByRole("heading", { level: 1, name: /^Spin / })).toHaveCount(1);
  for (const id of ["spin-basic-small", "spin-basic-medium", "spin-basic-large"])
    await expect(root(page, id)).toHaveAttribute("aria-busy", "true");
  for (const id of ["spin-body-null", "spin-body-false"])
    await expect(root(page, id).locator(":scope > [data-antgo-spin-container]")).toHaveCount(1);
  await expect(
    root(page, "spin-description-zero").locator("[data-antgo-semantic-part=description]"),
  ).toHaveCount(0);
  expect(await root(page, "spin-description-zero").textContent()).toContain("0");
  await expect(root(page, "spin-delay")).toHaveAttribute("aria-busy", "false");
  await expect(page.getByRole("progressbar")).toHaveCount(0);
  await expect(root(page, "spin-fullscreen-close")).toHaveCount(0);
  await context.close();
});

test("boolean ownership disables only the loading body and preserves its original input and draft @smoke", async ({
  page,
}) => {
  const log = await open(page),
    input = root(page, "spin-bind-child");
  const original = await input.elementHandle();
  await input.fill("same live draft");
  await root(page, "spin-toggle").click();
  await expect(root(page, "spin-bind")).toHaveAttribute("aria-busy", "true");
  await expect(root(page, "spin-bind").locator("[data-antgo-spin-container]")).toHaveCSS(
    "pointer-events",
    "none",
  );
  await root(page, "spin-toggle").click();
  await expect(root(page, "spin-bind")).toHaveAttribute("aria-busy", "false");
  await expect(input).toHaveValue("same live draft");
  expect(
    await original?.evaluate((node) => node === document.getElementById("spin-bind-child")),
  ).toBe(true);
  healthy(log);
});

test("a delayed start is canceled and a later request waits the full native delay", async ({
  page,
}) => {
  const log = await open(page);
  await page.clock.install();
  await root(page, "spin-delay-toggle").click();
  await expect(root(page, "spin-delay")).toHaveAttribute("aria-busy", "false");
  await page.clock.runFor(300);
  await root(page, "spin-delay-toggle").click();
  await page.clock.runFor(800);
  await expect(root(page, "spin-delay")).toHaveAttribute("aria-busy", "false");
  await root(page, "spin-delay-toggle").click();
  await page.clock.runFor(700);
  await expect(root(page, "spin-delay")).toHaveAttribute("aria-busy", "true");
  await root(page, "spin-delay-toggle").click();
  await expect(root(page, "spin-delay")).toHaveAttribute("aria-busy", "false");
  healthy(log);
});

test("numeric progress first mounts its ring and returning to zero retains a hidden ring", async ({
  page,
}) => {
  const log = await open(page),
    spin = root(page, "spin-percent"),
    bar = spin.getByRole("progressbar", { includeHidden: true });
  await expect(bar).toHaveCount(0);
  await root(page, "spin-percent-50").click();
  await expect(bar).toHaveAttribute("aria-valuenow", "50");
  await expect(bar).toHaveAttribute("aria-valuemin", "0");
  await expect(bar).toHaveAttribute("aria-valuemax", "100");
  await root(page, "spin-percent-100").click();
  await expect(bar).toHaveAttribute("aria-valuenow", "100");
  await root(page, "spin-percent-0").click();
  await expect(bar).toHaveCount(1);
  await expect(bar).toHaveAttribute("aria-valuenow", "0");
  await expect(spin.locator("[data-antgo-spin-progress]")).toHaveCSS("opacity", "0");
  await expect(spin.locator("[data-antgo-spin-holder]")).toHaveCSS("opacity", "1");
  healthy(log);
});

test("automatic progress follows remaining-percent steps and stops without a fabricated completion", async ({
  page,
}) => {
  const log = await open(page);
  await page.clock.install();
  await root(page, "spin-percent-auto").click();
  await expect(root(page, "spin-auto")).toHaveAttribute("aria-busy", "true");
  const bar = root(page, "spin-auto").getByRole("progressbar", { includeHidden: true });
  await page.clock.runFor(600);
  await expect.poll(async () => Number(await bar.getAttribute("aria-valuenow"))).toBeGreaterThan(9);
  const value = Number(await bar.getAttribute("aria-valuenow"));
  expect(value).toBeLessThan(100);
  await root(page, "spin-percent-auto").click();
  await expect(root(page, "spin-auto")).toHaveAttribute("aria-busy", "false");
  await expect(bar).toHaveCount(0);
  await page.clock.runFor(600);
  await expect(bar).toHaveCount(0);
  await root(page, "spin-percent-auto").click();
  await expect(root(page, "spin-auto")).toHaveAttribute("aria-busy", "true");
  await page.clock.runFor(200);
  await expect(bar).toHaveAttribute("aria-valuenow", "5");
  healthy(log);
});

test("fullscreen stays at its declaration and its prepared description close button really mounts and unmounts", async ({
  page,
}) => {
  const log = await open(page),
    spin = root(page, "spin-fullscreen");
  const original = await spin.elementHandle();
  expect(await spin.evaluate((node) => !!node.closest("#spin-fullscreen-demo"))).toBe(true);
  await expect(root(page, "spin-fullscreen-close")).toHaveCount(0);
  await root(page, "spin-fullscreen-open").click();
  await expect(spin).toHaveAttribute("aria-busy", "true");
  await expect(spin).toHaveCSS("position", "fixed");
  await expect(root(page, "spin-fullscreen-close")).toBeVisible();
  await root(page, "spin-fullscreen-close").click();
  await expect(spin).toHaveAttribute("aria-busy", "false");
  await expect(spin).toHaveCSS("pointer-events", "none");
  await expect(root(page, "spin-fullscreen-close")).toHaveCount(0);
  expect(
    await original?.evaluate((node) => node === document.getElementById("spin-fullscreen")),
  ).toBe(true);
  healthy(log);
});

test("Provider whole-object reset and explicit null or false body keep their own semantic boundaries", async ({
  page,
}) => {
  const log = await open(page);
  await expect(root(page, "spin-provider-item")).toHaveClass(/spin-provider-class/);
  await expect(root(page, "spin-provider-reset")).not.toHaveClass(/spin-provider-class/);
  await expect(
    root(page, "spin-provider-item").locator("[data-antgo-semantic-part=description]"),
  ).toHaveCSS("font-weight", "600");
  for (const id of ["spin-body-null", "spin-body-false"])
    await expect(root(page, id).locator(":scope > [data-antgo-spin-container]")).toHaveCount(1);
  healthy(log);
});

test("a finite prepared indicator mounts its managed input only when shown and destroys it on hide", async ({
  page,
}) => {
  const log = await open(page),
    toggle = root(page, "spin-custom-toggle"),
    child = root(page, "spin-custom-child");
  await expect(child).toHaveCount(0);
  await toggle.click();
  await expect(child).toBeVisible();
  const original = await child.elementHandle();
  const initial = await child.inputValue();
  await child.fill("indicator draft");
  await toggle.click();
  await expect(child).toHaveCount(0);
  await toggle.click();
  await expect(child).toHaveValue(initial);
  expect(
    await original?.evaluate((node) => node === document.getElementById("spin-custom-child")),
  ).toBe(false);
  await expect(root(page, "spin-custom-owned")).toHaveAttribute("aria-busy", "true");
  healthy(log);
});

test("a keyed Region preserves body drafts and progress while reset starts a new local instance", async ({
  page,
}) => {
  const log = await open(page);
  await root(page, "spin-region-toggle").click();
  await expect(root(page, "spin-region-kept")).toHaveAttribute("aria-busy", "false");
  await root(page, "spin-region-child").fill("retained region draft");
  await root(page, "spin-region-toggle").click();
  await expect(
    root(page, "spin-region-kept").getByRole("progressbar", { includeHidden: true }),
  ).toHaveCount(1);
  await updateRegion(page, "same");
  await expect(root(page, "spin-region-child")).toHaveValue("retained region draft");
  await expect(root(page, "spin-region-kept")).toHaveAttribute("aria-busy", "true");
  await updateRegion(page, "reset");
  await expect(root(page, "spin-region-child")).toHaveValue("区域草稿");
  await updateRegion(page, "empty");
  await expect(root(page, "spin-region-kept")).toHaveCount(0);
  await updateRegion(page, "same");
  await expect(root(page, "spin-region-child")).toHaveValue("区域草稿");
  healthy(log);
});

for (const [mode, expectedBody] of Object.entries({
  bad: "theme: CSS declaration separator in value\n",
  late: "spin: late demo failure\n",
}))
  test(`a server ${mode} Region failure retains the old owner, body draft and exact style order`, async ({
    page,
  }) => {
    const log = await open(page);
    const appeared = page.locator("[data-antgo-wave]").waitFor({ state: "attached" });
    await root(page, "spin-region-toggle").click();
    await appeared;
    await expect(page.locator("[data-antgo-wave]")).toHaveCount(0);
    await expect(page.locator('head style[id*="-wave-"]')).toHaveCount(0);
    await root(page, "spin-region-child").fill("failed update draft");
    const original = await root(page, "spin-region-kept").elementHandle(),
      css = await styles(page);
    const revision = await root(page, "spin-region-target").getAttribute("data-antgo-revision");
    const response = page.waitForResponse("**/actions/spin-region");
    await root(page, "spin-region-editor").fill(mode);
    const failure = await response;
    expect(failure.status()).toBe(500);
    expect(await failure.text()).toBe(expectedBody);
    await expect.poll(() => log.errors.length).toBeGreaterThan(0);
    expect(await root(page, "spin-region-target").getAttribute("data-antgo-revision")).toBe(
      revision,
    );
    expect(await styles(page)).toEqual(css);
    expect(
      await original?.evaluate((node) => node === document.getElementById("spin-region-kept")),
    ).toBe(true);
    await expect(root(page, "spin-region-child")).toHaveValue("failed update draft");
    await updateRegion(page, "same");
    await expect(root(page, "spin-region-child")).toHaveValue("failed update draft");
    expect(log.pageErrors).toEqual([]);
  });

test("an asynchronous indicator listener failure restores owned UI and permits stop/retry without undoing the committed click intent", async ({
  page,
}) => {
  const log = await open(page),
    css = await styles(page);
  await page.evaluate(() => {
    const add = EventTarget.prototype.addEventListener;
    EventTarget.prototype.addEventListener = function (
      ...args: Parameters<EventTarget["addEventListener"]>
    ) {
      add.apply(this, args);
      if (
        this instanceof HTMLInputElement &&
        this.id === "spin-custom-child" &&
        args[0] === "input"
      ) {
        EventTarget.prototype.addEventListener = add;
        throw Error("Spin indicator listener after-original fault");
      }
    };
  });
  const wave = page.locator("[data-antgo-wave]").waitFor({ state: "attached" });
  await root(page, "spin-custom-toggle").click();
  await wave;
  await expect
    .poll(() => log.errors.some((s) => s.includes("Spin indicator listener after-original fault")))
    .toBe(true);
  await expect(page.locator("[data-antgo-wave]")).toHaveCount(0);
  await expect(page.locator('head style[id*="-wave-"]')).toHaveCount(0);
  await expect(root(page, "spin-custom-child")).toHaveCount(0);
  await expect(root(page, "spin-custom-owned")).toHaveAttribute("aria-busy", "false");
  expect(await styles(page)).toEqual(css);
  // Delay zero is still a timer: the first click already committed its model intent.
  await root(page, "spin-custom-toggle").click();
  await expect(root(page, "spin-custom-owned")).toHaveAttribute("aria-busy", "false");
  await expect(root(page, "spin-custom-child")).toHaveCount(0);
  await root(page, "spin-custom-toggle").click();
  await expect(root(page, "spin-custom-child")).toBeVisible();
  await root(page, "spin-custom-child").fill("retry works");
  await expect(root(page, "spin-custom-child")).toHaveValue("retry works");
  expect(log.errors.every((s) => s.includes("Spin indicator listener after-original fault"))).toBe(
    true,
  );
  expect(log.errors).toHaveLength(1);
  expect(log.pageErrors).toEqual([]);
});

for (const fault of ["delay", "percent", "auto"] as const)
  test(`invalid ${fault} admission leaves no new style or owner and a valid public mount recovers`, async ({
    page,
  }) => {
    const log = await open(page),
      id = "spin-basic-large",
      node = root(page, id);
    const original = await node.getAttribute("data-antgo-props");
    await runtime(page, id, "destroy");
    const css = await styles(page);
    await node.evaluate((node, fault) => {
      const p = JSON.parse(node.dataset.antgoProps ?? "");
      if (fault === "delay") p.delay = 1.5;
      if (fault === "percent") p.percent = "50";
      if (fault === "auto") {
        p.auto = true;
        p.hasPercent = false;
      }
      node.dataset.antgoProps = JSON.stringify(p);
    }, fault);
    let error = "";
    try {
      await runtime(page, id, "mount");
    } catch (failure) {
      error = String(failure);
    }
    expect(error).not.toBe("");
    expect(await styles(page)).toEqual(css);
    await node.evaluate((node, value) => {
      node.dataset.antgoProps = value;
    }, original as string);
    await runtime(page, id, "mount");
    await expect(node).toHaveAttribute("aria-busy", "true");
    await expect(node.locator(".ant-spin-dot-item")).toHaveCount(4);
    healthy(log);
  });

for (const theme of ["default", "dark", "compact"])
  test(`all24 independent native ${theme} Spin vectors compare every selected computed field and part`, {
    tag: "@chromium-fixture",
  }, async ({ page }) => {
    const fixture = JSON.parse(
      await readFile(path.resolve(__dirname, "../conformance/spin.json"), "utf8"),
    ) as { cases: Vector[]; environment: { viewport: { width: number; height: number } } };
    await page.setViewportSize(fixture.environment.viewport);
    const vectors = fixture.cases.filter((v) => v.input.theme === theme);
    expect(vectors).toHaveLength(24);
    const log = watch(page);
    for (const vector of vectors) {
      const response = await page.goto(
        `/components/spin?audit=${encodeURIComponent(vector.id)}&csp=strict`,
      );
      expect(response?.status()).toBe(200);
      await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
      await page.waitForTimeout(360);
      await page.evaluate(() => {
        for (const animation of document.getAnimations())
          if (animation instanceof CSSAnimation) {
            animation.pause();
            animation.currentTime = 0;
          }
      });
      const actual = await root(page, "native-spin-root").evaluate(
        (node, { prefix, parts }) => {
          const selectors: Record<string, string> = {
            section: ":scope > .ant-spin-section",
            indicator: ".ant-spin-dot-holder:not(.ant-spin-dot-progress),#custom-indicator",
            dot: ".ant-spin-dot-spin",
            "dot-item": ".ant-spin-dot-item",
            description: ".ant-spin-description",
            container: ":scope > .ant-spin-container",
            progress: ".ant-spin-dot-progress",
            circle: ".ant-spin-dot-circle:not(.ant-spin-dot-circle-bg)",
          };
          return parts.map((part) => {
            const selector = selectors[part.target];
            const current =
              part.target === "root"
                ? node
                : node.querySelector(selector.replaceAll(".ant-spin", `.${CSS.escape(prefix)}`));
            if (!current) throw Error(`missing native Spin part ${part.target}`);
            const css = getComputedStyle(current);
            return {
              target: part.target,
              tag: current.tagName.toLowerCase(),
              classes: [...current.classList]
                .filter((c) => !c.startsWith("css-") && c !== "native-spin")
                .sort(),
              computed: Object.fromEntries(
                Object.keys(part.computed).map((key) => [key, css.getPropertyValue(key)]),
              ),
            };
          });
        },
        { prefix: vector.input.props?.prefixCls ?? "ant-spin", parts: vector.parts },
      );
      expect(actual, vector.id).toEqual(vector.parts);
      await expect(root(page, "native-spin-root")).toHaveAttribute(
        "aria-busy",
        vector.state.ariaBusy,
      );
      expect(
        await root(page, "native-spin-root")
          .locator(":scope > [data-antgo-spin-container]")
          .count(),
        vector.id,
      ).toBe(Number(vector.state.container));
      expect(
        await root(page, "native-spin-root")
          .locator('[role="progressbar"]')
          .evaluateAll((nodes) => nodes.map((node) => node.getAttribute("aria-valuenow"))),
        vector.id,
      ).toEqual(vector.state.progress.map((p) => p.now));
    }
    healthy(log);
  });

test("390px real touch controls loading and fullscreen while local themes keep identity and strict nonce styles", {
  tag: "@chromium-only",
}, async ({ browser }) => {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
  });
  const page = await context.newPage(),
    log = await open(page);
  const original = await root(page, "spin-theme-root").elementHandle();
  await root(page, "spin-toggle").tap();
  await expect(root(page, "spin-bind")).toHaveAttribute("aria-busy", "true");
  await root(page, "spin-toggle").tap();
  await expect(root(page, "spin-bind")).toHaveAttribute("aria-busy", "false");
  for (const mode of ["default", "dark", "compact"]) {
    await root(page, `spin-theme-${mode}`).tap();
    await expect(root(page, "spin-theme-panel")).toHaveCSS(
      "background-color",
      mode === "dark" ? "rgb(20, 20, 20)" : "rgb(255, 255, 255)",
    );
    await expect(root(page, "spin-theme-root").locator("[data-antgo-spin-holder]")).toHaveCSS(
      "font-size",
      mode === "compact" ? "17.5px" : "20px",
    );
    expect(
      await original?.evaluate((node) => node === document.getElementById("spin-theme-root")),
    ).toBe(true);
  }
  await root(page, "spin-fullscreen-open").tap();
  await expect(root(page, "spin-fullscreen-close")).toBeVisible();
  await root(page, "spin-fullscreen-close").tap();
  await expect(root(page, "spin-fullscreen")).toHaveAttribute("aria-busy", "false");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
  await expect(page.locator("[style]")).toHaveCount(0);
  // Locator.evaluateAll resolves its node array before a second evaluation.
  // A transient Wave stylesheet can leave the head between those two steps.
  // Select and read every current stylesheet in the same browser execution.
  const headStyles = await page.evaluate(() => {
    const nonce = (document.getElementById("antgo-config") as HTMLScriptElement | null)?.nonce;
    return {
      noncePresent: Boolean(nonce),
      styles: [...document.querySelectorAll("head style")].map((node) => ({
        id: node.id,
        htmlStyle: node instanceof HTMLStyleElement,
        nonceMatches: node instanceof HTMLStyleElement && node.nonce === nonce,
        hasSheet: node instanceof HTMLStyleElement && Boolean(node.sheet),
      })),
    };
  });
  expect(headStyles.noncePresent).toBe(true);
  expect(
    headStyles.styles.every((node) => node.htmlStyle && node.nonceMatches && node.hasSheet),
    JSON.stringify(headStyles),
  ).toBe(true);
  healthy(log);
  await context.close();
});

test("a nonzero numeric Region changed to zero retains its already mounted progress ring", async ({
  page,
}) => {
  const log = await open(page);
  await updateRegion(page, "numeric");
  const bar = root(page, "spin-region-kept").getByRole("progressbar", { includeHidden: true });
  await expect(bar).toHaveAttribute("aria-valuenow", "50");
  await updateRegion(page, "zero");
  await expect(bar).toHaveCount(1);
  await expect(bar).toHaveAttribute("aria-valuenow", "0");
  await expect(root(page, "spin-region-kept").locator("[data-antgo-spin-progress]")).toHaveCSS(
    "opacity",
    "0",
  );
  await expect(root(page, "spin-region-kept").locator("[data-antgo-spin-holder]")).toHaveCSS(
    "opacity",
    "1",
  );
  healthy(log);
});

test("a pending Region keeps its remaining delay instead of restarting after the same keyed declaration", async ({
  page,
}) => {
  await page.clock.install();
  const log = await open(page);
  await page.clock.pauseAt(new Date(await page.evaluate(() => Date.now() + 1000)));
  await root(page, "spin-region-toggle").click();
  await expect(root(page, "spin-region-kept")).toHaveAttribute("aria-busy", "false");
  await updateRegion(page, "delayed");
  await root(page, "spin-region-toggle").click();
  await expect(root(page, "spin-region-kept")).toHaveAttribute("aria-busy", "false");
  await page.clock.runFor(400);
  await updateRegion(page, "delayed-again");
  await page.clock.runFor(299);
  await expect(root(page, "spin-region-kept")).toHaveAttribute("aria-busy", "false");
  await page.clock.runFor(1);
  await expect(root(page, "spin-region-kept")).toHaveAttribute("aria-busy", "true");
  healthy(log);
});

test("an idle SSR replacement restores the newly revealed keyed indicator child's draft, focus and selection", async ({
  page,
}) => {
  const log = await open(page);
  await updateRegion(page, "owned");
  const child = root(page, "spin-region-indicator-child");
  await expect(child).toBeVisible();
  await child.fill("retained indicator region draft");
  let notify!: () => void;
  let release!: () => void;
  const reached = new Promise<void>((resolve) => {
    notify = resolve;
  });
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route("**/actions/spin-region", async (route) => {
    const response = await route.fetch();
    expect(response.status()).toBe(200);
    notify();
    await gate;
    await route.fulfill({ response });
  });
  const changing = updateRegion(page, "owned-delayed");
  await reached;
  await child.focus();
  await child.evaluate((node) => (node as HTMLInputElement).setSelectionRange(2, 8, "backward"));
  release();
  await changing;
  await expect(root(page, "spin-region-kept")).toHaveAttribute("aria-busy", "true");
  await expect(child).toHaveValue("retained indicator region draft");
  await expect(child).toBeFocused();
  expect(
    await child.evaluate((node) => {
      const input = node as HTMLInputElement;
      return {
        start: input.selectionStart,
        end: input.selectionEnd,
        direction: input.selectionDirection,
      };
    }),
  ).toEqual({ start: 2, end: 8, direction: "backward" });
  healthy(log);
});

test("a failed public mount restores the caller's connected markup and exact node references after progress paint", async ({
  page,
}) => {
  const log = await open(page);
  await page.evaluate(() => {
    const source = document.getElementById("spin-mount-source");
    if (!(source instanceof HTMLTemplateElement)) throw Error("missing public Go mount source");
    const caller = document.createElement("div");
    caller.id = "spin-public-caller";
    caller.append(source.content.cloneNode(true));
    document.body.append(caller);
    const input = document.getElementById("spin-mount-late");
    if (!(input instanceof HTMLInputElement)) throw Error("missing public Go caller input");
    input.value = "caller dirty draft";
    input.focus();
    input.setSelectionRange(2, 7, "backward");
  });
  const caller = root(page, "spin-public-caller");
  const before = await caller.evaluateHandle((node) => {
    const nodes: Node[] = [];
    const walk = (current: Node) => {
      nodes.push(current);
      for (const child of current.childNodes) walk(child);
    };
    walk(node);
    const input = node.querySelector("#spin-mount-late");
    if (!(input instanceof HTMLInputElement)) throw Error("missing public Go caller input");
    return {
      root: node,
      html: node.innerHTML,
      nodes,
      input,
      value: input.value,
      focused: document.activeElement === input,
      selectionStart: input.selectionStart,
      selectionEnd: input.selectionEnd,
      selectionDirection: input.selectionDirection,
    };
  });
  expect(
    await before.evaluate((snapshot) => ({
      value: snapshot.value,
      focused: snapshot.focused,
      start: snapshot.selectionStart,
      end: snapshot.selectionEnd,
      direction: snapshot.selectionDirection,
    })),
  ).toEqual({
    value: "caller dirty draft",
    focused: true,
    start: 2,
    end: 7,
    direction: "backward",
  });
  const css = await styles(page);
  await expect(
    root(page, "spin-mount-spin").getByRole("progressbar", { includeHidden: true }),
  ).toHaveCount(0);
  await page.evaluate(() => {
    const add = EventTarget.prototype.addEventListener;
    EventTarget.prototype.addEventListener = function (
      ...args: Parameters<EventTarget["addEventListener"]>
    ) {
      add.apply(this, args);
      if (
        this instanceof HTMLInputElement &&
        this.id === "spin-mount-late" &&
        args[0] === "input"
      ) {
        EventTarget.prototype.addEventListener = add;
        throw Error("Spin connected caller late listener after-original fault");
      }
    };
  });
  let error = "";
  try {
    await runtime(page, "spin-public-caller", "mount");
  } catch (failure) {
    error = String(failure);
  }
  expect(error).toContain("Spin connected caller late listener after-original fault");
  expect(
    await before.evaluate((snapshot) => {
      const nodes: Node[] = [];
      const walk = (current: Node) => {
        nodes.push(current);
        for (const child of current.childNodes) walk(child);
      };
      walk(snapshot.root);
      return (
        snapshot.root.isConnected &&
        snapshot.root.innerHTML === snapshot.html &&
        nodes.length === snapshot.nodes.length &&
        nodes.every((node, index) => node === snapshot.nodes[index])
      );
    }),
  ).toBe(true);
  expect(
    await before.evaluate((snapshot) => ({
      value: snapshot.input.value,
      focused: document.activeElement === snapshot.input,
      start: snapshot.input.selectionStart,
      end: snapshot.input.selectionEnd,
      direction: snapshot.input.selectionDirection,
    })),
  ).toEqual({
    value: "caller dirty draft",
    focused: true,
    start: 2,
    end: 7,
    direction: "backward",
  });
  expect(await styles(page)).toEqual(css);
  await expect(
    root(page, "spin-mount-spin").getByRole("progressbar", { includeHidden: true }),
  ).toHaveCount(0);
  await runtime(page, "spin-public-caller", "mount");
  await expect(
    root(page, "spin-mount-spin").getByRole("progressbar", { includeHidden: true }),
  ).toHaveAttribute("aria-valuenow", "50");
  await expect(root(page, "spin-mount-late")).toHaveValue("caller draft");
  await root(page, "spin-mount-late").fill("caller retry works");
  await expect(root(page, "spin-mount-late")).toHaveValue("caller retry works");
  await runtime(page, "spin-public-caller", "destroy");
  await caller.evaluate((node) => node.remove());
  expect(await styles(page)).toEqual(css);
  healthy(log);
});

test("Spin indicator fragments retain both children through a public remount", async ({ page }) => {
  const log = await open(page);
  const owner = root(page, "spin-fragment");
  const grouped = owner.locator('[data-antgo-spin-custom="spin-fragment"]');
  await expect(grouped).toHaveCSS("display", "contents");
  await expect(grouped.locator(":scope > strong")).toHaveText("同步中");
  await expect(grouped.locator(":scope > span")).toHaveText("…");
  await runtime(page, "spin-fragment", "destroy");
  await runtime(page, "spin-fragment", "mount");
  await expect(grouped.locator(":scope > *")).toHaveCount(2);
  healthy(log);
});

test("Showcase Spin fades the same fullscreen layer in and out", async ({ page }) => {
  const healthy = await openComponent(page, "/components/spin?example=spin-demo-fullscreen");
  const layer = page.locator(".ant-spin-fullscreen");
  const motion = await layer.evaluateHandle((node) => {
    const result = { node, transitions: 0 };
    node.addEventListener("transitionrun", (event) => {
      if (
        event instanceof TransitionEvent &&
        event.target === node &&
        event.propertyName === "opacity"
      )
        result.transitions++;
    });
    return result;
  });
  await page.locator(".demo-stage").getByRole("button").click();
  await expect(layer).toHaveCSS("opacity", "1");
  await expect(layer).toHaveCSS("opacity", "0");
  expect(
    await motion.evaluate(({ node, transitions }) => node.isConnected && transitions === 2),
  ).toBe(true);
  await healthy();
});
