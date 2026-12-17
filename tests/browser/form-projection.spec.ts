import { readFile } from "node:fs/promises";
import path from "node:path";
import type { Codec, JSONValue } from "../../internal/browser/generated/protocol";
import type { NamePath } from "../../internal/browser/shared/binding";
import { build, expect, test } from "../../tools/web/testing";

test("array projection agrees with shared Go fixtures and pinned rc-form field selection", async ({
  page,
}) => {
  const root = path.resolve(__dirname, "../..");
  const bundle = await build({
    stdin: {
      contents: `export {projectValues,submissionCodec} from ${JSON.stringify(path.join(root, "components/form/projection.ts"))}; export {validateValue} from ${JSON.stringify(path.join(root, "internal/browser/runtime/models.ts"))}; export {cloneByNamePathList} from ${JSON.stringify(path.join(root, "tools/web/node_modules/@rc-component/form/es/utils/valueUtil.js"))};`,
      resolveDir: root,
      loader: "ts",
    },
    bundle: true,
    format: "esm",
    write: false,
    target: "es2022",
    nodePaths: [path.join(root, "tools/web/node_modules")],
  });
  const code = bundle.outputFiles?.[0]?.text;
  if (!code) throw new Error("projection test module missing");
  await page.route("**/_projection-test.js", (route) =>
    route.fulfill({ body: code, contentType: "text/javascript" }),
  );
  await page.goto("/");
  const fixtures = await readFile(
    path.join(root, "components/form/testdata/projection.json"),
    "utf8",
  );
  const results = await page.evaluate(async (raw) => {
    const url = "/_projection-test.js";
    const { projectValues, submissionCodec, validateValue, cloneByNamePathList } = (await import(
      url
    )) as typeof import("../../components/form/projection") &
      typeof import("../../internal/browser/runtime/models") & {
        cloneByNamePathList: (source: JSONValue, paths: NamePath[]) => JSONValue;
      };
    const upstreamWire = (codec: Codec, value: JSONValue): JSONValue => {
      if (value === null) return null;
      if (codec.kind === "array" && codec.items) {
        const array = value as JSONValue[];
        return Array.from(
          { length: array.length },
          (_, index): JSONValue =>
            Object.hasOwn(array, index) && array[index] !== undefined
              ? { value: upstreamWire(codec.items as Codec, array[index] as JSONValue) }
              : {},
        );
      }
      if (codec.kind === "object")
        return Object.fromEntries(
          Object.entries(value as Record<string, JSONValue>)
            .filter((entry) => entry[1] !== undefined)
            .map(([name, item]) => [
              name,
              upstreamWire((codec.properties?.[name] ?? codec.additional) as Codec, item),
            ]),
        );
      return value;
    };
    const check: (codec: Codec, value: unknown) => void = validateValue;
    const parsed = JSON.parse(raw) as {
      name: string;
      codec: Codec;
      source: JSONValue;
      paths: NamePath[];
      expected: JSONValue;
    }[];
    return parsed.map((fixture) => {
      check(fixture.codec, fixture.source);
      const original = JSON.stringify(fixture.source);
      const actual = projectValues(fixture.codec, fixture.source, fixture.paths);
      const reverse = projectValues(fixture.codec, fixture.source, [...fixture.paths].reverse());
      check(submissionCodec(fixture.codec), actual);
      // rc-form's selector receives logical arrays, while Sparse stays tagged in our store.
      const oracle =
        fixture.name.includes("sparse") || fixture.name.includes("prototype")
          ? fixture.expected
          : upstreamWire(fixture.codec, cloneByNamePathList(fixture.source, fixture.paths));
      return {
        name: fixture.name,
        actual,
        reverse,
        expected: fixture.expected,
        oracle,
        unchanged: original === JSON.stringify(fixture.source),
      };
    });
  }, fixtures);
  for (const result of results) {
    expect(result.actual, result.name).toEqual(result.expected);
    expect(result.reverse, result.name).toEqual(result.expected);
    expect(result.oracle, result.name).toEqual(result.expected);
    expect(result.unchanged, result.name).toBe(true);
  }
});

test("continuous arrays submit reverse and partial fields without exposing siblings", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/components/form?csp=1&fixtures=1");
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
  await expect(page).toHaveTitle("Form 表单 · AntGo UI");
  const expected = {
    names: [{ value: "first" }, { value: null }, { value: "tail" }],
    flags: [{}, { value: false }],
    rows: [{}, { value: { name: "second row" } }],
    grid: [{}, { value: [{}, { value: "nested" }] }],
  };
  const finish = page.waitForResponse("**/actions/form-projection-finish");
  await page.locator("#projection-submit").click();
  const response = await finish;
  expect(response.ok()).toBe(true);
  expect(response.request().postDataJSON().data.values).toEqual(expected);
  await expect(page.locator('[data-antgo-message-key][role="alert"]').last()).toHaveText(
    "已收到投影：3 / 2 · 首行存在 false",
  );
  await page.locator("#projection-tail").fill("");
  const failed = page.waitForResponse("**/actions/form-projection-failed");
  await page.locator("#projection-submit").click();
  const failure = await failed;
  expect(failure.ok()).toBe(true);
  expect(failure.request().postDataJSON().data).toMatchObject({
    values: { ...expected, names: [{ value: "first" }, { value: null }, { value: "" }] },
    errorFields: [{ name: ["names", 2], errors: ["末项必填"] }],
    outOfDate: false,
  });
  await page.locator("#projection-reset").click();
  await expect(page.locator("#projection-tail")).toHaveValue("tail");
  await expect(page.locator("#projection-null")).toHaveValue("");
  expect(errors).toEqual([]);
});
