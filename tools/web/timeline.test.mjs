import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { before, test } from "node:test";

const require = createRequire(import.meta.url);
const React = require("react");
const { renderToStaticMarkup } = require("react-dom/server");
const Timeline = require("antd/lib/timeline").default;
const ConfigProvider = require("antd/lib/config-provider").default;
const useItems = require("antd/lib/timeline/useItems").default;
const h = React.createElement;

before(() => {
  for (const [name, version] of [
    ["antd", "6.6.7"],
    ["@rc-component/steps", "1.2.3"],
    ["react", "19.2.5"],
    ["react-dom", "19.2.5"],
  ])
    assert.equal(require(`${name}/package.json`).version, version);
});

function Probe({ items, mode, pending, pendingDot, children, capture }) {
  capture(useItems("ant", "ant-timeline", mode, items, children, pending, pendingDot));
  return null;
}
function nativeItems(items, mode = "start", pending, pendingDot, children) {
  let value;
  renderToStaticMarkup(
    h(Probe, {
      items,
      mode,
      pending,
      pendingDot,
      children,
      capture: (result) => {
        value = result;
      },
    }),
  );
  return value;
}
function render(props) {
  let resolved;
  const html = renderToStaticMarkup(
    h(
      ConfigProvider,
      {
        theme: { hashed: false, cssVar: { key: "timeline-audit", prefix: "ant" } },
      },
      h(Timeline, {
        ...props,
        classNames: ({ props: value }) => {
          resolved = value;
          return {};
        },
      }),
    ),
  );
  return { html, props: resolved };
}

test("Timeline aliases use nullish precedence while loading uses icon truthiness", () => {
  const rows = nativeItems([
    { title: 0, label: "old", content: false, children: "old", icon: 0, dot: "old", loading: true },
    { title: "", label: "old", content: "", children: "old", icon: false, dot: "old" },
    { title: null, label: "label", content: null, children: "children", icon: null, dot: "dot" },
  ]);
  assert.equal(rows[0].title, 0);
  assert.equal(rows[0].content, false);
  assert.equal(React.isValidElement(rows[0].icon), true);
  assert.equal(rows[0].status, "process");
  assert.equal(rows[1].title, "");
  assert.equal(rows[1].content, "");
  assert.equal(rows[1].icon, false);
  assert.equal(rows[1].status, "finish");
  assert.equal(rows[2].title, "label");
  assert.equal(rows[2].content, "children");
  assert.equal(rows[2].icon, "dot");
  for (const row of rows)
    for (const key of ["label", "children", "dot", "loading"])
      assert.equal(Object.hasOwn(row, key), false);
});

test("Timeline placements are assigned before reverse and custom color keeps caller style precedence", () => {
  const rows = nativeItems(
    [
      { key: 0, color: "blue", className: "caller" },
      { key: "", color: "#722ed1", style: { "--ant-cmp-steps-item-icon-dot-color": "orange" } },
      { placement: "end", position: "start", color: "gray" },
      { position: "right" },
    ],
    "alternate",
  );
  assert.equal(rows[0].key, 0);
  assert.equal(rows[1].key, "");
  assert.equal(
    rows[0].className,
    "caller ant-timeline-item-color-blue ant-timeline-item-placement-start",
  );
  assert.equal(rows[1].className, "ant-timeline-item-placement-end");
  assert.deepEqual(rows[1].style, { "--ant-cmp-steps-item-icon-dot-color": "orange" });
  assert.equal(rows[2].className, "ant-timeline-item-color-gray ant-timeline-item-placement-end");
  assert.equal(rows[3].className, "ant-timeline-item-placement-right");
  const result = render({
    mode: "alternate",
    reverse: true,
    items: [{ title: "A", color: "blue" }, { title: "B", loading: true }, { title: "C" }],
  });
  assert.deepEqual(
    result.props.items.map((row) => [row.title, row.className, row.status]),
    [
      ["C", "ant-timeline-item-placement-start", "finish"],
      ["B", "ant-timeline-item-placement-end", "process"],
      ["A", "ant-timeline-item-color-blue ant-timeline-item-placement-start", "finish"],
    ],
  );
});

test("Timeline pending is appended only for truthy content and remains first after reverse", () => {
  for (const pending of [undefined, null, false, 0, ""])
    assert.equal(nativeItems([{ content: "A" }], "start", pending).length, 1);
  const rows = nativeItems([{ content: "A" }], "start", "Pending", 0);
  assert.equal(rows.length, 2);
  assert.deepEqual(rows[1], { icon: 0, content: "Pending", status: "process" });
  const result = render({
    pending: "Pending",
    pendingDot: 0,
    reverse: true,
    items: [{ content: "A" }],
  });
  assert.equal(result.props.items[0].content, "Pending");
  assert.equal(result.props.items[0].icon, 0);
  assert.equal(result.props.items[0].status, "process");
  assert.equal(result.props.items[0].className, undefined);
});

test("Timeline SSR uses ol/li, empty screens, title truthiness and exact titleSpan source", () => {
  const plain = render({ items: [{ title: 0, content: "A" }, { content: "B" }] });
  assert.equal(plain.props.mode, "start");
  assert.equal(plain.props.variant, "outlined");
  assert.equal(plain.props.orientation, "vertical");
  assert.match(plain.html, /^<ol /);
  assert.equal((plain.html.match(/<li /g) ?? []).length, 2);
  assert.doesNotMatch(plain.html, /ant-timeline-layout-alternate/);
  const titled = render({ titleSpan: 0, items: [{ title: "Title", content: "A" }] });
  assert.match(titled.html, /ant-timeline-layout-alternate/);
  assert.match(titled.html, /--ant-timeline-head-span:0/);
  const horizontal = render({
    orientation: "horizontal",
    titleSpan: "30%",
    items: [{ title: "Title" }],
  });
  assert.match(horizontal.html, /ant-steps-horizontal/);
  assert.match(horizontal.html, /--ant-timeline-head-span-ptg:30%/);
  assert.doesNotMatch(horizontal.html, /ant-timeline-layout-alternate/);
  assert.doesNotMatch(
    render({ mode: "alternate", titleSpan: "30%", items: [] }).html,
    /--ant-timeline-head-span-ptg/,
  );
  assert.equal(render({ mode: "left", items: [] }).props.mode, "start");
  assert.equal(render({ mode: "right", items: [] }).props.mode, "end");
  assert.deepEqual(
    nativeItems(undefined, "start", undefined, undefined, [
      h(Timeline.Item, { key: "x", label: "Legacy", children: "Body" }),
    ]).map((row) => [row.title, row.content]),
    [["Legacy", "Body"]],
  );
  assert.deepEqual(
    nativeItems([], "start", undefined, undefined, h(Timeline.Item, { children: "ignored" })),
    [],
  );
});
