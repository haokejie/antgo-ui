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
        'export {Events} from "./internal/browser/runtime/events"; export {Models} from "./internal/browser/runtime/models";',
    },
    bundle: true,
    write: false,
    platform: "browser",
    format: "iife",
    globalName: "FormCommandOwner",
    nodePaths: [new URL("./node_modules", import.meta.url).pathname],
  });
  // Browser plugin not available. Exercise the actual Events planner in the
  // repository's headless Chromium, without a server or application page.
  browser = await chromium.launch({ headless: true });
  page = await browser.newPage();
  page.on("pageerror", (error) => errors.push(error.message));
  await page.setContent("<!doctype html><title>Form command owner contracts</title><body></body>");
  await page.addScriptTag({ content: bundle.outputFiles[0].text });
  await page.evaluate(() => {
    const api = window.FormCommandOwner;
    window.formCommandFixture = () => {
      document.body.replaceChildren();
      const codec = { kind: "object", properties: {}, required: [] },
        models = new api.Models([{ name: "store", codec, initial: {} }]),
        themes = { graph: {}, resources: new Set(), prepare: () => ({}) },
        events = new api.Events(
          { scope: "form-command-owner", development: false },
          models,
          (error) => {
            throw error;
          },
          themes,
          () => () => {},
        );
      const config = {
        clearOnDestroy: false,
        codec,
        events: [],
        hashClass: "",
        iconPrefix: "anticon",
        initial: {},
        layout: "horizontal",
        lists: [],
        model: "store",
        onList: {
          kind: "query",
          path: "/form-command-owner/list",
          schema: "fixture",
          commands: [],
        },
        preserve: true,
        rootPrefix: "ant",
        triggers: { events: ["change"] },
        values: {},
        variant: "",
      };
      const make = (id, tag = "template", marker) => {
        const root = document.createElement(tag);
        root.id = id;
        root.dataset.antgoComponent = "form";
        root.dataset.antgoProps = JSON.stringify(config);
        if (marker) root.setAttribute(marker, "owner");
        return root;
      };
      const plan = (target, type, data) =>
        events.operations(
          [{ type, target: target?.id ?? "missing", data }],
          models.preview([]),
          () => target,
        );
      return { make, plan, events };
    };
  });
  assert.equal(page.url(), "about:blank");
  assert.equal(await page.title(), "Form command owner contracts");
});
after(async () => {
  await browser?.close();
  assert.deepEqual(errors, []);
});

const markers = [
  "data-antgo-form-provider",
  "data-antgo-form-items",
  "data-antgo-item-content",
  "data-antgo-form-watch",
];

test("submit and List commands reject actual Form metadata markers instead of silently dispatching", async () => {
  const result = await page.evaluate((markers) => {
    const fixture = window.formCommandFixture(),
      results = [];
    for (const [index, marker] of markers.entries()) {
      const root = fixture.make(`marker-${index}`, "template", marker);
      document.body.append(root);
      for (const [type, data] of [
        ["form.submit", null],
        ["form.list", { kind: "refresh", indexes: [], name: [], value: null }],
      ]) {
        let error;
        try {
          fixture.plan(root, type, data).commit();
        } catch (failure) {
          error = failure.message;
        }
        results.push({ marker, type, error });
      }
    }
    return results;
  }, markers);
  for (const actual of result)
    assert.match(actual.error ?? "", /invalid .*target/, `${actual.marker}: ${actual.type}`);
});

test("all controller command gates reject metadata markers and absent targets before planning effects", async () => {
  const result = await page.evaluate((markers) => {
    const fixture = window.formCommandFixture(),
      results = [];
    for (const [index, marker] of [...markers, undefined].entries()) {
      const root = marker ? fixture.make(`other-${index}`, "template", marker) : null,
        id = root?.id ?? "missing",
        read = {
          form: id,
          model: "store",
          query: { kind: "values", all: false, allTouched: false },
          result: { kind: "value" },
        };
      if (root) document.body.append(root);
      for (const [type, data] of [
        ["form.variant", { variant: "filled" }],
        ["form.sync", null],
        ["form.change", []],
        ["form.reset", null],
        ["form.reset-state", { paths: [] }],
        ["form.fields", { fields: [] }],
        ["form.focus", ["name"]],
        [
          "form.scroll",
          {
            name: ["name"],
            options: {
              behavior: "auto",
              block: "nearest",
              inline: "nearest",
              boundary: "",
              focus: false,
              scrollMode: "always",
              skipOverflowHiddenElements: false,
            },
          },
        ],
        ["form.read", { destination: "store", read }],
        ["form.validate", { read, dirty: false, recursive: false, validateOnly: false }],
      ]) {
        let error;
        try {
          fixture.plan(root, type, data);
        } catch (failure) {
          error = failure.message;
        }
        results.push({ marker: marker ?? "missing", type, error });
      }
    }
    return results;
  }, markers);
  for (const actual of result)
    assert.match(actual.error ?? "", /invalid .*target/, `${actual.marker}: ${actual.type}`);
});

test("ordinary and transparent roots remain valid while detached command projection has no mounted FormActions", async () => {
  const result = await page.evaluate(() => {
    const fixture = window.formCommandFixture(),
      results = [];
    for (const tag of ["form", "section", "template"]) {
      const root = fixture.make(`real-${tag}`, tag),
        parent = document.createElement("div"),
        notices = [];
      parent.append(root);
      if (tag === "template") {
        root.dataset.antgoFormTransparent = "true";
        const end = document.createElement("template");
        end.dataset.antgoFormEnd = root.id;
        parent.append(end);
      }
      root.addEventListener("antgo:form-submit", (event) =>
        notices.push({ type: event.type, target: event.target.id, bubbles: event.bubbles }),
      );
      root.addEventListener("antgo:form-list", (event) =>
        notices.push({ type: event.type, target: event.target.id, bubbles: event.bubbles }),
      );
      for (const [type, data] of [
        ["form.variant", { variant: "filled" }],
        ["form.submit", null],
        ["form.list", { kind: "refresh", indexes: [], name: [], value: null }],
        ["form.sync", null],
      ])
        fixture.plan(root, type, data).commit();
      results.push({
        tag,
        connected: root.isConnected,
        registered: fixture.events.mountedForms().length,
        variant: JSON.parse(root.dataset.antgoProps).variant,
        notices,
      });
    }
    return results;
  });
  for (const actual of result)
    assert.deepEqual(actual, {
      tag: actual.tag,
      connected: false,
      registered: 0,
      variant: "filled",
      notices: [
        { type: "antgo:form-submit", target: `real-${actual.tag}`, bubbles: false },
        { type: "antgo:form-list", target: `real-${actual.tag}`, bubbles: false },
      ],
    });
});
