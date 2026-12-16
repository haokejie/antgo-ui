import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";
import { after, test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import { build } from "esbuild";

const require = createRequire(import.meta.url);
const native = require("antd/lib/statistic/utils");
assert.equal(require("antd/package.json").version, "6.6.7");
const temporary = await mkdtemp(path.join(os.tmpdir(), "antgo-statistic-"));
const target = path.join(temporary, "time.mjs");
await build({
  entryPoints: [fileURLToPath(new URL("../../components/statistic/time.ts", import.meta.url))],
  bundle: true,
  format: "esm",
  platform: "node",
  outfile: target,
});
const candidate = await import(pathToFileURL(target).href);

test("time format uses pinned units, escaping, repeated fields and negative/NaN behavior", () => {
  const durations = [
    0,
    1,
    999,
    1000,
    60001,
    3600001,
    86400000,
    31536000000 + 2592000000 + 90061003,
    -1,
    Number.NaN,
    Number.POSITIVE_INFINITY,
  ];
  const formats = [
    "HH:mm:ss",
    "DD-HH:mm:ss:SSS",
    "Y M D H m s S",
    "[Day] D [hours] HH",
    "HH H HH [HH]",
    "",
    "[] [a[b] HH",
  ];
  for (const duration of durations)
    for (const format of formats)
      assert.equal(
        candidate.formatTimeStr(duration, format),
        native.formatTimeStr(duration, format),
        `${duration}/${format}`,
      );
});

test("counter uses native Date parsing and display clamping independently of callback difference", () => {
  const now = 1793940000123;
  const before = Date.now;
  Date.now = () => now;
  try {
    for (const value of [now - 90061, now, now + 90061, "2026-11-06T08:40:01.234Z", "invalid", 0])
      for (const down of [true, false])
        for (const format of ["HH:mm:ss:SSS", "D [Day] HH:mm:ss"])
          assert.equal(
            candidate.formatCounter(value, now, format, down),
            native.formatCounter(value, { format }, down),
          );
  } finally {
    Date.now = before;
  }
});

test("native number formatting fixtures protect truncation, zero slots and dollar replacements", async () => {
  const React = require("react"),
    { renderToStaticMarkup } = require("react-dom/server");
  const NumberView = require("antd/lib/statistic/Number").default;
  const fixtures = JSON.parse(
    await readFile(
      new URL("../../components/statistic/testdata/numbers.json", import.meta.url),
      "utf8",
    ),
  );
  const decode = (text) =>
    text
      .replaceAll("&amp;", "&")
      .replaceAll("&lt;", "<")
      .replaceAll("&gt;", ">")
      .replaceAll("&#x27;", "'")
      .replaceAll("&quot;", '"');
  for (const fixture of fixtures) {
    const markup = renderToStaticMarkup(
      React.createElement(NumberView, {
        prefixCls: "ant-statistic",
        className: "value",
        value: fixture.raw,
        precision: fixture.precision,
        decimalSeparator: fixture.decimalSeparator,
        groupSeparator: fixture.groupSeparator,
      }),
    );
    const integer = /class="ant-statistic-content-value-int">(.*?)<\/span>/.exec(markup)?.[1];
    const decimal = /class="ant-statistic-content-value-decimal">(.*?)<\/span>/.exec(markup)?.[1];
    assert.deepEqual(
      integer === undefined
        ? { raw: decode(markup.replace(/<[^>]*>/g, "")) }
        : { integer: decode(integer), decimal: decode(decimal ?? "") },
      fixture.expected,
      fixture.raw,
    );
  }
});

after(async () => {
  await rm(temporary, { recursive: true, force: true });
});
