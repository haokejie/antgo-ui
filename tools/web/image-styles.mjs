// Pinned Image public rendering; no portal, motion or React state substitutes.
import assert from "node:assert/strict";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(process.env.ANTGO_WEB_PACKAGE ?? import.meta.url);
assert.equal(require("antd/package.json").version, "6.7.4");
assert.equal(require("@rc-component/image/package.json").version, "1.10.1");
const React = require("react"),
  { renderToString } = require("react-dom/server"),
  { createCache, extractStyle, StyleProvider } = require("@ant-design/cssinjs"),
  { Image, ConfigProvider } = require("antd");
const escapeRegExp = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"),
  frameNames = [
    "antImageInkFlow1",
    "antImageInkFlow2",
    "antImageInkFlow3",
    "antImageProgressActive",
  ];
function extract(prefix, rootPrefix, iconPrefix, varPrefix, direction, hashed) {
  const cache = createCache(),
    key = "antgo-image-source",
    html = renderToString(
      React.createElement(
        StyleProvider,
        { cache },
        React.createElement(
          ConfigProvider,
          {
            prefixCls: rootPrefix,
            iconPrefixCls: iconPrefix,
            direction,
            image: {
              className: "provider-image",
              style: { color: "red" },
              classNames: {
                root: "semantic-root",
                image: "semantic-image",
                cover: "semantic-cover",
                placeholder: {
                  progress: {
                    root: "progress-root",
                    content: "progress-content",
                    rail: "progress-rail",
                    indicator: "progress-indicator",
                  },
                },
                popup: {
                  root: "popup-root",
                  mask: "popup-mask",
                  body: "popup-body",
                  footer: "popup-footer",
                  actions: "popup-actions",
                  close: "popup-close",
                },
              },
            },
            theme: { hashed, cssVar: { key, prefix: varPrefix } },
          },
          React.createElement(
            React.Fragment,
            null,
            React.createElement(Image, {
              prefixCls: prefix,
              src: "source.svg",
              alt: "Source",
              width: 160,
              height: 100,
              preview: { open: true, mask: { blur: true } },
            }),
            React.createElement(Image, {
              prefixCls: prefix,
              width: 180,
              height: 120,
              placeholder: { progress: { percent: 46.6 } },
            }),
            React.createElement(Image.PreviewGroup, {
              previewPrefixCls: prefix,
              items: ["first.svg", "second.svg"],
              preview: { open: true },
            }),
          ),
        ),
      ),
    );
  const blocks = [...extractStyle(cache).matchAll(/<style([^>]*)>([\s\S]*?)<\/style>/g)],
    structure = blocks.filter(
      ([, attrs, css]) => !attrs.includes("data-token-hash") && css.includes(`.${prefix}{`),
    );
  assert.equal(structure.length, 1, "one full Image structural stylesheet");
  const css = structure[0][2],
    hash = /:where\(\.(css-dev-only-do-not-override-[\w-]+)\)/.exec(css)?.[1] ?? "";
  assert.equal(Boolean(hash), hashed);
  const roots = [...html.matchAll(/<div\b([^>]*)>/g)].filter(([, attrs]) =>
    (/class="([^"]*)"/.exec(attrs)?.[1] ?? "").split(/\s+/).includes(prefix),
  );
  assert.equal(roots.length, 2, "actual image wrapper and dedicated progress root");
  for (const [, attrs] of roots) {
    const classes = /class="([^"]*)"/.exec(attrs)[1].split(/\s+/);
    for (const name of [prefix, key, `${prefix}-css-var`, ...(hash ? [hash] : [])])
      assert.ok(classes.includes(name), name);
  }
  const [normal, progress] = roots.map(([, attrs]) => attrs);
  assert.ok(
    normal.includes("semantic-root") && !normal.includes("provider-image"),
    "ordinary Provider class belongs to img",
  );
  assert.ok(
    progress.includes("provider-image") &&
      !progress.includes("progress-root") &&
      !progress.includes("semantic-root"),
    "public Image drops nested progress ClassNames through its fixed merge schema",
  );
  assert.ok(
    html.includes(`class="${prefix}-img `) &&
      html.includes("semantic-image") &&
      html.includes("semantic-cover"),
  );
  for (const name of ["progress-content", "progress-rail", "progress-indicator"])
    assert.ok(html.includes(`${prefix}-${name}`), name);
  assert.ok(progress.includes('role="progressbar"') && progress.includes('aria-valuenow="47"'));
  assert.ok(
    html.includes("--progress-percent:47%"),
    "the dedicated Image rail preserves its private percentage variable",
  );
  assert.ok(!html.includes('role="dialog"'), "real initial SSR has no preview, even open=true");
  assert.ok(
    !html.includes(`${rootPrefix}-progress `),
    "Image placeholder never becomes public Progress",
  );
  assert.ok(!normal.includes(`${prefix}-rtl`), "native Image does not invent a wrapper RTL class");
  const vars = blocks.filter(
    ([, attrs, text]) =>
      attrs.includes("data-token-hash") &&
      text.includes(`--${varPrefix}-image-preview-operation-size:`),
  );
  assert.equal(vars.length, 1);
  assert.ok(vars[0][2].startsWith(`.${key}.${prefix}-css-var{`));
  assert.ok(
    blocks.some(
      ([, attrs, text]) => !attrs.includes("data-token-hash") && text.includes("a:focus"),
    ),
    "native global Shared link reset is also registered",
  );
  const frames = frameNames.map((name) => {
    const matches = blocks.filter(([, , text]) =>
      text.startsWith(`@keyframes ${hash ? `${hash}-` : ""}${name}{`),
    );
    assert.equal(matches.length, 1, name);
    return matches[0][2];
  });
  let component = css + frames.join("");
  if (hash)
    component = component
      .replaceAll(`${hash}-`, "__KEYFRAME_PREFIX__")
      .replaceAll(`:where(.${hash})`, "__HASH__");
  component = component
    .replaceAll(`--${varPrefix}-`, "--ant-")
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
    );
  for (const part of [
    "css-var",
    "img",
    "img-placeholder",
    "placeholder",
    "cover",
    "cover-top",
    "cover-bottom",
    "progress-wrapper",
    "progress-ink-1",
    "progress-ink-2",
    "progress-content",
    "progress-rail",
    "progress-indicator",
    "preview",
    "preview-mask",
    "preview-mask-blur",
    "preview-mask-hidden",
    "preview-body",
    "preview-img",
    "preview-close",
    "preview-switch",
    "preview-switch-disabled",
    "preview-switch-prev",
    "preview-switch-next",
    "preview-footer",
    "preview-actions",
    "preview-actions-action",
    "preview-actions-action-disabled",
    "preview-fade-appear",
    "preview-fade-enter",
    "preview-fade-leave",
  ])
    assert.ok(component.includes(`__PREFIX__-${part}`), part);
  assert.ok(component.includes("width:var(--progress-percent, 0%)"));
  assert.ok(
    component.includes("backdrop-filter:blur(8px)") && component.includes("filter:blur(45px)"),
  );
  assert.ok(component.includes("transform:scale(0)") && component.includes("max-height:70%"));
  assert.ok(
    component.includes(":focus-visible") &&
      component.includes("::before") &&
      component.includes("::after"),
  );
  assert.equal((component.match(/@keyframes /g) ?? []).length, 4);
  assert.ok(
    !component.includes("antFade") &&
      !component.includes("antZoom") &&
      !component.includes("loadingCircle"),
  );
  assert.ok(!component.includes("@media"), "Image owns no dynamic media token rules");
  return component;
}
const component = extract("ant-image", "ant", "anticon", "ant", "ltr", true);
assert.equal(
  extract("sample-image", "sample-root", "sample-icon", "sample-vars", "rtl", true),
  component,
  "independent namespaces, RTL, preview group and progress preserve all native CSS",
);
assert.equal(
  extract("ant-image", "ant", "anticon", "ant", "ltr", false),
  component.replaceAll("__HASH__", "").replaceAll("__KEYFRAME_PREFIX__", ""),
  "unhashed CSS keeps all four native progress keyframes",
);
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../.."),
  target = path.join(root, "internal/schema/imagestyles/rules.json"),
  data = `${JSON.stringify({ source: "antd@6.7.4 f7d669e065e0d1a4cc0f36c9afbb37a98a699812 components/image/style/{index,progressAnimation}.ts (full Image/common reset/preview/progress/four keyframes)", component }, null, 2)}\n`;
if (process.argv.includes("--write")) {
  await mkdir(path.dirname(target), { recursive: true });
  await writeFile(target, data);
} else if (!process.argv.includes("--source-only"))
  assert.equal(await readFile(target, "utf8"), data, "Image structural source drift");
console.log(
  `Image structural CSS: ${Buffer.byteLength(component)} bytes; three real SSR vectors, dedicated progress and four native keyframes verified; live portal carrier remains a browser check`,
);
