import assert from "node:assert/strict";
import { createRequire } from "node:module";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";

const require = createRequire(import.meta.url);
const Schema = require("@rc-component/async-validator").default;
const bundled = await build({
  absWorkingDir: fileURLToPath(new URL("../..", import.meta.url)),
  entryPoints: ["components/form/rules.ts"],
  bundle: true,
  format: "esm",
  write: false,
  metafile: true,
});
const { evaluateRule } = await import(
  `data:text/javascript;base64,${Buffer.from(bundled.outputFiles[0].contents).toString("base64")}`
);
const context = {
  name: ["value"],
  label: "Value",
  messages: {},
  read: () => undefined,
  remote: async () => {
    throw Error("unexpected request");
  },
};
const run = (rule, value, extra = {}) =>
  evaluateRule(rule, value, { ...context, ...extra }, new AbortController().signal, "field");
async function reference(rule, value) {
  const base = { ...rule };
  if (rule.pattern !== undefined) base.pattern = new RegExp(rule.pattern);
  const validator = new Schema({ value: [base] });
  try {
    await validator.validate({ value }, { suppressWarning: true });
    return [];
  } catch (error) {
    if (!error.errors) throw error;
    return error.errors.map((entry) => entry.message);
  }
}

test("local rule types, empty values, message ordering and bounds match the pinned validator", async () => {
  assert.equal(require("@rc-component/async-validator/package.json").version, "6.0.0");
  assert.deepEqual(
    Object.keys(bundled.metafile.inputs).filter((name) => /node_modules|third_party/.test(name)),
    [],
  );
  const types = [
    "string",
    "number",
    "integer",
    "float",
    "boolean",
    "array",
    "object",
    "enum",
    "email",
    "tel",
    "url",
    "hex",
    "pattern",
    "any",
    "date",
    "method",
    "regexp",
  ];
  const values = [
    undefined,
    null,
    "",
    "   ",
    0,
    false,
    true,
    1.5,
    -3,
    1e-8,
    1e22,
    [],
    [0],
    ["a", "b", "c"],
    {},
    "😀",
    "中文",
    "a",
    "123",
    "2026-04-15",
    "[",
    "test@example.net",
    "www.example.org",
    "+86 123-456",
    "#a0f",
  ];
  for (const type of types) {
    for (const required of [false, true]) {
      const rule = {
        type,
        required,
        min: 1,
        max: 2,
        enum: [false, 0, "a"],
        pattern: "^a",
        whitespace: true,
      };
      for (const value of values)
        assert.deepEqual(
          await run(rule, value),
          await reference(rule, value),
          JSON.stringify({ rule, value }),
        );
    }
  }
  for (const rule of [
    { required: true },
    { type: "string", len: 2, min: 6 },
    { pattern: "^a" },
    { required: true, type: "string", pattern: "^b", message: "Wrong" },
  ]) {
    for (const value of values)
      assert.deepEqual(
        await run(rule, value),
        await reference(rule, value),
        JSON.stringify({ rule, value }),
      );
  }
});

test("form URL, telephone and email checks include Unicode, IP and format boundaries", async () => {
  for (const [type, values] of Object.entries({
    url: [
      "//localhost:80",
      "ftp://example.com",
      "https://user:pass@sub.example.com:80/a?s=1",
      "https://例子.测试",
      "www.example.com",
      "http://127.0.0.1",
      "http://[::1]",
      "http://::1",
      "http://2001:db8::3:4",
      "mailto:a@example.org",
      "https://a_b.host.test",
      "https://bad-.org",
      "https://256.1.2.3",
      "//x.y",
      "www.localhost",
      "http://a b.com",
      `https://x.com/${"a".repeat(2048)}`,
    ],
    tel: ["+86 (020) 555‑3300", "(123) 456-7890", "12-", "999", "12  34", "a123", "0".repeat(33)],
    email: [
      "john@a.example",
      "邮件@例子.测试",
      "a..b@example.org",
      "a@[127.0.0.1]",
      '"a b"@example.com',
      `${"a".repeat(320)}@a.net`,
    ],
  })) {
    for (const value of values)
      assert.deepEqual(await run({ type }, value), await reference({ type }, value), value);
  }
});

test("transform, message interpolation, custom validators and nested fields keep their scopes", async () => {
  const transform = { op: "literal", value: 2 };
  assert.deepEqual(await run({ transform, min: 3 }, "unused"), ["value cannot be less than 3"]);
  assert.deepEqual(
    await run({ type: "string", len: 2 }, "😀", {
      name: ["lines", 2],
      messages: { string: { len: `%s %d %% \${label}` } },
      label: "名字",
    }),
    ["lines.2 2 % 名字"],
  );
  assert.deepEqual(
    await run({ type: "object", fields: { name: { required: true } } }, { name: 1 }),
    ["value.name is not a string"],
  );
  assert.deepEqual(await run({ type: "array", defaultField: { required: true } }, ["", 1]), [
    "value.0 is required",
  ]);
  assert.deepEqual(
    await run(
      {
        type: "array",
        min: 4,
        fields: { 0: { required: true } },
        defaultField: { type: "number" },
      },
      [""],
    ),
    ["value cannot be less than 4 in length", "value.0 is required"],
  );
  assert.deepEqual(
    await run({ type: "string", equalTo: ["a"], message: "different" }, 42, { read: () => 42 }),
    [],
  );
  assert.deepEqual(
    await run({ validator: {}, transform, message: "override" }, "ignored", {
      remote: async (_v, _p, v) => {
        assert.equal(v, 2);
        return ["first", "second"];
      },
    }),
    ["override"],
  );
  await assert.rejects(
    run({ validator: {}, message: "override" }, 0, {
      remote: async () => {
        throw Error("network");
      },
    }),
    /network/,
  );
});
