import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { chromium } from "../../tools/web/node_modules/@playwright/test/index.mjs";
import { build } from "../../tools/web/node_modules/esbuild/lib/main.js";

let browser, page;
before(async () => {
  const result = await build({
    entryPoints: [new URL("./filter-view.ts", import.meta.url).pathname],
    bundle: true,
    write: false,
    format: "iife",
    globalName: "FilterView",
    platform: "browser",
    nodePaths: [new URL("../../tools/web/node_modules", import.meta.url).pathname],
  });
  // Browser plugin not available. These contracts use only native DOM nodes on
  // an empty headless page; no application, assets build or server is started.
  browser = await chromium.launch({ headless: true });
  page = await browser.newPage();
  await page.setContent("<!doctype html><title>Table filter physical owners</title><body></body>");
  await page.addScriptTag({ content: result.outputFiles[0].text });
});
after(async () => browser?.close());

test("filter div adoption never takes Menu banks, including the first switch to Empty", async () => {
  const actual = await page.evaluate(() => {
    const results = [];
    for (const empty of [false, true]) {
      document.body.innerHTML = `<div id="popup" data-antgo-table-filter-popup="table" data-antgo-table-filter-column="name"><ul id="menu" data-antgo-component="menu"></ul><div id="bank" hidden data-antgo-menu-bank="menu"><template id="menu-source"></template></div><div id="buttons"><button id="reset">Reset</button><button id="confirm">Confirm</button></div></div>`;
      const api = window.FilterView,
        popup = document.getElementById("popup"),
        menu = document.getElementById("menu"),
        bank = document.getElementById("bank"),
        buttons = document.getElementById("buttons"),
        emptyRoot = document.createElement("div"),
        retired = [],
        node = (type, props = {}, children) => ({ type, props, children }),
        plan = {
          key: "name",
          custom: false,
          content: node("div", { className: "filter" }, [
            node(empty ? "Empty" : "Menu"),
            node("div", { className: "filter-buttons" }, [
              node("Button", { type: "link" }),
              node("Button", { type: "primary" }),
            ]),
          ]),
        },
        resolve = (type, value) => {
          if (type === "Menu") return api.filterOwnedNodes(menu, type);
          if (type === "Empty") return [emptyRoot];
          return [document.getElementById(value.props.type === "link" ? "reset" : "confirm")];
        };
      emptyRoot.id = "empty";
      emptyRoot.dataset.antgoComponent = "empty";
      for (let index = 0; index < 2; index++)
        api.paintFilterContent(popup, plan, resolve, (element) => retired.push(element.id));
      results.push({
        children: [...popup.children].map((element) => element.id),
        bankClass: bank.className,
        sourceStayed: bank.querySelector("#menu-source") !== null,
        buttonsStayed: document.getElementById("buttons") === buttons,
        resetParent: document.getElementById("reset").parentElement.id,
        confirmParent: document.getElementById("confirm").parentElement.id,
        buttonsVisible: !buttons.hidden && !buttons.closest("[hidden]"),
        retired,
      });
    }
    return results;
  });
  const common = {
    bankClass: "",
    sourceStayed: true,
    buttonsStayed: true,
    resetParent: "buttons",
    confirmParent: "buttons",
    buttonsVisible: true,
  };
  assert.deepEqual(actual, [
    { ...common, children: ["menu", "bank", "buttons"], retired: [] },
    { ...common, children: ["empty", "buttons"], retired: ["menu", "bank"] },
  ]);
});

test("filter reconciliation retains Tree root, sources and icons as one physical declaration", async () => {
  const actual = await page.evaluate(() => {
    document.body.innerHTML = `<div id="popup" data-antgo-table-filter-popup="table" data-antgo-table-filter-column="name"><div id="tree-root" data-antgo-component="tree"><input id="draft" value="draft"></div><template id="sources" data-antgo-tree-sources="tree-root"><div id="row-source"></div></template><template id="icons" data-antgo-tree-icons="tree-root"></template></div>`;
    const api = window.FilterView,
      popup = document.getElementById("popup"),
      tree = document.getElementById("tree-root"),
      sources = document.getElementById("sources"),
      icons = document.getElementById("icons"),
      draft = document.getElementById("draft"),
      retired = [],
      plan = {
        key: "name",
        custom: false,
        content: {
          type: "div",
          props: { className: "filter" },
          children: { type: "Tree", props: {} },
        },
      };
    draft.focus();
    for (let index = 0; index < 2; index++)
      api.paintFilterContent(
        popup,
        plan,
        (type) => api.filterOwnedNodes(tree, type),
        (element) => retired.push(element.id),
      );
    const result = {
      ids: [...popup.children].map((element) => element.id),
      rootStayed: document.getElementById("tree-root") === tree,
      sourcesStayed: tree.nextElementSibling === sources,
      iconsStayed: sources.nextElementSibling === icons,
      rowSourceStayed: sources.content.querySelector("#row-source") !== null,
      focused: document.activeElement === draft,
      retired,
    };
    icons.dataset.antgoTreeIcons = "foreign";
    try {
      api.filterOwnedNodes(tree, "Tree");
    } catch (error) {
      result.foreign = error.message;
    }
    return result;
  });
  assert.deepEqual(actual, {
    ids: ["tree-root", "sources", "icons"],
    rootStayed: true,
    sourcesStayed: true,
    iconsStayed: true,
    rowSourceStayed: true,
    focused: true,
    retired: [],
    foreign: "table: actual Tree sources are missing",
  });
});
