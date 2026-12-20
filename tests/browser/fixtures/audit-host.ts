import type { Page } from "../../../tools/web/testing";
import { inheritedLineHeights } from "./line-height";

const inherited = [
  "font-family",
  "font-size",
  "font-weight",
  "font-style",
  "line-height",
  "letter-spacing",
  "color",
  "direction",
  "text-align",
];

export type AuditHost = Awaited<ReturnType<typeof readAuditHost>>;

// Reproduce the host of the input on the React page. Portals outside that
// host must inherit the body styles without the documentation palette.
export async function readAuditHost(page: Page, selector: string) {
  const env = await page.locator(selector).evaluate((host, names) => {
    const read = (node: Element, keys: string[]) => {
      const style = getComputedStyle(node);
      return Object.fromEntries(keys.map((name) => [name, style.getPropertyValue(name)]));
    };
    const bodyCSS = read(document.body, [
      ...names,
      "margin-top",
      "margin-right",
      "margin-bottom",
      "margin-left",
    ]);
    const css = read(host, names);
    const site = host.closest(".docs-site");
    if (site) {
      const shell = getComputedStyle(site);
      for (const name of shell) {
        if (name.startsWith("--") && !name.startsWith("--ant-"))
          css[name] = shell.getPropertyValue(name);
      }
    }
    const { x, y, width } = host.getBoundingClientRect();
    return {
      bodyCSS,
      css,
      lang: document.documentElement.lang,
      documentHeight: document.documentElement.scrollHeight,
      flowEnd: document.body.getBoundingClientRect().bottom + scrollY,
      x,
      y,
      width,
    };
  }, inherited);
  const heights = await inheritedLineHeights(page, selector);
  env.bodyCSS["line-height"] = heights.body;
  env.css["line-height"] = heights.host;
  return env;
}

// Layout fixtures render the component directly into #holder. Read inherited
// values from the parent only, leaving the component's own styles under test.
export async function syncLayoutHost(
  page: Page,
  oracle: Page,
  id: string,
  layout: "flow" | "absolute",
) {
  const env = await page.locator(`#${id}`).evaluate(
    (root, { names, layout }) => {
      if (!root.parentElement) throw Error(`Missing host for ${root.id}`);
      const style = getComputedStyle(root.parentElement);
      if (layout === "flow") names.push("display", "flex-direction", "gap", "width", "max-width");
      // React must generate its own theme variables, just as in readAuditHost.
      for (const name of style)
        if (name.startsWith("--") && !name.startsWith("--ant-")) names.push(name);
      const css = Object.fromEntries(names.map((name) => [name, style.getPropertyValue(name)]));
      if (layout === "absolute") {
        const { x, y, width } = root.getBoundingClientRect();
        Object.assign(css, {
          position: "absolute",
          left: `${x}px`,
          top: `${y}px`,
          width: `${width}px`,
        });
      }
      return { lang: document.documentElement.lang, css };
    },
    { names: inherited, layout },
  );
  await oracle.locator("#holder").evaluate((holder, { lang, css }) => {
    document.documentElement.lang = lang;
    // Gecko can omit inherited names when enumerating computed styles. A rule
    // lets both snapshots discover the names through document.styleSheets.
    let sheet = document.querySelector<HTMLStyleElement>("#audit-host-style");
    if (!sheet) {
      sheet = document.createElement("style");
      sheet.id = "audit-host-style";
      document.head.append(sheet);
    }
    sheet.textContent = `#${holder.id} {}`;
    const rule = sheet.sheet?.cssRules[0];
    if (!(rule instanceof CSSStyleRule)) throw Error("Missing reference host rule");
    for (const [name, value] of Object.entries(css)) rule.style.setProperty(name, value);
  }, env);
}
