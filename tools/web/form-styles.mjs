// 固定 Form/Item 样式；主体先于 Grid，fallback 子块后于 Grid 注册。
import assert from "node:assert/strict";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(process.env.ANTGO_WEB_PACKAGE ?? import.meta.url);
assert.equal(require("antd/package.json").version, "6.6.7");
const formPackage = JSON.parse(
  await readFile(
    path.resolve(path.dirname(require.resolve("@rc-component/form")), "../package.json"),
    "utf8",
  ),
);
assert.equal(formPackage.version, "1.8.6");
const React = require("react"),
  { renderToString } = require("react-dom/server"),
  { createCache, extractStyle, StyleProvider } = require("@ant-design/cssinjs"),
  { Form, ConfigProvider } = require("antd");
const escapeRegExp = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

function extract(prefix, rootPrefix, iconPrefix, variablePrefix, hashed, state = {}) {
  const cache = createCache(),
    key = "antgo-form-source",
    {
      component = "form",
      layout = "horizontal",
      size,
      direction = "ltr",
      noStyleHidden = false,
      ...formProps
    } = state;
  const html = renderToString(
    React.createElement(
      StyleProvider,
      { cache },
      React.createElement(
        ConfigProvider,
        {
          prefixCls: rootPrefix,
          iconPrefixCls: iconPrefix,
          direction,
          theme: { hashed, cssVar: { key, prefix: variablePrefix } },
        },
        React.createElement(
          Form,
          {
            prefixCls: prefix,
            component,
            layout,
            size,
            className: "caller-form",
            ...formProps,
          },
          React.createElement(
            Form.Item,
            {
              prefixCls: prefix,
              label: "名称",
              name: "name",
              required: true,
              help: "字段说明",
              validateStatus: "warning",
              hasFeedback: true,
            },
            React.createElement("input"),
          ),
          React.createElement(
            Form.Item,
            {
              prefixCls: prefix,
              label: "备注",
              name: "note",
              layout: "vertical",
              labelCol: { xs: 24, sm: 8 },
              wrapperCol: { xs: 24, sm: 16 },
            },
            React.createElement("input"),
          ),
          React.createElement(
            Form.Item,
            { prefixCls: prefix, name: "hidden", noStyle: true, hidden: noStyleHidden },
            React.createElement("input"),
          ),
        ),
      ),
    ),
  );
  const blocks = [...extractStyle(cache).matchAll(/<style([^>]*)>([\s\S]*?)<\/style>/g)],
    main = blocks.filter(
      ([, attrs, css]) =>
        !attrs.includes("data-token-hash") &&
        css.includes(`.${prefix}-item{`) &&
        css.includes(`.${prefix}-item-explain`),
    );
  assert.equal(main.length, 1, "完整 Form 主块唯一");
  assert.ok(main[0][1].includes('data-rc-priority="-1000"'));
  const css = main[0][2],
    hash = /:where\(\.(css-dev-only-do-not-override-[\w-]+)\)/.exec(css)?.[1] ?? "";
  assert.equal(Boolean(hash), hashed);
  const frames = blocks.filter(([, , text]) =>
    text.startsWith(`@keyframes ${hash ? `${hash}-` : ""}antZoomIn{`),
  );
  assert.equal(frames.length, 1, "Form 自有 antZoomIn effect 唯一");
  assert.ok(frames[0][1].includes('data-rc-priority="-1000"'));
  const fallback = blocks.filter(
    ([, attrs, text]) =>
      attrs.includes('data-rc-priority="-998"') &&
      text.includes(`.${prefix}-item-control{`) &&
      text.startsWith("@media screen and (-ms-high-contrast:"),
  );
  assert.equal(fallback.length, 1, "Form.Item fallbackCmp 原子块唯一");
  const elements = [...html.matchAll(/<(form|section|div)\b([^>]*)>/g)].map(([, tag, attrs]) => ({
      tag,
      classes: (/class="([^"]*)"/.exec(attrs)?.[1] ?? "").split(/\s+/),
    })),
    roots = elements.filter((element) => element.classes.includes(prefix)),
    items = elements.filter((element) => element.classes.includes(`${prefix}-item`));
  assert.equal(roots.length, component === false ? 0 : 1);
  assert.equal(items.length, noStyleHidden ? 3 : 2, "NoStyle 仅在未 hidden 时省略 ItemHolder");
  if (noStyleHidden) assert.ok(items[2].classes.includes(`${prefix}-item-hidden`));
  for (const item of items)
    for (const name of [key, `${prefix}-css-var`, ...(hash ? [hash] : [])])
      assert.ok(item.classes.includes(name), `Item 独立承载 ${name}`);
  assert.ok(items[0].classes.includes(`${prefix}-item-${layout}`));
  assert.ok(items[1].classes.includes(`${prefix}-item-vertical`));
  for (const name of [
    `${prefix}-item-row`,
    `${prefix}-item-label`,
    `${prefix}-item-control`,
    `${prefix}-item-control-input`,
    `${prefix}-item-control-input-content`,
  ])
    assert.ok(
      elements.some((element) => element.classes.includes(name)),
      name,
    );
  assert.ok(
    elements.some(
      (element) =>
        element.classes.includes(`${rootPrefix}-row`) &&
        element.classes.includes(`${prefix}-item-row`),
    ),
    "真实 Grid Row",
  );
  assert.ok(
    elements.some(
      (element) =>
        element.classes.includes(`${rootPrefix}-col`) &&
        element.classes.includes(`${prefix}-item-label`),
    ),
    "真实 Grid Col",
  );
  if (component === false) {
    assert.equal(html.includes(`${prefix}-small`), false);
    assert.equal(html.includes(`${prefix}-large`), false);
    assert.equal(html.includes("caller-form"), false, "无 root 时 class 不会移到隐藏包装");
  } else {
    assert.equal(roots[0].tag, component);
    for (const name of [key, `${prefix}-css-var`, `${prefix}-${layout}`, ...(hash ? [hash] : [])])
      assert.ok(roots[0].classes.includes(name), name);
    if (size === "small" || size === "large")
      assert.ok(roots[0].classes.includes(`${prefix}-${size}`));
    assert.equal(roots[0].classes.includes(`${prefix}-rtl`), direction === "rtl");
  }
  const variables = blocks.filter(
    ([, attrs, text]) =>
      attrs.includes("data-token-hash") && text.includes(`--${variablePrefix}-form-label-height:`),
  );
  assert.equal(variables.length, 1);
  assert.ok(variables[0][2].startsWith(`.${key}.${prefix}-css-var{`));
  const variableRoot = rootPrefix.replaceAll(".", "");
  for (const name of ["grid-display", "form-item-label-margin"])
    assert.ok(css.includes(`--${variableRoot}-${name}`), `原 genCssVar: ${name}`);
  const normalize = (source) => {
    let result = hash
      ? source
          .replaceAll(`${hash}-`, "__KEYFRAME_PREFIX__")
          .replaceAll(`:where(.${hash})`, "__HASH__")
      : source;
    for (const name of ["grid-display", "form-item-label-margin"])
      result = result.replaceAll(`--${variableRoot}-${name}`, `--__ROOT_VARIABLE_PREFIX__-${name}`);
    return result
      .replaceAll(`--${variablePrefix}-`, "--ant-")
      .replace(
        new RegExp(`\\.${escapeRegExp(prefix)}([\\w-]*)`, "g"),
        (_, suffix) => `[class~="__PREFIX__${suffix}"]`,
      )
      .replace(new RegExp(`(\\[class[\\^*]=" ?)${escapeRegExp(prefix)}`, "g"), "$1__PREFIX__")
      .replace(
        new RegExp(`\\.${escapeRegExp(iconPrefix)}([\\w-]*)`, "g"),
        (_, suffix) => `[class~="__ICON_PREFIX__${suffix}"]`,
      )
      .replace(
        new RegExp(`\\.${escapeRegExp(rootPrefix)}-([\\w-]+)`, "g"),
        (_, suffix) => `[class~="__ROOT_PREFIX__-${suffix}"]`,
      )
      .replaceAll(`${rootPrefix}-col-`, "__ROOT_PREFIX__-col-");
  };
  const componentCSS = normalize(css + frames[0][2]),
    fallbackCSS = normalize(fallback[0][2]);
  for (const part of [
    "item",
    "item-row",
    "item-label",
    "item-control",
    "item-control-input",
    "item-control-input-content",
    "item-extra",
    "item-explain",
    "item-feedback-icon",
    "item-horizontal",
    "item-vertical",
    "inline",
    "small",
    "large",
  ])
    assert.ok(componentCSS.includes(`__PREFIX__-${part}`), part);
  assert.ok(componentCSS.includes("--__ROOT_VARIABLE_PREFIX__-grid-display:flex"));
  assert.ok(componentCSS.includes("--__ROOT_VARIABLE_PREFIX__-form-item-label-margin"));
  assert.ok(componentCSS.includes(`@keyframes ${hash ? "__KEYFRAME_PREFIX__" : ""}antZoomIn`));
  assert.equal(componentCSS.includes("loadingCircle"), false, "共享 icon motion 不复制进 Form");
  return { component: componentCSS, fallback: fallbackCSS };
}

const target = fileURLToPath(
    new URL("../../internal/schema/formstyles/rules.json", import.meta.url),
  ),
  dottedOnly = process.argv.includes("--dotted-root-only"),
  previous = dottedOnly ? JSON.parse(await readFile(target, "utf8")) : undefined,
  source = dottedOnly
    ? { component: previous.component, fallback: previous.fallback }
    : extract("ant-form", "ant", "anticon", "ant", true);
if (!dottedOnly) {
  for (const state of [
    { component: false, layout: "horizontal", size: "small" },
    { component: false, layout: "vertical", size: "large", direction: "rtl" },
    { component: false, layout: "inline" },
    { component: false, noStyleHidden: true },
    { component: "section", layout: "vertical", size: "small", direction: "rtl" },
    { component: "form", layout: "inline", size: "large" },
  ])
    assert.deepEqual(
      extract("sample-form", "sample-root", "sample-icon", "sample-vars", true, state),
      source,
      "prefix/layout/size/false/custom-tag 的原结构样式一致",
    );
  const unhashed = Object.fromEntries(
    Object.entries(source).map(([name, css]) => [
      name,
      css.replaceAll("__HASH__", "").replaceAll("__KEYFRAME_PREFIX__", ""),
    ]),
  );
  assert.deepEqual(
    extract("sample-form", "sample-root", "sample-icon", "sample-vars", false, {
      component: false,
      layout: "vertical",
    }),
    unhashed,
  );
}
assert.deepEqual(
  extract("local-form", "ac.me", "local-icon", "local-vars", true),
  source,
  "带点 rootPrefix 的私有变量去点，Grid selector 保留原前缀",
);
const data = `${JSON.stringify({ source: "antd@6.6.7 dc3a92dcf2fd4d707418c2288901ecc86f26f647 components/form/style/index.ts + explain.ts + fallbackCmp.ts + antZoomIn", ...source }, null, 2)}\n`;
if (process.argv.includes("--write")) {
  await mkdir(path.dirname(target), { recursive: true });
  await writeFile(target, data);
} else if (!process.argv.includes("--source-only"))
  assert.equal(await readFile(target, "utf8"), data, "Form 原结构样式漂移");
console.log(
  `Form CSS ${Buffer.byteLength(source.component)}B + fallback ${Buffer.byteLength(source.fallback)}B；${dottedOnly ? "1 个带点 rootPrefix" : "9 个实际 public"} SSR 向量通过`,
);
