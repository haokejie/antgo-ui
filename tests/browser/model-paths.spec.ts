import path from "node:path";
import type { Models as ModelStore } from "../../internal/browser/runtime/models";
import { build, expect, test } from "../../tools/web/testing";

test("model paths retain literal keys, numeric indexes and safe own properties", async ({
  page,
}) => {
  const bundle = await build({
    entryPoints: [path.resolve(__dirname, "../../internal/browser/runtime/models.ts")],
    bundle: true,
    format: "esm",
    write: false,
    target: "es2022",
  });
  const code = bundle.outputFiles?.[0]?.text;
  if (!code) throw new Error("missing models test module");
  await page.route("**/_model-path-test.js", (route) =>
    route.fulfill({ body: code, contentType: "text/javascript" }),
  );
  await page.goto("/");
  const result = await page.evaluate(async () => {
    const url = "/_model-path-test.js";
    const { Models } = (await import(url)) as {
      Models: new (...args: ConstructorParameters<typeof ModelStore>) => ModelStore;
    };
    const models = new Models([
      {
        name: "object",
        codec: {
          kind: "object",
          properties: {
            "a.b": { kind: "string" },
            rows: {
              kind: "array",
              items: { kind: "object", properties: { name: { kind: "string" } } },
            },
            ["__proto__"]: { kind: "string" },
          },
          additional: { kind: "string" },
        },
        initial: {},
      },
    ]);
    models.write({ model: "object", path: ["a.b"] }, "literal");
    models.write({ model: "object", path: ["rows", 0, "name"] }, "first");
    models.write({ model: "object", path: ["__proto__"] }, "safe");
    models.write({ model: "object", path: ["constructor"] }, "also safe");
    const before = models.get("object");
    const failures = [
      () => models.write({ model: "object", path: ["rows", "0", "name"] }, "bad"),
      () => models.write({ model: "object", path: ["rows", 2, "name"] }, "sparse"),
      () => models.write({ model: "object", path: ["a.b"] }, false),
      () => models.write({ model: "object", path: [-1] }, "bad"),
    ].map((action) => {
      try {
        action();
        return false;
      } catch {
        return true;
      }
    });
    return {
      before: JSON.stringify(before),
      after: JSON.stringify(models.get("object")),
      ownPrototypeKey: Object.hasOwn(before as object, "__proto__"),
      ordinaryPrototype: Object.getPrototypeOf(before) === Object.prototype,
      failures,
      polluted: Object.hasOwn(Object.prototype, "safe"),
    };
  });
  expect(JSON.parse(result.before)).toEqual(
    JSON.parse(
      '{"a.b":"literal","rows":[{"name":"first"}],"__proto__":"safe","constructor":"also safe"}',
    ),
  );
  expect(result.after).toEqual(result.before);
  expect(result.failures).toEqual([true, true, true, true]);
  expect(result.polluted).toBe(false);
  expect(result.ownPrototypeKey).toBe(true);
  expect(result.ordinaryPrototype).toBe(true);
});

test("removing missing properties keeps null, array indexes, literal keys and prototypes intact", async ({
  page,
}) => {
  const bundle = await build({
    entryPoints: [path.resolve(__dirname, "../../internal/browser/shared/binding.ts")],
    bundle: true,
    format: "esm",
    write: false,
    target: "es2022",
  });
  const code = bundle.outputFiles?.[0]?.text;
  if (!code) throw new Error("missing binding test module");
  await page.route("**/_unset-test.js", (route) =>
    route.fulfill({ body: code, contentType: "text/javascript" }),
  );
  await page.goto("/");
  const result = await page.evaluate(async () => {
    const url = "/_unset-test.js";
    const { unsetValue } = (await import(
      url
    )) as typeof import("../../internal/browser/shared/binding");
    const codec = {
      kind: "object",
      properties: {
        "a.b": { kind: "string" },
        ["__proto__"]: { kind: "string" },
        nullable: { kind: "object", nullable: true, additional: { kind: "string" } },
        rows: { kind: "array", items: { kind: "object", additional: { kind: "string" } } },
        scalar: { kind: "array", items: { kind: "string" } },
      },
    } as const;
    const original = JSON.parse(
      '{"a.b":"literal","__proto__":"own","nullable":null,"rows":[{"name":"remove","sibling":"keep"},{"name":"second"}],"scalar":["first","second"]}',
    );
    let value = unsetValue(codec, original, ["a.b"]);
    value = unsetValue(codec, value, ["__proto__"]);
    value = unsetValue(codec, value, ["rows", 0, "name"]);
    value = unsetValue(codec, value, ["nullable", "name"]);
    let sparseRejected = false;
    try {
      unsetValue(codec, value, ["scalar", 0]);
    } catch (error) {
      sparseRejected = error instanceof Error && error.message.includes("missing-value codec");
    }
    return {
      value: JSON.stringify(value),
      original: JSON.stringify(original),
      sparseRejected,
      prototype: Object.getPrototypeOf(value) === Object.prototype,
    };
  });
  expect(JSON.parse(result.value)).toEqual({
    nullable: null,
    rows: [{ sibling: "keep" }, { name: "second" }],
    scalar: ["first", "second"],
  });
  expect(JSON.parse(result.original)).toEqual(
    JSON.parse(
      '{"a.b":"literal","__proto__":"own","nullable":null,"rows":[{"name":"remove","sibling":"keep"},{"name":"second"}],"scalar":["first","second"]}',
    ),
  );
  expect(result.sparseRejected).toBe(true);
  expect(result.prototype).toBe(true);
});
