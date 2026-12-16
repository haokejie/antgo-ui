// Pinned public Carousel structure plus its two actual dot keyframe effects.
import assert from "node:assert/strict";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(process.env.ANTGO_WEB_PACKAGE ?? import.meta.url);
assert.equal(require("antd/package.json").version, "6.6.7");
assert.equal(require("@ant-design/react-slick/package.json").version, "2.0.0");
const React = require("react"),
  { renderToString } = require("react-dom/server"),
  { createCache, extractStyle, StyleProvider } = require("@ant-design/cssinjs"),
  { Carousel, ConfigProvider } = require("antd");
const escapeRegExp = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

function extract(prefix, rootPrefix, iconPrefix, varPrefix, direction, hashed, state = {}) {
  const cache = createCache(),
    key = "antgo-carousel-source";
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
          carousel: { className: "provider-slider", style: { width: "320px", color: "red" } },
          theme: { hashed, cssVar: { key, prefix: varPrefix } },
        },
        React.createElement(
          Carousel,
          {
            prefixCls: prefix,
            id: "carousel-source",
            className: "local-slider",
            rootClassName: "caller-root",
            style: { width: "480px" },
            ...state,
          },
          [0, 1, 2].map((index) =>
            React.createElement(
              "div",
              { key: index },
              React.createElement("h3", null, `Slide ${index}`),
            ),
          ),
        ),
      ),
    ),
  );
  const blocks = [...extractStyle(cache).matchAll(/<style([^>]*)>([\s\S]*?)<\/style>/g)],
    structure = blocks.filter(
      ([, attrs, css]) => !attrs.includes("data-token-hash") && css.includes(`.${prefix}{`),
    );
  assert.equal(structure.length, 1, "one full Carousel structural sheet");
  assert.ok(structure[0][1].includes('data-rc-priority="-999"'));
  const css = structure[0][2],
    hash = /:where\(\.(css-dev-only-do-not-override-[\w-]+)\)/.exec(css)?.[1] ?? "";
  assert.equal(Boolean(hash), hashed);
  const root = /^<div\b([^>]*)>/.exec(html);
  assert.ok(root?.[1].includes('id="carousel-source"'));
  const classes = /class="([^"]*)"/.exec(root[1])[1].split(/\s+/);
  for (const name of [prefix, key, "caller-root", ...(hash ? [hash] : [])])
    assert.ok(classes.includes(name), name);
  assert.ok(!classes.includes(`${prefix}-css-var`), "Carousel has no separate CSS-var root class");
  assert.ok(!classes.includes("provider-slider") && !classes.includes("local-slider"));
  const slider = /<div\b([^>]*class="slick-slider[^>]*)>/.exec(html);
  assert.ok(
    slider?.[1].includes("local-slider provider-slider") &&
      slider[1].includes("width:480px") &&
      slider[1].includes("color:red"),
    "Class and Style merge on the inner slick-slider",
  );
  const vertical =
    state.vertical ?? (state.dotPlacement === "start" || state.dotPlacement === "end");
  assert.equal(classes.includes(`${prefix}-vertical`), vertical);
  assert.equal(classes.includes(`${prefix}-rtl`), (state.rtl ?? direction === "rtl") && !vertical);
  assert.equal(
    html.includes("--dot-duration:1250ms"),
    !!(state.autoplay && typeof state.autoplay === "object" && state.autoplay.dotDuration),
  );
  assert.ok(
    html.includes('class="slick-list"') &&
      html.includes('class="slick-track"') &&
      html.includes('data-index="0"'),
  );
  const vars = blocks.filter(
    ([, attrs, text]) =>
      attrs.includes("data-token-hash") &&
      text.includes(`--${varPrefix}-carousel-dot-active-width:`),
  );
  assert.equal(vars.length, 1);
  assert.ok(
    vars[0][2].startsWith(`.${key}.${prefix}{`),
    "outer prefix is the actual component-variable carrier",
  );
  const names = ["dot-animation", "dot-vertical-animation"],
    frames = names.map((name) => {
      const matches = blocks.filter(([, , text]) =>
        text.startsWith(`@keyframes ${hash ? `${hash}-` : ""}${prefix}-${name}{`),
      );
      assert.equal(matches.length, 1, name);
      return matches[0][2];
    });
  let component = css + frames.join("");
  if (hash)
    component = component
      .replaceAll(`${hash}-`, "__KEYFRAME_PREFIX__")
      .replaceAll(`:where(.${hash})`, "__HASH__");
  for (const name of names)
    component = component.replaceAll(`${prefix}-${name}`, `__COMPONENT_PREFIX__-${name}`);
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
    "slick-slider",
    "slick-list",
    "slick-track",
    "slick-slide",
    "slick-active",
    "slick-initialized",
    "slick-vertical",
    "slick-prev",
    "slick-next",
    "slick-disabled",
    "slick-dots",
    "slick-dots-top",
    "slick-dots-bottom",
    "slick-dots-start",
    "slick-dots-end",
    "__PREFIX__-vertical",
    "__PREFIX__-rtl",
    "__ROOT_PREFIX__-radio-input",
    "__ROOT_PREFIX__-checkbox-input",
    "var(--dot-duration)",
  ])
    assert.ok(component.includes(part), part);
  assert.equal((component.match(/@keyframes /g) ?? []).length, 2);
  assert.ok(
    !component.includes("loadingCircle") &&
      !component.includes("--ant-menu-") &&
      !component.includes("--ant-input-"),
    "no child hooks or unrelated icon effects",
  );
  return component;
}

const component = extract("ant-carousel", "ant", "anticon", "ant", "ltr", true);
assert.equal(
  extract("sample-carousel", "sample-root", "sample-icon", "sample-vars", "rtl", true, {
    arrows: true,
    dotPlacement: "top",
    infinite: false,
    effect: "fade",
    draggable: true,
  }),
  component,
);
assert.equal(
  extract("sample-carousel", "sample-root", "sample-icon", "sample-vars", "rtl", true, {
    dotPlacement: "start",
    arrows: true,
    autoplay: { dotDuration: true },
    autoplaySpeed: 1250,
  }),
  component,
);
assert.equal(
  extract("ant-carousel", "ant", "anticon", "ant", "rtl", false, {
    dotPlacement: "end",
    vertical: false,
    dots: { className: "custom-dots" },
  }),
  component.replaceAll("__HASH__", "").replaceAll("__KEYFRAME_PREFIX__", ""),
);
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../.."),
  target = path.join(root, "internal/schema/carouselstyles/rules.json"),
  data = `${JSON.stringify({ source: "antd@6.6.7 dc3a92dcf2fd4d707418c2288901ecc86f26f647 components/carousel/style/index.ts (full slick structure, horizontal/vertical dot keyframes and RTL)", component }, null, 2)}\n`;
if (process.argv.includes("--write")) {
  await mkdir(path.dirname(target), { recursive: true });
  await writeFile(target, data);
} else if (!process.argv.includes("--source-only"))
  assert.equal(await readFile(target, "utf8"), data, "Carousel structural source drift");
console.log(
  `Carousel structural CSS: ${Buffer.byteLength(component)} bytes; four real SSR namespace/state/hash vectors verified`,
);
