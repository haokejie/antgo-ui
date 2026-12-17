import assert from "node:assert/strict";
import { test } from "node:test";
import { chromium } from "@playwright/test";
import { build } from "esbuild";

test("Form root-private variables, dotted selectors and CSSVar aliases stay separate in real CSSOM", async () => {
  const bundle = await build({
    stdin: {
      resolveDir: new URL("../../", import.meta.url).pathname,
      loader: "ts",
      contents:
        'export {activateStructuralStyle} from "./internal/browser/shared/structural-style"; export {default as rules} from "./internal/schema/formstyles/rules.json";',
    },
    bundle: true,
    write: false,
    platform: "browser",
    format: "iife",
    globalName: "FormStyle",
    nodePaths: [new URL("./node_modules", import.meta.url).pathname],
  });
  // Browser plugin not available; use the same installed headless Chromium as
  // the repository DOM contracts, without starting a document server.
  const browser = await chromium.launch({ headless: true }),
    errors = [];
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    page.on("pageerror", (error) => errors.push(error.message));
    await page.setContent("<!doctype html><title>Form style prefix contract</title><body></body>");
    await page.addScriptTag({ content: bundle.outputFiles[0].text });
    assert.equal(page.url(), "about:blank");
    assert.equal(await page.title(), "Form style prefix contract");
    const actual = await page.evaluate(() => {
      const { activateStructuralStyle, rules } = window.FormStyle;
      const cases = [
        { root: "ant", variable: "--ant-grid-display", hash: "form-prefix-ant" },
        { root: "ac.me", variable: "--acme-grid-display", hash: "form-prefix-dot" },
        {
          root: "root__HASH__",
          variable: "--root__HASH__-grid-display",
          hash: "form-prefix-literal",
        },
      ];
      return cases.map((input) => {
        const prefix = "local-form",
          icon = "local-icon",
          existing = new Set(document.head.querySelectorAll("style"));
        document.body.innerHTML = `<section class="${prefix} ${input.hash}"><div class="${prefix}-item ${input.hash}"><div class="${prefix}-item-label"><label><i id="icon" class="${icon}"></i></label></div><div id="control" class="${prefix}-item-control"><div id="content" class="${prefix}-item-control-input-content"><button type="button" role="switch" class="${input.root}-switch">control</button></div></div></div></section>`;
        activateStructuralStyle(
          "form",
          rules.component,
          prefix,
          input.hash,
          "tenant",
          { events: { onRollback() {} } },
          input.root,
          icon,
        );
        const node = [...document.head.querySelectorAll("style")].find(
            (style) => !existing.has(style),
          ),
          control = document.getElementById("control"),
          content = document.getElementById("content"),
          iconNode = document.getElementById("icon"),
          styleRules = [...node.sheet.cssRules].filter((rule) => rule instanceof CSSStyleRule),
          privateRule = styleRules.find(
            (rule) =>
              rule.style.getPropertyValue(input.variable) === "flex" &&
              control.matches(rule.selectorText),
          ),
          rootRule = styleRules.find(
            (rule) =>
              rule.selectorText.includes("-switch") &&
              rule.style.display === "flex" &&
              content.matches(rule.selectorText),
          ),
          iconRule = styleRules.find(
            (rule) => rule.selectorText.includes(icon) && iconNode.matches(rule.selectorText),
          );
        return {
          root: input.root,
          source: rules.source,
          ruleCount: node.sheet.cssRules.length,
          privateRule: !!privateRule,
          rootSelectorMatches: !!rootRule,
          iconSelectorMatches: !!iconRule,
          privateValue: getComputedStyle(control).getPropertyValue(input.variable).trim(),
          inheritedValue: getComputedStyle(content).getPropertyValue(input.variable).trim(),
          contentDisplay: getComputedStyle(content).display,
          aliasedPrivateValue: getComputedStyle(control)
            .getPropertyValue("--tenant-grid-display")
            .trim(),
          normalTokenAlias: node.textContent.includes("var(--tenant-color-text)"),
          originalNormalToken: node.textContent.includes("var(--ant-color-text)"),
          literalVariable: node.textContent.includes(`${input.variable}:flex`),
        };
      });
    });
    assert.equal(actual.length, 3);
    for (const row of actual) {
      assert.match(row.source, /antd@6\.7\.4 f7d669e065e0d1a4cc0f36c9afbb37a98a699812/);
      assert.ok(row.ruleCount > 0, row.root);
      assert.equal(row.privateRule, true, row.root);
      assert.equal(row.rootSelectorMatches, true, row.root);
      assert.equal(row.iconSelectorMatches, true, row.root);
      assert.equal(row.privateValue, "flex", row.root);
      assert.equal(row.inheritedValue, "flex", row.root);
      assert.equal(row.contentDisplay, "flex", row.root);
      assert.equal(row.aliasedPrivateValue, "", row.root);
      assert.equal(row.normalTokenAlias, true, row.root);
      assert.equal(row.originalNormalToken, false, row.root);
      assert.equal(row.literalVariable, true, row.root);
    }
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
});
