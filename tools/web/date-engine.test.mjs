import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createRequire } from "node:module";
import { before, test } from "node:test";
import { build } from "esbuild";

let bundled;
let api;
const require = createRequire(import.meta.url);
const now = {
  kind: "local-datetime",
  civil: { year: 2024, month: 1, day: 15, hour: 9, minute: 30, second: 0, millisecond: 123 },
};
const leap = { kind: "date-only", civil: { year: 2024, month: 1, day: 31 } };
before(async () => {
  const result = await build({
    entryPoints: [new URL("../../internal/dateengine/source.ts", import.meta.url).pathname],
    bundle: true,
    format: "esm",
    platform: "node",
    write: false,
  });
  bundled = result.outputFiles[0].text;
  api = await import(`data:text/javascript;base64,${Buffer.from(bundled).toString("base64")}`);
});
function child(source, zone) {
  const result = spawnSync(process.execPath, ["--input-type=module"], {
    input: source,
    encoding: "utf8",
    env: { ...process.env, TZ: zone },
  });
  assert.equal(result.status, 0, result.stderr);
  return JSON.parse(result.stdout);
}
test("civil, strict parse and format-array construction match original UTC adapter across hosts", () => {
  const input = `const env=${JSON.stringify({ now, locale: "en_US" })};`;
  const cases = [
    { operation: "fixedDate", text: "2024-01-15" },
    {
      operation: "parse",
      text: "2024-01-15 09:30:00.123",
      formats: ["YYYY-MM-DD HH:mm:ss.SSS"],
      kind: "local-datetime",
    },
    { operation: "parse", text: "2024-02-30", formats: ["YYYY-MM-DD"], kind: "date-only" },
    { operation: "add", value: leap, unit: "month", amount: 1 },
    { operation: "format", value: now, text: "YYYY-MM-DD HH:mm:ss.SSS" },
  ];
  const run = `${bundled}\n${input} console.log(JSON.stringify(${JSON.stringify(cases)}.map(value=>evaluate({...env,...value}))));`;
  const utc = child(run, "UTC");
  const shanghai = child(run, "Asia/Shanghai");
  assert.deepEqual(shanghai, utc);
  const oracle = child(
    `import {createRequire} from 'node:module';
    const require=createRequire(${JSON.stringify(import.meta.url)});
    const dayjs=require('dayjs'); dayjs.extend(require('dayjs/plugin/utc'));
    const c=require('@rc-component/picker/lib/generate/dayjs').default;
    const civil=(d,clock)=>{const value={year:c.getYear(d),month:c.getMonth(d)+1,day:c.getDate(d)}; if(clock)Object.assign(value,{hour:c.getHour(d),minute:c.getMinute(d),second:c.getSecond(d),millisecond:c.getMillisecond(d)}); return value;};
    const fixed=c.getFixedDate('2024-01-15');
    const parsed=c.locale.parse('en_US','2024-01-15 09:30:00.123',['YYYY-MM-DD HH:mm:ss.SSS']);
    const invalid=c.locale.parse('en_US','2024-02-30',['YYYY-MM-DD']);
    const added=c.addMonth(dayjs.utc('2024-01-31'),1);
    console.log(JSON.stringify([{value:{kind:'date-only',civil:civil(fixed,false)}},{value:{kind:'local-datetime',civil:civil(parsed,true)}},{value:invalid},{value:{kind:'date-only',civil:civil(added,false)}},{text:c.locale.format('en_US',dayjs.utc('2024-01-15T09:30:00.123Z'),'YYYY-MM-DD HH:mm:ss.SSS')}]));`,
    "UTC",
  );
  assert.deepEqual(utc, oracle);
});
test("private now/locale instances do not mutate global Dayjs or Date", () => {
  const original = require("dayjs");
  const originalUTC = original.utc;
  const DateConstructor = globalThis.Date;
  const en = api.createDateEngine({ now, locale: "en_US" });
  const zh = api.createDateEngine({
    now: { ...now, civil: { ...now.civil, year: 2030 } },
    locale: "zh_CN",
  });
  assert.equal(en.weekFirstDay(), 0);
  assert.equal(zh.weekFirstDay(), 1);
  assert.deepEqual(zh.shortWeekDays(), ["日", "一", "二", "三", "四", "五", "六"]);
  assert.deepEqual(en.now(), now);
  assert.equal(zh.now().civil.year, 2030);
  assert.equal(original.utc, originalUTC);
  assert.equal(globalThis.Date, DateConstructor);
  assert.throws(() => api.createDateEngine({ now, locale: "not_a_locale" }), /unsupported locale/);
  assert.throws(() => api.createDateEngine({ now: { kind: "undefined" }, locale: "en_US" }));
});
test("panel date projections are confined to one locale and one immutable render", () => {
  const date = { kind: "date-only", civil: { year: 2025, month: 1, day: 1 } };
  const en = api.createDateEngine({ now, locale: "en_US" }, { immutableInputs: true });
  const zh = api.createDateEngine({ now, locale: "zh_CN" }, { immutableInputs: true });
  assert.equal(en.weekFirstDate(date).civil.day, 29);
  assert.equal(zh.weekFirstDate(date).civil.day, 30);
  assert.deepEqual(en.fields(date), api.createDateEngine({ now, locale: "en_US" }).fields(date));
  assert.equal(en.format(date, "YYYY-MM-DD"), "2025-01-01");
  assert.equal(en.add(date, "date", 2).civil.day, 3);
  assert.equal(en.fields(date).day, 1);
  const mutable = api.createDateEngine({ now, locale: "en_US" });
  const copy = structuredClone(date);
  assert.equal(mutable.fields(copy).day, 1);
  copy.civil.day = 12;
  assert.equal(mutable.fields(copy).day, 12);
  copy.civil.day = 32;
  assert.throws(() => mutable.fields(copy));
});

test("fixed and named offset projections preserve the instant and reject mismatched rules", () => {
  const run = `${bundled}
    const environment=${JSON.stringify({ now, locale: "en_US" })};
    const engine=createDateEngine(environment),results=[];
    for(const offsetSeconds of [60,19800]) {
      const value=engine.parse('2024-01-15 09:30:00.123',['YYYY-MM-DD HH:mm:ss.SSS'],'offset-datetime',offsetSeconds);
      results.push({value,formatted:engine.format(value,'YYYY-MM-DD HH:mm:ss.SSS Z'),added:engine.add(value,'date',1)});
    }
    console.log(JSON.stringify(results));`;
  const utc = child(run, "UTC");
  assert.deepEqual(child(run, "Asia/Shanghai"), utc);
  for (const { value, added } of utc) {
    assert.equal(added.epochMs - value.epochMs, 86400000);
    assert.equal(added.offsetSeconds, value.offsetSeconds);
  }
  const zoned = { ...utc[1].value, kind: "zoned-instant", zone: "Asia/Kolkata" };
  assert.throws(
    () =>
      api
        .createDateEngine({ now, locale: "en_US" })
        .parse("2024-01-15", ["YYYY-MM-DD"], "offset-datetime", 1),
    /whole-minute/,
  );
  const engine = api.createDateEngine({ now, locale: "en_US" });
  assert.equal(engine.format(zoned, "YYYY-MM-DD HH:mm Z"), "2024-01-15 09:30 +05:30");
  assert.throws(() => engine.format({ ...zoned, zone: "America/New_York" }, "YYYY"), /zone rules/);
  assert.throws(() => engine.format({ ...zoned, zone: "Local" }, "YYYY"), /IANA/);
});

test("private factory preserves original Dayjs clone locale and cross-year week numbering", async () => {
  const { createNative } = await import("../../internal/dateengine/native_gen.mjs"),
    dayjs = require("dayjs");
  dayjs.extend(require("dayjs/plugin/utc"));
  require("dayjs/locale/zh-cn");
  const config = require("@rc-component/picker/generate/dayjs").default;
  for (const [locale, name] of [
    ["en_US", "en"],
    ["zh_CN", "zh-cn"],
  ]) {
    const engine = api.createDateEngine({ now, locale });
    for (const input of ["2025-12-29", "2026-01-01", "2026-10-26", "2026-12-28", "2027-01-03"]) {
      const original = dayjs.utc(input).locale(name),
        value = {
          kind: "date-only",
          civil: { year: original.year(), month: original.month() + 1, day: original.date() },
        };
      assert.equal(engine.week(value), config.locale.getWeek(locale, original));
      assert.equal(
        engine.format(value, "gggg-wo"),
        config.locale.format(locale, original, "gggg-wo"),
      );
      const text = config.locale.format(locale, original, "gggg-wo"),
        parsed = config.locale.parse(locale, text, ["gggg-wo"]);
      assert.deepEqual(engine.parse(text, ["gggg-wo"], "date-only"), {
        kind: "date-only",
        civil: { year: parsed.year(), month: parsed.month() + 1, day: parsed.date() },
      });
    }
    const privateRuntime = createNative(Date.UTC(2026, 10, 12), locale),
      input = privateRuntime.dayjs("2026-10-26T12:34:56.789Z").utcOffset(330).locale(name),
      cloned = privateRuntime.dayjs(input);
    assert.notStrictEqual(cloned, input);
    assert.equal(cloned.locale(), input.locale());
    assert.equal(cloned.valueOf(), input.valueOf());
    assert.equal(cloned.utcOffset(), input.utcOffset());
    assert.equal(cloned.format("YYYY-MM-DD HH:mm:ss.SSS"), input.format("YYYY-MM-DD HH:mm:ss.SSS"));
  }
});

test("IANA values cross DST gaps, repeated hours and half-hour transitions", () => {
  const engine = api.createDateEngine({ now, locale: "en_US" });
  for (const [zone, before, after, minutes] of [
    ["America/New_York", "2024-03-09 01:30", "2024-03-10 01:30 -05:00", 1440],
    ["America/New_York", "2024-03-09 02:30", "2024-03-10 03:30 -04:00", 1440],
    ["America/New_York", "2024-03-09 09:30", "2024-03-10 09:30 -04:00", 1380],
    ["America/New_York", "2024-11-02 09:30", "2024-11-03 09:30 -05:00", 1500],
    ["Australia/Lord_Howe", "2024-10-05 02:15", "2024-10-06 02:45 +11:00", 1440],
    ["Pacific/Apia", "2011-12-29 09:30", "2011-12-31 09:30 +14:00", 1440],
  ]) {
    const value = engine.parse(before, ["YYYY-MM-DD HH:mm"], "zoned-instant", undefined, zone);
    const next = engine.add(value, "date", 1);
    assert.equal(engine.format(next, "YYYY-MM-DD HH:mm Z"), after);
    assert.equal(next.epochMs - value.epochMs, minutes * 60000);
    assert.equal(next.zone, zone);
  }
  const parse = (offset) =>
    engine.parse(
      "2024-11-03 01:30",
      ["YYYY-MM-DD HH:mm"],
      "zoned-instant",
      offset,
      "America/New_York",
    );
  const earlier = parse(),
    later = parse(-18000);
  assert.equal(later.epochMs - earlier.epochMs, 3600000);
  assert.equal(engine.isAfter(later, earlier), true);
  assert.deepEqual(engine.set(later, "minute", 30), later);
});

test("strict localized month parsing uses the picker locale independently of the global locale", () => {
  const dayjs = require("dayjs");
  require("dayjs/locale/fr");
  const globalLocale = dayjs.locale();
  const formatter = require("@rc-component/picker/generate/dayjs").default;
  const engine = api.createDateEngine({ now, locale: "fr_FR" });
  const input = "15 février 2024";
  const formats = ["DD MMMM YYYY"];
  const expected = formatter.locale.parse("fr_FR", input, formats);
  assert.equal(expected.format("YYYY-MM-DD"), "2024-02-15");
  assert.deepEqual(engine.parse(input, formats, "date-only"), {
    kind: "date-only",
    civil: { year: 2024, month: 2, day: 15 },
  });
  assert.equal(engine.parse("15 February 2024", formats, "date-only"), null);
  assert.equal(dayjs.locale(), globalLocale);
});
