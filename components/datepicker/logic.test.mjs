import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const require = createRequire(new URL("../../tools/web/package.json", import.meta.url)),
  { build } = require("esbuild");
const result = await build({
  entryPoints: [new URL("logic.ts", import.meta.url).pathname],
  bundle: true,
  format: "esm",
  write: false,
  platform: "node",
});
const {
  nativeValue,
  modelValue,
  popupZIndex,
  stylePlan,
  timeOptions,
  timeCellKey,
  resolveTime,
  probes,
  spec,
  signature,
} = await import(
  `data:text/javascript;base64,${Buffer.from(result.outputFiles[0].text).toString("base64")}`
);
test("Go Renderer roundtrip retains panel identity despite object field order", async () => {
  const browser = {
      kind: "local-datetime",
      civil: { year: 2026, month: 11, day: 12, hour: 14, minute: 45, second: 40, millisecond: 200 },
    },
    directory = await mkdtemp(path.join(os.tmpdir(), "antgo-picker-roundtrip-"));
  let server;
  try {
    const file = path.join(directory, "main.go");
    await writeFile(
      file,
      'package main\nimport("github.com/haokejie/antgo-ui/date";"encoding/json";"os")\nfunc main(){var v date.Value;if e:=json.NewDecoder(os.Stdin).Decode(&v);e!=nil{panic(e)};if e:=json.NewEncoder(os.Stdout).Encode(v);e!=nil{panic(e)}}\n',
    );
    const result = spawnSync("go", ["run", file], {
      cwd: fileURLToPath(new URL("../../", import.meta.url)),
      input: JSON.stringify(browser),
      encoding: "utf8",
      timeout: 20000,
    });
    assert.equal(result.status, 0, result.error?.message ?? result.stderr);
    server = JSON.parse(result.stdout);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
  assert.notEqual(JSON.stringify(browser), JSON.stringify(server));
  assert.equal(signature(browser), signature(server));
  assert.notEqual(
    signature(browser),
    signature({ ...server, civil: { ...server.civil, millisecond: 201 } }),
  );
  assert.notEqual(signature({ value: null }), signature({}));
  assert.notEqual(signature(false), signature(0));
  assert.notEqual(signature([1, 2]), signature([2, 1]));
});
test("time adapter preserves confirmation presence and disabled-time primitive arguments", () => {
  const now = {
      kind: "local-datetime",
      civil: { year: 2026, month: 11, day: 12, hour: 12, minute: 34, second: 56, millisecond: 123 },
    },
    locale = {
      name: "en",
      data: {
        DatePicker: {
          lang: {
            locale: "en_US",
            fieldDateFormat: "YYYY-MM-DD",
            fieldDateTimeFormat: "YYYY-MM-DD HH:mm:ss",
            fieldTimeFormat: "HH:mm:ss",
          },
        },
      },
    };
  assert.equal(resolveTime({ now, locale, picker: "time" }).needConfirm, true);
  assert.equal(resolveTime({ now, locale, picker: "time", needConfirm: false }).needConfirm, false);
  assert.equal(resolveTime({ now, locale, picker: "date" }).needConfirm, false);
  assert.deepEqual(resolveTime({ now, locale, picker: "date", showTime: {} }).formatList, [
    "YYYY-MM-DD HH:mm:ss",
  ]);
  assert.equal(timeCellKey("hour", 9), '["hour",9]');
  assert.equal(timeCellKey("meridiem", "pm"), '["meridiem","pm"]');
  const cfg = timeOptions({
    showSecond: false,
    hourStep: 2,
    disabledTime: { hours: { op: "literal", value: [1, 3] } },
  });
  assert.equal(cfg.showSecond, false);
  assert.equal(cfg.hourStep, 2);
  assert.deepEqual(cfg.disabledTime(now).disabledHours(), [1, 3]);
  assert.throws(() => timeOptions({ hourStep: 0 }), /positive safe integers/);
});
test("Renderer Now probe uses the same clock-bearing value as the showTime panel", () => {
  const now = { kind: "date-only", civil: { year: 2026, month: 11, day: 12 } },
    value = {
      kind: "local-datetime",
      civil: { year: 2026, month: 11, day: 12, hour: 9, minute: 30, second: 0, millisecond: 123 },
    },
    c = {
      picker: "date",
      showTime: {},
      value,
      pickerValue: value,
      now,
      mode: "date",
      valueKind: "local-datetime",
      valueKindExplicit: false,
      valueOffsetExplicit: false,
      controlled: false,
      pickerValueControlled: false,
      modeControlled: false,
      open: false,
      openControlled: false,
      disabled: false,
      allowClear: true,
      needConfirm: true,
      formats: ["YYYY-MM-DD HH:mm:ss"],
      locale: { name: "en", data: { DatePicker: { lang: { locale: "en_US" } } } },
    };
  const rows = probes({ config: c }),
    last = rows.at(-1);
  assert.equal(last.mode, "date");
  assert.equal(last.value.kind, "local-datetime");
  const specification = spec({
    ...c,
    renderer: { disabledDate: true },
    disabledDates: rows.map((row) => ({ ...row, disabled: false })),
  });
  assert.equal(specification.disabledDate(last.value, { type: "date" }), false);
  assert.throws(() => specification.disabledDate(now, { type: "date" }), /requires a fresh panel/);
});
test("model and native boundaries retain date presence without committing an invalid draft", () => {
  assert.deepEqual(modelValue(undefined), { kind: "undefined" });
  assert.deepEqual(modelValue(null), { kind: "null" });
  assert.equal(nativeValue({ kind: "undefined" }), null);
  assert.equal(nativeValue({ kind: "null" }), null);
  const local = {
    kind: "local-datetime",
    civil: { year: 2024, month: 2, day: 29, hour: 9, minute: 30, second: 0, millisecond: 123 },
  };
  assert.deepEqual(modelValue(nativeValue(local)), local);
  assert.throws(
    () => nativeValue({ kind: "date-only", civil: { year: 2024, month: 2, day: 30 } }),
    /date/,
  );
});
test("popup z-index distinguishes explicit zero from absence and rejects unsupported CSS models", () => {
  const c = {
    disabled: false,
    semantics: [
      {
        key: "false:date",
        classNames: {},
        styles: [{ part: "popup.root", properties: {}, order: [] }],
      },
    ],
  };
  assert.equal(popupZIndex(c, "date"), undefined);
  for (const [raw, expected] of [
    ["0", 0],
    ["-2", -2],
    ["1357", 1357],
    [" 12.5 ", 12.5],
  ]) {
    c.semantics[0].styles[0].properties["z-index"] = raw;
    assert.equal(popupZIndex(c, "date"), expected);
  }
  for (const raw of ["auto", "var(--layer)", "calc(5 + 2)", "Infinity", "1e999", "0x10"]) {
    c.semantics[0].styles[0].properties["z-index"] = raw;
    assert.throws(() => popupZIndex(c, "date"), /finite numeric literal/);
  }
});

test("popup semantics address the portal itself and its owned parts outside the input root", () => {
  const id = "picker-root",
    state = {
      key: "false:date",
      classNames: {},
      styles: [
        { part: "popup.root", properties: { color: "rgb(90, 60, 30)" }, order: ["color"] },
        { part: "popup.footer", properties: { "outline-width": "3px" }, order: ["outline-width"] },
      ],
    },
    plan = stylePlan(id, {
      semantics: [state],
      picker: "date",
      prefixCls: "ant-picker",
      now: { kind: "date-only", civil: { year: 2026, month: 11, day: 12 } },
      locale: { name: "en", data: { DatePicker: { lang: { locale: "en_US" } } } },
    });
  const popup = `[data-antgo-datepicker-popup="${id}"]`.repeat(8),
    base = `${popup}[data-antgo-semantic-state="false:date"]`;
  assert.ok(plan.css.includes(`${base}{color:rgb(90, 60, 30);}`));
  assert.ok(
    plan.css.includes(
      `${base} [data-antgo-semantic-part="popup.footer"][data-antgo-semantic-part-owner="${id}"]{outline-width:3px;}`,
    ),
  );
});
