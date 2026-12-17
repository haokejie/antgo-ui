import { readFile } from "node:fs/promises";
import path from "node:path";
import { build, expect, type Page, recordConsoleError, test } from "../../tools/web/testing";

type Health = { errors: string[]; pageErrors: string[] };
type NativePart = {
  target: string;
  tag: string;
  classTokens: string[];
  attributes: Record<string, string | null>;
  computed: Record<string, string>;
};
type NativeCase = {
  id: string;
  theme: string;
  input: { props: Record<string, unknown> };
  parts: NativePart[];
  childClasses: string[][];
  text: string;
  illustration: null | {
    attributes: Record<string, string>;
    title: string;
    elementCount: number;
    markup: string;
  };
};
const part = (page: Page, id: string, name: string) =>
  page.locator(
    `#${id} [data-antgo-semantic-part="${name}"][data-antgo-semantic-part-owner="${id}"]`,
  );
function watch(page: Page): Health {
  const log: Health = { errors: [], pageErrors: [] };
  page.on("pageerror", (error) => log.pageErrors.push(error.message));
  page.on("console", (message) => {
    if (message.type() !== "error") return;
    const text = message.text();
    if (
      text !==
      "[antgo: Result] `icon` is using ReactNode instead of string naming in v4. Please check `smile` at https://ant.design/components/icon"
    )
      recordConsoleError(message, log.errors);
  });
  return log;
}
async function navigate(page: Page, suffix = "") {
  const response = await page.goto(`/components/result?csp=strict&fixtures=1${suffix}`);
  expect(response?.status()).toBe(200);
  expect(response?.headers()["content-security-policy"]).toContain("style-src-attr 'none'");
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
}
async function open(page: Page) {
  const log = watch(page);
  await navigate(page);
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
async function runtime(page: Page, id: string, action: "mount" | "destroy") {
  await page.evaluate(
    async ({ id, action }) => {
      const entry = document.querySelector<HTMLScriptElement>('script[type="module"][src]');
      const root = document.getElementById(id);
      if (!entry || !root) throw Error("missing Result runtime root");
      const module = await import(entry.src);
      await module[action](root);
    },
    { id, action },
  );
}
async function revision(page: Page) {
  return Number(await page.locator("#result-region-target").getAttribute("data-antgo-revision"));
}
async function replace(page: Page, mode: string) {
  const response = page.waitForResponse("**/actions/result-region");
  await page.locator("#result-region-editor").fill(mode);
  return response;
}
async function update(page: Page, mode: string) {
  const before = await revision(page);
  expect((await replace(page, mode)).status()).toBe(200);
  await expect(page.locator("#result-region-target")).toHaveAttribute(
    "data-antgo-revision",
    String(before + 1),
  );
}

test("SSR preserves seven statuses, actual div roots, native symbols and fixed exception illustrations", async ({
  browser,
}) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  const page = await context.newPage();
  await page.goto("/components/result?csp=strict&fixtures=1");
  await expect(page.getByRole("heading", { name: "Result 结果页", exact: true })).toHaveCount(1);
  for (const [status, icon] of [
    ["success", "check-circle"],
    ["error", "close-circle"],
    ["info", "exclamation-circle"],
    ["warning", "warning"],
  ]) {
    const root = page.locator(`#result-${status}-demo [data-antgo-component="result"]`);
    await expect(root.and(page.locator("div"))).toHaveCount(1);
    await expect(root).not.toHaveAttribute("role");
    await expect(root).toHaveClass(new RegExp(`ant-result-${status}`));
    await expect(root.locator('[role="img"]')).toHaveAttribute("aria-label", icon as string);
  }
  for (const [status, width, title] of [
    ["403", "251", "Unauthorized"],
    ["404", "252", "No Found"],
    ["500", "254", "Server Error"],
  ]) {
    const root = page.locator(`#result-${status}-demo [data-antgo-component="result"]`);
    const image = root.locator(".ant-result-image");
    await expect(image).toHaveCSS("width", "250px");
    await expect(image).toHaveCSS("height", "295px");
    await expect(image.locator("svg")).toHaveAttribute("width", width as string);
    await expect(image.locator("svg")).toHaveAttribute("height", "294");
    await expect(image.locator("svg > title")).toHaveText(title as string);
    await expect(image.locator("defs,[id],use")).toHaveCount(0);
  }
  await expect(page.locator("[style]")).toHaveCount(0);
  await context.close();
});

test("logical zero and opaque empty slots retain the six native semantic targets", async ({
  page,
}) => {
  const log = await open(page);
  await expect(part(page, "result-content-zero", "icon")).toHaveText("0");
  await expect(part(page, "result-content-zero", "title")).toHaveText("0");
  await expect(part(page, "result-content-zero", "subTitle")).toBeEmpty();
  await expect(part(page, "result-content-zero", "extra")).toHaveCount(1);
  await expect(part(page, "result-content-zero", "extra")).toBeEmpty();
  await expect(part(page, "result-content-zero", "body")).toHaveText("按逻辑内容决定包装。");
  expect(
    await page
      .locator("#result-content-zero")
      .evaluate((node) =>
        [...node.children].map((child) => (child as HTMLElement).dataset.antgoSemanticPart),
      ),
  ).toEqual(["icon", "title", "subTitle", "extra", "body"]);
  healthy(log);
});

test("an Extra control sends one real endpoint callback per activation and preserves Result body @smoke", async ({
  page,
}) => {
  const log = await open(page);
  const requests: unknown[] = [];
  page.on("request", (request) => {
    if (new URL(request.url()).pathname === "/actions/result-extra")
      requests.push(request.postDataJSON());
  });
  const first = page.waitForResponse("**/actions/result-extra");
  await page.locator("#result-extra-action").click();
  expect((await first).status()).toBe(200);
  await expect(page.locator("#result-action-reply")).toHaveValue("已完成重新生成");
  expect(requests).toHaveLength(1);
  const second = page.waitForResponse("**/actions/result-extra");
  await page.locator("#result-extra-action").press("Enter");
  expect((await second).status()).toBe(200);
  expect(requests).toHaveLength(2);
  await expect(part(page, "result-action-root", "body")).toHaveText("可以在正文中放置业务说明。");
  healthy(log);
});

test("Provider Result is replaced as a whole while local semantic roots remain independent", async ({
  page,
}) => {
  const log = await open(page);
  await expect(page.locator("#result-provider-item")).toHaveClass(/result-provider-class/);
  await expect(part(page, "result-provider-item", "title")).toHaveCSS("font-weight", "600");
  await expect(page.locator("#result-provider-reset")).not.toHaveClass(/result-provider-class/);
  await expect(part(page, "result-provider-reset", "title")).toHaveCSS("font-weight", "400");
  healthy(log);
});

test("same-prefix status cascades and independent prefix hooks retain native ownership through remount", async ({
  page,
}) => {
  const log = await open(page);
  await expect(part(page, "result-nested-same-inner", "icon")).toHaveCSS(
    "color",
    "rgb(250, 173, 20)",
  );
  await expect(part(page, "result-nested-custom-inner", "icon")).toHaveCSS(
    "color",
    "rgb(22, 119, 255)",
  );
  const hooks = () =>
    page
      .locator("head style[data-antgo-shared-style]")
      .evaluateAll(
        (nodes) => nodes.filter((node) => node.textContent?.includes("custom-result-icon")).length,
      );
  expect(await hooks()).toBe(1);
  await runtime(page, "result-nested-custom-inner", "destroy");
  expect(await hooks()).toBe(0);
  await runtime(page, "result-nested-custom-inner", "mount");
  await runtime(page, "result-nested-custom-inner", "mount");
  expect(await hooks()).toBe(1);
  await expect(part(page, "result-nested-custom-inner", "icon")).toHaveCSS(
    "color",
    "rgb(22, 119, 255)",
  );
  healthy(log);
});

test("Region same preserves child drafts, reset creates focused defaults and final removal clears ownership", async ({
  page,
}) => {
  const log = await open(page);
  await page.locator("#result-region-child").fill("编辑内部");
  await page.locator("#result-region-outside").fill("编辑外部");
  await update(page, "same");
  await expect(page.locator("#result-region-child")).toHaveValue("编辑内部");
  await expect(page.locator("#result-region-outside")).toHaveValue("编辑外部");
  await expect(page.locator("#result-region-editor")).toBeFocused();
  await update(page, "reset");
  await expect(page.locator("#result-region-child")).toHaveValue("内部草稿");
  await expect(page.locator("#result-region-outside")).toHaveValue("外部草稿");
  await expect(page.locator("#result-region-child")).toBeFocused();
  await update(page, "empty");
  await expect(page.locator("#result-region-kept")).toHaveCount(0);
  await expect(page.locator("#result-region-child")).toHaveCount(0);
  await update(page, "same");
  await expect(page.locator("#result-region-child")).toHaveValue("内部草稿");
  healthy(log);
});

for (const mode of ["bad", "late"])
  test(`server ${mode} Region failure retains the old native Result, input drafts and head order`, async ({
    page,
  }) => {
    const log = await open(page);
    await page.locator("#result-region-child").fill("保留内部");
    await page.locator("#result-region-outside").fill("保留外部");
    const original = await page.locator("#result-region-kept").elementHandle();
    const before = await revision(page);
    const css = await styles(page);
    expect((await replace(page, mode)).status()).toBe(500);
    await expect.poll(() => log.errors.length).toBeGreaterThan(0);
    expect(
      await original?.evaluate((node) => node === document.getElementById("result-region-kept")),
    ).toBe(true);
    expect(await revision(page)).toBe(before);
    await expect(page.locator("#result-region-child")).toHaveValue("保留内部");
    await expect(page.locator("#result-region-outside")).toHaveValue("保留外部");
    await expect(page.locator("#result-region-editor")).toBeFocused();
    expect(await styles(page)).toEqual(css);
    expect(log.pageErrors).toEqual([]);
  });

test("a real theme stylesheet after-original fault restores CSS and allows the same token action to retry", async ({
  page,
}) => {
  const log = await open(page);
  const css = await styles(page);
  const root = await page.locator("#result-theme-root").elementHandle();
  await page.evaluate(() => {
    const original = Object.getOwnPropertyDescriptor(Node.prototype, "textContent");
    if (!original?.set) throw Error("missing native textContent setter");
    const setText = original.set;
    Object.defineProperty(Node.prototype, "textContent", {
      ...original,
      set(value: string | null) {
        setText.call(this, value);
        if (
          this instanceof HTMLStyleElement &&
          this.id === "antgo-theme-style-result-theme-scope"
        ) {
          Object.defineProperty(Node.prototype, "textContent", original);
          throw Error("result theme stylesheet after-original fault");
        }
      },
    });
  });
  const wave = page.locator("#result-theme-token [data-antgo-wave]");
  const waveStarted = wave.waitFor({ state: "attached" });
  await page.locator("#result-theme-token").click();
  await waveStarted;
  await expect
    .poll(() =>
      log.errors.some((message) =>
        message.includes("result theme stylesheet after-original fault"),
      ),
    )
    .toBe(true);
  await expect(page.locator("[data-antgo-wave]")).toHaveCount(0);
  expect(await styles(page)).toEqual(css);
  expect(
    await root?.evaluate((node) => node === document.getElementById("result-theme-root")),
  ).toBe(true);
  await expect(part(page, "result-theme-root", "title")).toHaveCSS("font-size", "24px");
  await page.locator("#result-theme-token").click();
  await expect(part(page, "result-theme-root", "title")).toHaveCSS("font-size", "30px");
  await expect(part(page, "result-theme-root", "icon").locator('[role="img"]')).toHaveCSS(
    "font-size",
    "84px",
  );
  expect(
    log.errors.every((message) => message.includes("result theme stylesheet after-original fault")),
  ).toBe(true);
  expect(log.pageErrors).toEqual([]);
});

test("a shared style append after-original fault leaves no orphan and a later public mount recovers", async ({
  page,
}) => {
  const log = await open(page);
  await runtime(page, "result-nested-custom-inner", "destroy");
  const result = await page.evaluate(async () => {
    const entry = document.querySelector<HTMLScriptElement>('script[type="module"][src]');
    const root = document.getElementById("result-nested-custom-inner");
    if (!entry || !root) throw Error("missing custom Result mount probe");
    const module = await import(entry.src);
    const before = [...document.querySelectorAll("head style")].map((n) => n.outerHTML);
    const original = Element.prototype.append;
    Element.prototype.append = function (...nodes: (Node | string)[]) {
      original.apply(this, nodes);
      if (
        nodes.some(
          (n) => n instanceof HTMLStyleElement && n.textContent?.includes("custom-result-icon"),
        )
      ) {
        Element.prototype.append = original;
        throw Error("result shared style after-original fault");
      }
    };
    let message = "";
    try {
      await module.mount(root);
    } catch (error) {
      message = String(error);
    }
    const after = [...document.querySelectorAll("head style")].map((n) => n.outerHTML);
    await module.mount(root);
    await module.mount(root);
    return { message, before, after };
  });
  expect(result.message).toContain("result shared style after-original fault");
  expect(result.after).toEqual(result.before);
  await expect(part(page, "result-nested-custom-inner", "title")).toHaveCSS("font-size", "24px");
  healthy(log);
});

test("invalid native ownership is rejected before styles are acquired and a valid mount stays usable", async ({
  page,
}) => {
  const log = await open(page);
  const result = await page.evaluate(async () => {
    const entry = document.querySelector<HTMLScriptElement>('script[type="module"][src]');
    const root = document.getElementById("result-action-root");
    if (!entry || !root) throw Error("missing Result admission probe");
    const module = await import(entry.src);
    await module.destroy(root);
    const before = [...document.querySelectorAll("head style")].map((n) => n.outerHTML);
    root.dataset.antgoSemanticOwner = "wrong";
    let message = "";
    try {
      await module.mount(root);
    } catch (error) {
      message = String(error);
    }
    const after = [...document.querySelectorAll("head style")].map((n) => n.outerHTML);
    root.dataset.antgoSemanticOwner = root.id;
    await module.mount(root);
    await module.mount(root);
    return { message, before, after };
  });
  expect(result.message).toContain("result: invalid native root");
  expect(result.after).toEqual(result.before);
  await page.locator("#result-extra-action").click();
  await expect(page.locator("#result-action-reply")).toHaveValue("已完成重新生成");
  healthy(log);
});

test("real default, dark, compact and component-token buttons update one existing Result scope", async ({
  page,
}) => {
  const log = await open(page);
  const root = await page.locator("#result-theme-root").elementHandle();
  for (const [mode, title, icon, margin, color] of [
    ["dark", "24px", "72px", "24px 0px 0px", "rgba(255, 255, 255, 0.85)"],
    ["compact", "20px", "60px", "16px 0px 0px", "rgba(0, 0, 0, 0.88)"],
    ["token", "30px", "84px", "12px 0px 0px", "rgba(0, 0, 0, 0.88)"],
    ["default", "24px", "72px", "24px 0px 0px", "rgba(0, 0, 0, 0.88)"],
  ]) {
    await page.locator(`#result-theme-${mode}`).click();
    await expect(part(page, "result-theme-root", "title")).toHaveCSS("font-size", title as string);
    await expect(part(page, "result-theme-root", "title")).toHaveCSS("color", color as string);
    await expect(part(page, "result-theme-root", "icon").locator('[role="img"]')).toHaveCSS(
      "font-size",
      icon as string,
    );
    await expect(part(page, "result-theme-root", "extra")).toHaveCSS("margin", margin as string);
    expect(await root?.evaluate((n) => n === document.getElementById("result-theme-root"))).toBe(
      true,
    );
  }
  healthy(log);
});

test("real390 touch keeps illustrations, Extra controls and scoped themes usable without inline CSS", async ({
  browser,
}) => {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  });
  const page = await context.newPage();
  const log = await open(page);
  await page.locator("#result-extra-action").tap();
  await expect(page.locator("#result-action-reply")).toHaveValue("已完成重新生成");
  await page.locator("#result-theme-compact").tap();
  await expect(part(page, "result-theme-root", "title")).toHaveCSS("font-size", "20px");
  await expect(page.locator("#result-404-demo .ant-result-image svg")).toHaveAttribute(
    "width",
    "252",
  );
  expect(
    await page.evaluate(() => {
      const nonce = document.getElementById("antgo-config")?.nonce;
      return {
        viewport: innerWidth,
        page: document.documentElement.scrollWidth,
        inline: document.querySelectorAll("[style]").length,
        nonce: [...document.querySelectorAll<HTMLStyleElement>("style")].every(
          (n) => n.nonce === nonce && n.sheet !== null,
        ),
      };
    }),
  ).toEqual({ viewport: 390, page: 390, inline: 0, nonce: true });
  healthy(log);
  await context.close();
});

for (const [prefix, icon] of [
  ["r$&", "glyph$&"],
  ["__ICON__", "__PREFIX__"],
  ["r$`", "glyph$'"],
  ["r$'", "glyph$`__ICON__"],
])
  test(`literal prefix ${prefix} and icon prefix ${icon} survive shared CSS boot and remount`, async ({
    page,
  }) => {
    const log = watch(page);
    await navigate(
      page,
      `&prefix=${encodeURIComponent(prefix as string)}&icon-prefix=${encodeURIComponent(icon as string)}`,
    );
    const root = page.locator("#result-prefix-root");
    await expect(root).toHaveAttribute("data-antgo-prefix", prefix as string);
    expect(await root.evaluate((n, prefix) => n.classList.contains(prefix), prefix as string)).toBe(
      true,
    );
    const glyph = part(page, "result-prefix-root", "icon").locator('[role="img"]');
    expect(await glyph.evaluate((n, icon) => n.classList.contains(icon), icon as string)).toBe(
      true,
    );
    await expect(glyph).toHaveAttribute("aria-label", "check-circle");
    await expect(glyph).toHaveCSS("font-size", "72px");
    await runtime(page, "result-prefix-root", "destroy");
    await runtime(page, "result-prefix-root", "mount");
    await runtime(page, "result-prefix-root", "mount");
    await expect(part(page, "result-prefix-root", "title")).toHaveCSS("font-size", "24px");
    await part(page, "result-prefix-alert", "close").click();
    await expect(page.locator("#result-prefix-alert")).toHaveCount(0);
    await expect(page.locator("[style]")).toHaveCount(0);
    healthy(log);
  });

// The pinned CSS fixtures use Chromium's font and line-box serialization.
// Compare Firefox to the same React inputs in its own engine, keeping the
// independent fixture's full list of semantic targets and computed properties.
async function nativeResultParts(page: Page, cases: NativeCase[]): Promise<NativePart[][]> {
  const bundle = await build({
    stdin: {
      contents: `
        import {createElement as h, Fragment} from 'react';
        import {createRoot} from 'react-dom/client';
        import {flushSync} from 'react-dom';
        import {ConfigProvider, Result, theme} from 'antd';
        const host = document.getElementById("oracle");
        const button = (label, id) => h('button', {type:'button','data-native-action':id}, label);
        function render(value) {
          if (!value?.node) return value;
          switch(value.node){
            case 'button': return button("Action", "true");
            case 'buttons': return h(Fragment,null,button('First','first'),button('Second','second'));
            case 'empty-fragment': return h(Fragment);
            case 'null-component': return h(()=>null);
            case 'svg': return h('svg',{'data-native-icon':'true',width:16,height:16,viewBox:'0 0 16 16'},h('path',{d:'M1 1h14v14H1z'}));
            case 'result': return result(value.props);
            case 'presented-image': return h(Result['PRESENTED_IMAGE_'+value.status]);
            default: throw Error('Unknown Result content '+value.node);
          }
        }
        function result(p){
          return h(Result,Object.fromEntries(Object.entries(p).map(([k,v])=>[k,render(v)])));
        }
        window.renderResult = ({input,theme:mode}) => {
          const tree=createRoot(host);
          let node=result(input.props);
          if(input.innerProvider)node=h(ConfigProvider,input.innerProvider,node);
          if(input.provider)node=h(ConfigProvider,input.provider,node);
          const settings={...input.theme,algorithm:theme[mode+'Algorithm'],cssVar:{key:'native-result'}};
          flushSync(()=>tree.render(h(ConfigProvider,{theme:settings},node)));
          return ()=>tree.unmount();
        };
      `,
      resolveDir: path.resolve(__dirname, "../../tools/web"),
    },
    bundle: true,
    write: false,
    define: { "process.env.NODE_ENV": '"production"' },
  });
  const file = bundle.outputFiles[0];
  if (!file) throw Error("missing Result React oracle");
  const oracle = await page.context().newPage();
  try {
    await oracle.setContent(
      '<!doctype html><html lang="zh-CN"><div id="oracle" style="width:600px;font-family:Courier New,monospace;font-size:27px;line-height:2;color:rgb(1,2,3);box-sizing:content-box"></div></html>',
    );
    await oracle.addScriptTag({ content: file.text });
    return await oracle.evaluate(
      (rows) =>
        rows.map((row) => {
          const unmount = (
            window as unknown as { renderResult: (row: NativeCase) => () => void }
          ).renderResult(row);
          try {
            const root = document.querySelector("#oracle > div");
            if (!root) throw Error("missing React Result");
            const prefix = row.input.props.prefixCls ?? "ant-result";
            return row.parts.map((part) => {
              let target = part.target;
              let owner = root;
              let base = prefix;
              if (target.startsWith("inner-")) {
                const nested = root.querySelector(":scope > .ant-result-body > div");
                if (!nested) throw Error("missing nested React Result");
                owner = nested;
                base =
                  (row.input.props.children as { props: { prefixCls?: string } }).props.prefixCls ??
                  "ant-result";
                target = target.slice(6);
              }
              let node: Element | null = owner;
              if (target === "icon-glyph" || target === "illustration")
                node = owner.querySelector(`:scope > .${base}-icon > *`);
              else if (target.startsWith("extra-child-"))
                node = owner.querySelector(
                  ":scope > ." +
                    base +
                    "-extra > :nth-child(" +
                    (Number(target.slice(12)) + 1) +
                    ")",
                );
              else if (target !== "root") node = owner.querySelector(`:scope > .${base}-${target}`);
              if (!node) throw Error(`missing React Result ${part.target}`);
              const css = getComputedStyle(node);
              return {
                ...part,
                computed: Object.fromEntries(
                  Object.keys(part.computed).map((k) => [k, css.getPropertyValue(k)]),
                ),
              };
            });
          } finally {
            unmount();
          }
        }),
      cases,
    );
  } finally {
    await oracle.close();
  }
}

for (const theme of ["default", "dark", "compact"])
  test(`all53 pinned native ${theme} Result inputs compare every selected field and static illustration`, async ({
    page,
    browserName,
  }) => {
    test.setTimeout(120_000);
    const log = watch(page);
    const fixture = JSON.parse(
      await readFile(path.resolve(__dirname, "../conformance/result.json"), "utf8"),
    ) as { cases: NativeCase[] };
    const cases = fixture.cases.filter((row) => row.theme === theme);
    expect(cases).toHaveLength(53);
    await page.setViewportSize({ width: 1000, height: 800 });
    const nativeParts =
      browserName === "firefox"
        ? await nativeResultParts(page, cases)
        : cases.map((row) => row.parts);
    for (const [index, row] of cases.entries()) {
      const expectedParts = nativeParts[index];
      if (!expectedParts) throw Error("missing Result reference case");

      await navigate(page, `&audit=${encodeURIComponent(row.id)}`);
      await page.mouse.move(0, 0);
      const actual = await page.locator("#result-audit-root").evaluate((root, row) => {
        const semantic = (node: Element, part: string) =>
          node.querySelector(`:scope>[data-antgo-semantic-part="${part}"]`);
        function target(name: string): Element {
          let owner: Element = root;
          let part = name;
          if (part.startsWith("inner-")) {
            const inner = semantic(root, "body")?.querySelector('[data-antgo-component="result"]');
            if (!inner) throw Error("missing nested Result");
            owner = inner;
            part = part.slice(6);
          }
          if (part === "root") return owner;
          if (part === "icon-glyph" || part === "illustration") {
            const glyph = semantic(owner, "icon")?.firstElementChild;
            if (!glyph) throw Error(`missing Result ${name}`);
            return glyph;
          }
          if (part.startsWith("extra-child-")) {
            const child = semantic(owner, "extra")?.children[Number(part.slice(12))];
            if (!child) throw Error(`missing Result ${name}`);
            return child;
          }
          const node = semantic(owner, part === "subtitle" ? "subTitle" : part);
          if (!node) throw Error(`missing Result ${name}`);
          return node;
        }
        const illustration = root.querySelector(":scope>.ant-result-image>svg");
        return {
          parts: row.parts.map((expected) => {
            const node = target(expected.target),
              css = getComputedStyle(node);
            return {
              target: expected.target,
              tag: node.tagName.toLowerCase(),
              classTokens: [...node.classList].filter((c) => !c.startsWith("css-")).sort(),
              // Product IDs/Refs are explicit Go additions; native Result does not forward id.
              attributes: Object.fromEntries(
                Object.keys(expected.attributes)
                  .filter((k) => k !== "id" || !["root", "inner-root"].includes(expected.target))
                  .map((k) => [k, node.getAttribute(k)]),
              ),
              computed: Object.fromEntries(
                Object.keys(expected.computed).map((k) => [k, css.getPropertyValue(k)]),
              ),
            };
          }),
          childClasses: [...root.children].map((n) =>
            [...n.classList].filter((c) => !c.startsWith("css-")).sort(),
          ),
          text: root.textContent,
          illustration: illustration
            ? {
                attributes: Object.fromEntries(
                  [...illustration.attributes]
                    .filter((a) => !a.name.startsWith("data-antgo-"))
                    .map((a) => [a.name, a.value]),
                ),
                title: illustration.querySelector("title")?.textContent,
                elementCount: illustration.querySelectorAll("*").length,
                markup: illustration.outerHTML.replace(/ data-antgo-[\w-]+="[^"]*"/g, ""),
              }
            : null,
        };
      }, row);
      expect(actual, row.id).toEqual({
        parts: expectedParts.map((p) => ({
          ...p,
          attributes: Object.fromEntries(
            Object.entries(p.attributes).filter(
              ([k]) => k !== "id" || !["root", "inner-root"].includes(p.target),
            ),
          ),
        })),
        childClasses: row.childClasses,
        text: row.text,
        illustration: row.illustration,
      });
    }
    healthy(log);
  });
