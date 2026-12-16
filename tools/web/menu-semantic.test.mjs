import assert from "node:assert/strict";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";

const output = await build({
  entryPoints: [
    fileURLToPath(new URL("../../internal/browser/shared/semantic-styles.ts", import.meta.url)),
  ],
  bundle: true,
  platform: "node",
  format: "esm",
  write: false,
});
const { semanticCSS } = await import(
  `data:text/javascript;base64,${Buffer.from(output.outputFiles[0].text).toString("base64")}`
);
const state = (styles) => [{ key: "expanded", classNames: {}, styles }];
const scope = (namespace, weight = 1, owner = "menu") =>
  `[data-antgo-${namespace}-owner="${owner}"]`.repeat(weight) +
  `[data-antgo-${namespace}-state="expanded"]`;

test("Menu ordinary root cannot match popup scopes; owned popup parts match self and descendants", () => {
  const root = scope("menu", 8);
  const popup = '[data-antgo-menu-part="item-2-popup"][data-antgo-menu-part-owner="menu"]';
  const title = '[data-antgo-menu-part="item-2-title"][data-antgo-menu-part-owner="menu"]';
  const actual = semanticCSS(
    "menu",
    state([
      { part: "root", properties: { color: "red" } },
      {
        part: "item-2-popup",
        properties: { "padding-inline": "8px", padding: "4px" },
        order: ["padding", "padding-inline"],
      },
      { part: "item-2-title", properties: { color: "blue" } },
    ]),
    ["root", "item-2-popup", "item-2-title"],
    { namespace: "menu", ownerWeight: 8 },
  );
  assert.equal(
    actual,
    `${root}[data-antgo-component="menu"]{color:red;}` +
      `${root}${popup},${root} ${popup}{padding:4px;padding-inline:8px;}` +
      `${root}${title},${root} ${title}{color:blue;}`,
  );
  assert.ok(!actual.includes(`${root}{`), "no bare scope root rule can leak into a popup");
});

test("Menu uses the existing literal and declaration safety rules", () => {
  const literal = '"data-antgo-menu-owner data-antgo-semantic-part"';
  const actual = semanticCSS(
    'menu"<\n',
    state([{ part: "item-0-icon", properties: { "--literal": literal, content: '"</style>"' } }]),
    ["item-0-icon"],
    { namespace: "menu" },
  );
  assert.ok(actual.includes('[data-antgo-menu-owner="menu\\"\\3c \\a "]'));
  assert.ok(actual.includes(`--literal:${literal};`));
  assert.ok(actual.includes('content:"\\3c /style>";'));
  assert.ok(!actual.includes("</style>"));
  for (const ownerWeight of [0, 17, 1.5])
    assert.throws(
      () => semanticCSS("menu", [], [], { namespace: "menu", ownerWeight }),
      /invalid owner weight/,
    );
  for (const properties of [{ "color;": "red" }, { color: "red;background:blue" }])
    assert.throws(() =>
      semanticCSS("menu", state([{ part: "root", properties }]), ["root"], {
        namespace: "menu",
      }),
    );
});

test("semantic, Search and Button selectors remain byte-for-byte unchanged", () => {
  const styles = state([
    { part: "root", properties: { color: "red" } },
    { part: "icon", properties: { color: "blue" } },
  ]);
  const normal = scope("semantic");
  assert.equal(
    semanticCSS("menu", styles, ["root", "icon"]),
    `${normal}{color:red;}${normal} [data-antgo-semantic-part="icon"]{color:blue;}`,
  );
  const search = scope("search", 3);
  assert.equal(
    semanticCSS("menu", state([styles[0].styles[0]]), ["root"], {
      namespace: "search",
      ownedParts: true,
      ownerWeight: 3,
    }),
    `${search}{color:red;}`,
  );
  const button = scope("button", 6);
  assert.equal(
    semanticCSS("menu", styles, ["root", "icon"], {
      namespace: "button",
      ownedParts: true,
      ownerWeight: 6,
    }),
    `${button}{color:red;}${button} [data-antgo-button-part="icon"][data-antgo-button-part-owner="menu"]{color:blue;}`,
  );
});

test("Semantic selectors preserve escaped owners and reject unknown empty parts", () => {
  const style = { part: "item", properties: { color: "blue" } };
  const options = { ownerWeight: 2, ownedParts: true };
  for (const [owner, quoted] of [
    ["date-picker_1:popup.a", "date-picker_1:popup.a"],
    ['标"题\\<\n\0', '标\\"题\\\\\\3c \\a \\fffd '],
  ]) {
    assert.equal(
      semanticCSS(owner, state([style]), ["item"], options),
      `${scope("semantic", 2, quoted)} [data-antgo-semantic-part="item"][data-antgo-semantic-part-owner="${quoted}"]{color:blue;}`,
    );
  }
  const empty = { part: "unknown", properties: {} };
  assert.throws(() => semanticCSS("menu", state([empty]), ["item"]), /invalid style part/);
  assert.equal(semanticCSS("menu", state([empty]), ["unknown"]), "");
});
