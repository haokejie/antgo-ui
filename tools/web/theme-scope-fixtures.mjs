// Read-only upstream oracle by default; expectations require an explicit --update.
import assert from "node:assert/strict";
import { readFile, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import vm from "node:vm";
import ts from "typescript-ast";
import { resolve } from "../../internal/browser/generated/theme.mjs";

const require = createRequire(import.meta.url);
const React = require("react");
const { renderToString } = require("react-dom/server");
const { ConfigProvider, theme } = require("antd");
const useToken = require("antd/lib/theme/useToken").default;
const getDefault = require("@ant-design/cssinjs-utils/lib/util/getDefaultComponentToken").default;
const getComponent = require("@ant-design/cssinjs-utils/lib/util/getComponentToken").default;
assert.equal(require("antd/package.json").version, "6.6.7");
async function nativePreparer(component) {
  const sourcePath = require.resolve(`antd/lib/${component}/style/index`);
  const tree = ts.createSourceFile(
    sourcePath,
    await readFile(sourcePath, "utf8"),
    ts.ScriptTarget.Latest,
    true,
    ts.ScriptKind.JS,
  );
  let source;
  const visit = (node) => {
    if (ts.isVariableDeclaration(node) && node.name.text === "prepareComponentToken")
      source = node.initializer.getText(tree);
    ts.forEachChild(node, visit);
  };
  visit(tree);
  assert.ok(source, `${component} must retain its pinned native preparer`);
  return vm.runInNewContext(`(${source})`, { _hooks: require("antd/lib/_util/hooks/useZIndex") });
}
const message = await nativePreparer("message");
const notification = await nativePreparer("notification");
const legacyDefaults = {
  Button: require("antd/lib/button/style/token").prepareComponentToken,
  Input: require("antd/lib/input/style/token").initComponentToken,
  Checkbox: () => ({}),
  Message: message,
  Form: require("antd/lib/form/style").prepareComponentToken,
  Switch: require("antd/lib/switch/style").prepareComponentToken,
};
// Compare every implemented theme domain against its independent pinned native
// preparer. The historical six-domain fixture remains byte-for-byte authoritative.
const defaults = {
  App: require("antd/lib/app/style").prepareComponentToken,
  Upload: require("antd/lib/upload/style").prepareComponentToken,
  Cascader: require("antd/lib/cascader/style").prepareComponentToken,
  TreeSelect: require("antd/lib/tree-select/style").prepareComponentToken,
  Listy: require("antd/lib/listy/style").prepareComponentToken,
  ColorPicker: () => ({}),
  Table: require("antd/lib/table/style").prepareComponentToken,
  Calendar: require("antd/lib/calendar/style").prepareComponentToken,
  DatePicker: require("antd/lib/date-picker/style/token").prepareComponentToken,
  Mentions: require("antd/lib/mentions/style").prepareComponentToken,
  Carousel: require("antd/lib/carousel/style").prepareComponentToken,
  Tour: require("antd/lib/tour/style").prepareComponentToken,
  Transfer: require("antd/lib/transfer/style").prepareComponentToken,
  Notification: notification,
  Image: require("antd/lib/image/style").prepareComponentToken,
  Slider: require("antd/lib/slider/style").prepareComponentToken,
  Tree: require("antd/lib/tree/style").prepareComponentToken,
  Typography: () => ({ titleMarginTop: "1.2em", titleMarginBottom: "0.5em" }),
  Masonry: () => ({}),
  List: require("antd/lib/list/style").prepareComponentToken,
  Select: require("antd/lib/select/style/token").prepareComponentToken,
  Affix: require("antd/lib/affix/style").prepareComponentToken,
  ...legacyDefaults,
  InputNumber: require("antd/lib/input-number/style/token").prepareComponentToken,
  Divider: require("antd/lib/divider/style").prepareComponentToken,
  Flex: require("antd/lib/flex/style").prepareComponentToken,
  Empty: () => ({}),
  Space: require("antd/lib/space/style").prepareComponentToken,
  Addon: () => ({}),
  Skeleton: require("antd/lib/skeleton/style").prepareComponentToken,
  Grid: require("antd/lib/grid/style").prepareRowComponentToken,
  Layout: require("antd/lib/layout/style").prepareComponentToken,
  Tag: require("antd/lib/tag/style").prepareComponentToken,
  Alert: require("antd/lib/alert/style").prepareComponentToken,
  Result: require("antd/lib/result/style").prepareComponentToken,
  Segmented: require("antd/lib/segmented/style").prepareComponentToken,
  Pagination: require("antd/lib/pagination/style").prepareComponentToken,
  Modal: require("antd/lib/modal/style").prepareComponentToken,
  Drawer: require("antd/lib/drawer/style").prepareComponentToken,
  Splitter: require("antd/lib/splitter/style").prepareComponentToken,
  Steps: require("antd/lib/steps/style").prepareComponentToken,
  Timeline: require("antd/lib/timeline/style").prepareComponentToken,
  Statistic: require("antd/lib/statistic/style").prepareComponentToken,
  QRCode: require("antd/lib/qr-code/style").prepareComponentToken,
  Rate: require("antd/lib/rate/style").prepareComponentToken,
  Popconfirm: require("antd/lib/popconfirm/style").prepareComponentToken,
  Breadcrumb: require("antd/lib/breadcrumb/style").prepareComponentToken,
  Dropdown: require("antd/lib/dropdown/style").prepareComponentToken,
  BackTop: require("antd/lib/back-top/style").prepareComponentToken,
  Menu: require("antd/lib/menu/style").prepareComponentToken,
  Anchor: require("antd/lib/anchor/style").prepareComponentToken,
  Collapse: require("antd/lib/collapse/style").prepareComponentToken,
  BorderBeam: require("antd/lib/border-beam/style").prepareComponentToken,
  FloatButton: require("antd/lib/float-button/style").prepareComponentToken,
  Descriptions: require("antd/lib/descriptions/style").prepareComponentToken,
  Radio: require("antd/lib/radio/style").prepareComponentToken,
  Spin: require("antd/lib/spin/style").prepareComponentToken,
  Badge: require("antd/lib/badge/style").prepareComponentToken,
  Tooltip: require("antd/lib/tooltip/style").prepareComponentToken,
  Progress: require("antd/lib/progress/style").prepareComponentToken,
  Popover: require("antd/lib/popover/style").prepareComponentToken,
  Avatar: require("antd/lib/avatar/style").prepareComponentToken,
  Card: require("antd/lib/card/style").prepareComponentToken,
  Tabs: require("antd/lib/tabs/style").prepareComponentToken,
};
const metadata = JSON.parse(
  await readFile(new URL("../../internal/schema/theme/components.json", import.meta.url), "utf8"),
);
assert.deepEqual(
  Object.keys(defaults).sort(),
  Object.keys(metadata).sort(),
  "Every implemented component needs an independent native token authority",
);
const implementations = {
  default: theme.defaultAlgorithm,
  dark: theme.darkAlgorithm,
  compact: theme.compactAlgorithm,
};
const toReact = (spec) => {
  const result = { ...spec };
  if (spec.algorithm) result.algorithm = spec.algorithm.map((name) => implementations[name]);
  result.components = Object.fromEntries(
    Object.entries(spec.components ?? {}).map(([name, value]) => {
      const token = { ...value.token };
      if (value.algorithm) {
        const algorithm = value.algorithm;
        token.algorithm =
          algorithm.mode === "custom"
            ? algorithm.names.map((name) => implementations[name])
            : algorithm.mode === "inherit";
      }
      return [name, token];
    }),
  );
  return result;
};
const cases = [];
const orders = [
  ["default"],
  ["dark"],
  ["compact"],
  ["dark", "compact"],
  ["compact", "dark"],
  ["dark", "default"],
];
for (const [index, algorithm] of orders.entries())
  for (const inherit of [true, false])
    for (const mode of ["off", "inherit", "custom"]) {
      cases.push({
        name: `${algorithm.join("+")}-${inherit}-${mode}`,
        parent: {
          algorithm,
          token: { colorPrimary: "#7b2cbf", fontSize: 17, controlHeight: 38 },
          components: { Button: { token: { iconGap: 11, paddingInline: 19 } } },
        },
        local: {
          inherit,
          token: { borderRadius: 0, focusOutline: index % 2 === 0 },
          components: {
            Button: {
              token: { colorPrimary: "#138752", paddingInline: 0, fontWeight: "bold" },
              algorithm: { mode, names: mode === "custom" ? ["dark", "compact"] : [] },
            },
            Input: {
              token: { controlHeight: 42, inputFontSize: 16 },
              algorithm: { mode, names: mode === "custom" ? ["compact"] : [] },
            },
            Form: {
              token: {
                itemMarginBottom: index * 2,
                labelHeight: index % 2 ? "auto" : 40,
                verticalLabelPadding: "2px 4px",
                labelFontSize: 18,
              },
              algorithm: { mode, names: mode === "custom" ? ["compact"] : [] },
            },
            Message: { token: { contentBg: "#102030", contentPadding: 0 } },
          },
        },
      });
    }
for (const colorBgSolid of [
  "#fff",
  "#000",
  "rgba(12,99,11,0.25)",
  "rgba(250,19,81,0.5)",
  "rgba(250,19,81,0.51)",
  "#12345680",
]) {
  cases.push({
    name: `brightness-${colorBgSolid}`,
    local: {
      token: { colorBgSolid },
      components: {
        Button: { token: { contentFontSize: 19, contentLineHeight: 1.7 } },
        Checkbox: { token: { controlInteractiveSize: 24, colorPrimary: "#ba1200" } },
      },
    },
  });
}
const nativeCases = [];
const globalKeys = Object.keys(theme.getDesignToken());
for (const test of cases) {
  let captured;
  function Probe() {
    captured = useToken()[1];
    return null;
  }
  let element = React.createElement(
    ConfigProvider,
    { theme: toReact(test.local) },
    React.createElement(Probe),
  );
  if (test.parent)
    element = React.createElement(ConfigProvider, { theme: toReact(test.parent) }, element);
  renderToString(element);
  assert.ok(captured);
  const token = Object.fromEntries(globalKeys.map((name) => [name, captured[name]]));
  const components = Object.fromEntries(
    Object.entries(defaults).map(([name, prepare]) => {
      const base = getDefault(name, captured, prepare);
      return [name, { ...base, ...getComponent(name, captured, base, {}) }];
    }),
  );
  nativeCases.push({ name: test.name, components });
  const parent = test.parent ? resolve(undefined, test.parent) : undefined;
  const actual = resolve(parent?.effective, test.local);
  assert.deepEqual(JSON.parse(JSON.stringify(actual.token)), token, test.name);
  assert.deepEqual(
    JSON.parse(JSON.stringify(actual.components)),
    JSON.parse(JSON.stringify(components)),
    test.name,
  );
  test.expected = {
    token,
    components: Object.fromEntries(
      Object.keys(legacyDefaults).map((name) => [name, components[name]]),
    ),
  };
}
const target = new URL("../../internal/themeengine/testdata/scopes.json", import.meta.url);
const fixture = { upstream: "antd@6.6.7", cases };
if (process.argv.includes("--update"))
  await writeFile(target, `${JSON.stringify(fixture, null, 2)}\n`);
else assert.deepEqual(JSON.parse(await readFile(target, "utf8")), fixture);
if (process.argv.includes("--print-native")) process.stdout.write(JSON.stringify(nativeCases));
else
  console.log(
    `Upstream ConfigProvider parity: ${cases.length} full-token scopes across ${Object.keys(defaults).length} component domains; historical six-domain fixture unchanged`,
  );
