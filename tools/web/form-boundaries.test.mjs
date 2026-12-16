import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { chromium } from "@playwright/test";
import { build } from "esbuild";

let browser, page;
const errors = [];
before(async () => {
  const bundle = await build({
    stdin: {
      resolveDir: new URL("../../", import.meta.url).pathname,
      loader: "ts",
      contents:
        'export * from "./internal/browser/shared/form-boundaries"; export {linkPortal,logicalParent} from "./internal/browser/shared/logical-tree"; export {fieldChange,fieldValidate} from "./internal/browser/shared/fields";',
    },
    bundle: true,
    write: false,
    platform: "browser",
    format: "iife",
    globalName: "FormDOM",
    nodePaths: [new URL("./node_modules", import.meta.url).pathname],
  });
  // Browser plugin not available. This uses the repository's installed
  // headless Chromium directly; no document server or application is started.
  browser = await chromium.launch({ headless: true });
  page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  page.on("pageerror", (error) => errors.push(error.message));
  await page.setContent("<!doctype html><title>Form boundary contracts</title><body></body>");
  await page.addScriptTag({ content: bundle.outputFiles[0].text });
  assert.equal(page.url(), "about:blank");
  assert.equal(await page.title(), "Form boundary contracts");
});
after(async () => {
  await browser?.close();
  assert.deepEqual(errors, []);
});

test("transparent sibling and mixed nested Forms filter owners through their actual end markers", async () => {
  const actual = await page.evaluate(() => {
    const api = window.FormDOM;
    document.body.innerHTML = `
      <form id="outer" data-antgo-component="form">
        <input id="before" data-probe>
        <template id="first" data-antgo-component="form" data-antgo-form-transparent="true"></template>
        <input id="first-own" data-probe>
        <div>
          <template id="inner" data-antgo-component="form" data-antgo-form-transparent="true"></template>
          <input id="inner-own" data-probe>
          <template data-antgo-form-end="inner"></template>
          <input id="first-after-inner" data-probe>
          <section id="custom" data-antgo-component="form"><input id="custom-own" data-probe></section>
        </div>
        <template id="first-end" data-antgo-form-end="first"></template>
        <template id="second" data-antgo-component="form" data-antgo-form-transparent="true"></template>
        <input id="second-own" data-probe>
        <template data-antgo-form-end="second"></template>
        <input id="after" data-probe>
      </form>
      <input id="outside" data-probe>`;
    const get = (id) => document.getElementById(id),
      elements = (id) => api.formElements(get(id), "[data-probe]").map((node) => node.id);
    return {
      outer: elements("outer"),
      first: elements("first"),
      second: elements("second"),
      inner: elements("inner"),
      custom: elements("custom"),
      outside: api.nearestForm(get("outside"))?.id ?? null,
      after: api.nearestForm(get("after"))?.id,
      end: api.formBoundary(get("first")).end.id,
      containsAfter: api.formContains(get("first"), get("after")),
      containsOwn: api.formContains(get("first"), get("first-own")),
    };
  });
  assert.deepEqual(actual, {
    outer: ["before", "after"],
    first: ["first-own", "first-after-inner"],
    second: ["second-own"],
    inner: ["inner-own"],
    custom: ["custom-own"],
    outside: null,
    after: "outer",
    end: "first-end",
    containsAfter: false,
    containsOwn: true,
  });
});

test("detached Region parentOf preserves its own markers and real Portal links override physical owners", async () => {
  const actual = await page.evaluate(() => {
    const api = window.FormDOM;
    document.body.innerHTML = `
      <template id="owner" data-antgo-component="form" data-antgo-form-transparent="true"></template>
      <section id="region"><span id="anchor"></span></section>
      <template data-antgo-form-end="owner"></template>
      <section id="foreign" data-antgo-component="form"><div id="popup"><input id="portal-field" data-probe></div></section>`;
    const get = (id) => document.getElementById(id),
      fragment = document.createDocumentFragment(),
      wrapper = document.createElement("div"),
      detached = document.createElement("input");
    wrapper.append(detached);
    fragment.append(wrapper);
    const parentOf = (node) =>
        node.parentNode === fragment ? get("region") : api.logicalParent(node),
      regionOwner = api.nearestForm(detached, parentOf)?.id;
    const source = document.createElement("template");
    source.innerHTML =
      '<template id="fresh" data-antgo-component="form" data-antgo-form-transparent="true"></template><input id="fresh-field"><template data-antgo-form-end="fresh"></template>';
    const fresh = source.content,
      freshField = fresh.querySelector("input"),
      freshParent = (node) => (node.parentNode === fresh ? get("region") : api.logicalParent(node)),
      freshPhysical = api.nearestForm(freshField)?.id,
      freshProjected = api.nearestForm(freshField, freshParent)?.id,
      before = api.nearestForm(get("portal-field"))?.id,
      release = api.linkPortal(get("popup"), get("anchor"));
    let linked, ownerFields, foreignFields;
    try {
      linked = api.nearestForm(get("portal-field"))?.id;
      ownerFields = api.formElements(get("owner"), "[data-probe]").map((node) => node.id);
      foreignFields = api.formElements(get("foreign"), "[data-probe]").map((node) => node.id);
    } finally {
      release();
    }
    return {
      regionOwner,
      freshPhysical,
      freshProjected,
      before,
      linked,
      ownerFields,
      foreignFields,
      after: api.nearestForm(get("portal-field"))?.id,
    };
  });
  assert.deepEqual(actual, {
    regionOwner: "owner",
    freshPhysical: "fresh",
    freshProjected: "fresh",
    before: "foreign",
    linked: "owner",
    ownerFields: ["portal-field"],
    foreignFields: [],
    after: "foreign",
  });
});

test("Ref, List and field notifications use the marker owner and reject missing or crossed boundaries", async () => {
  const actual = await page.evaluate(() => {
    const api = window.FormDOM;
    document.body.innerHTML = `
      <section id="outer" data-antgo-component="form">
        <template id="owner" data-antgo-component="form" data-antgo-form-transparent="true"></template>
        <template id="list" data-antgo-form-list="{}"></template>
        <template id="item" data-antgo-form-item="{}" data-antgo-form-no-style="true"></template>
        <input id="field" data-antgo-form="owner" data-antgo-field-item="item" data-antgo-field-control="field-control">
        <template data-antgo-form-item-end="item"></template>
        <template data-antgo-form-list-end="list"></template>
        <section id="nested" data-antgo-component="form"><div id="nested-item" data-antgo-form-item="{}"><input id="nested-field" data-antgo-form="nested" data-antgo-field-item="nested-item" data-antgo-field-control="nested-control"></div></section>
        <template id="owner-end" data-antgo-form-end="owner"></template>
        <div id="outer-item" data-antgo-form-item="{}"><input id="outer-field" data-antgo-form="outer" data-antgo-field-item="outer-item" data-antgo-field-control="outer-control"></div>
      </section>`;
    const get = (id) => document.getElementById(id),
      notices = [],
      failure = (callback) => {
        try {
          callback();
          return null;
        } catch (error) {
          return error.message;
        }
      };
    for (const id of ["outer", "owner", "nested"])
      get(id).addEventListener("antgo:field-change", (event) =>
        notices.push({ owner: id, target: event.target.id, ...event.detail }),
      );
    const ref = get("owner"),
      item = api.fieldItem(get("field")),
      list = api.listBoundary(get("list")),
      ownItems = api.formElements(ref, "[data-antgo-form-item]").map((node) => node.id);
    api.fieldChange(get("field"), "change", true);
    api.fieldValidate(get("field"));
    api.fieldChange(get("nested-field"), "blur");
    api.fieldChange(get("outer-field"), "change", true);
    get("field").dataset.antgoForm = "outer";
    const mismatch = failure(() => api.fieldChange(get("field"), "change"));
    get("field").dataset.antgoForm = "owner";
    get("field").dataset.antgoFieldItem = "outer-item";
    const wrongItem = failure(() => api.fieldItem(get("field")));
    get("field").dataset.antgoFieldItem = "item";
    const itemEnd = document.querySelector('[data-antgo-form-item-end="item"]');
    itemEnd.remove();
    const missingItem = failure(() => api.itemBoundary(get("item")));
    get("owner-end").remove();
    const missingForm = failure(() => api.formBoundary(ref));
    const crossing = document.createElement("div");
    crossing.innerHTML =
      '<template id="a" data-antgo-component="form" data-antgo-form-transparent="true"></template><template id="b" data-antgo-component="form" data-antgo-form-transparent="true"></template><template data-antgo-form-end="a"></template><template data-antgo-form-end="b"></template><input>';
    document.body.append(crossing);
    const crossed = failure(() => api.nearestForm(crossing.querySelector("input")));
    return {
      isRoot: api.isFormRoot(ref),
      item: item.id,
      listStart: list.start.id,
      listEnd: list.end.dataset.antgoFormListEnd,
      ownItems,
      notices,
      mismatch,
      wrongItem,
      missingItem,
      missingForm,
      crossed,
    };
  });
  assert.deepEqual(
    {
      isRoot: actual.isRoot,
      item: actual.item,
      listStart: actual.listStart,
      listEnd: actual.listEnd,
      ownItems: actual.ownItems,
    },
    { isRoot: true, item: "item", listStart: "list", listEnd: "list", ownItems: ["item"] },
  );
  assert.deepEqual(actual.notices, [
    {
      owner: "owner",
      target: "owner",
      control: "field-control",
      trigger: "change",
      phase: "value",
      changed: true,
    },
    {
      owner: "owner",
      target: "owner",
      control: "field-control",
      trigger: "change",
      phase: "validate",
      changed: false,
    },
    {
      owner: "nested",
      target: "nested",
      control: "nested-control",
      trigger: "blur",
      phase: "validate",
      changed: false,
    },
    {
      owner: "outer",
      target: "outer",
      control: "outer-control",
      trigger: "change",
      phase: "value",
      changed: true,
    },
  ]);
  assert.match(actual.mismatch, /missing field controller/);
  assert.match(actual.wrongItem, /missing field owner/);
  assert.match(actual.missingItem, /missing NoStyle end marker/);
  assert.match(actual.missingForm, /transparent end marker/);
  assert.match(actual.crossed, /crossing transparent boundaries/);
});
