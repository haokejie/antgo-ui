import { readFile } from "node:fs/promises";
import path from "node:path";
import type { Codec, JSONValue } from "../../internal/browser/generated/protocol";
import { build, expect, type Page, test } from "../../tools/web/testing";

async function moduleFixture(page: Page) {
  const root = path.resolve(__dirname, "../..");
  const bundle = await build({
    stdin: {
      contents: `export {Models,validateValue} from ${JSON.stringify(path.join(root, "internal/browser/runtime/models.ts"))}; export {patchValue,unsetValue} from ${JSON.stringify(path.join(root, "internal/browser/shared/binding.ts"))}; export {projectValues} from ${JSON.stringify(path.join(root, "components/form/projection.ts"))}; export {logicalValue} from ${JSON.stringify(path.join(root, "internal/browser/shared/sparse.ts"))};`,
      resolveDir: root,
      loader: "ts",
    },
    bundle: true,
    format: "esm",
    write: false,
    target: "es2022",
  });
  const code = bundle.outputFiles?.[0]?.text;
  if (!code) throw new Error("sparse test module missing");
  await page.route("**/_sparse-test.js", (route) =>
    route.fulfill({ body: code, contentType: "text/javascript" }),
  );
  await page.goto("/");
}

test("Go and browser agree on sparse-array wire fixtures", async ({ page }) => {
  await moduleFixture(page);
  const raw = await readFile(
    path.resolve(__dirname, "../../internal/codec/testdata/sparse.json"),
    "utf8",
  );
  const results = await page.evaluate(async (raw) => {
    const url = "/_sparse-test.js";
    const { validateValue }: { validateValue: (codec: Codec, value: unknown) => void } =
      await import(url);
    const fixtures = JSON.parse(raw) as {
      name: string;
      codec: Codec;
      value: unknown;
      valid: boolean;
    }[];
    return fixtures.map((fixture) => {
      let actual = true;
      try {
        validateValue(fixture.codec, fixture.value);
      } catch {
        actual = false;
      }
      return { name: fixture.name, actual, expected: fixture.valid };
    });
  }, raw);
  for (const result of results) expect(result.actual, result.name).toBe(result.expected);
});

test("sparse paths, merge and logical projection preserve holes without moving indexes", async ({
  page,
}) => {
  await moduleFixture(page);
  const result = await page.evaluate(async () => {
    const url = "/_sparse-test.js";
    const { Models, unsetValue, projectValues, logicalValue } = (await import(
      url
    )) as typeof import("../../internal/browser/runtime/models") &
      typeof import("../../internal/browser/shared/binding") &
      typeof import("../../components/form/projection") &
      typeof import("../../internal/browser/shared/sparse");
    const array: Codec = {
      kind: "array",
      format: "sparse",
      items: { kind: "string", nullable: true },
    };
    const codec: Codec = {
      kind: "object",
      properties: {
        names: array,
        rows: {
          kind: "array",
          format: "sparse",
          items: { kind: "object", additional: { kind: "string" } },
        },
        plain: { kind: "array", items: { kind: "string" } },
      },
    };
    const initial: JSONValue = {
      names: { length: 4, entries: { 1: null, 2: "tail" } },
      plain: ["dense"],
    };
    const models = new Models([{ name: "store", codec, initial }]);
    models.write({ model: "store", path: ["names", 0] }, "");
    models.write({ model: "store", path: ["rows", 4, "name"] }, "fifth");
    const before = models.get("store");
    const removed = unsetValue(codec, before, ["names", 0]);
    const absentDense = unsetValue(codec, before, ["plain", 12]);
    const projection = projectValues(codec, initial, [["names", 3]]);
    const logical = logicalValue(array, (removed as Record<string, JSONValue>).names) as unknown[];
    const merged = models.patched("store", before, {
      path: [],
      merge: true,
      value: { names: { length: 1, entries: { 0: "replacement" } } },
    });
    const invalid = [
      () => models.write({ model: "store", path: ["names", 4294967295] }, "invalid"),
      () => models.write({ model: "store", path: ["names", "entries", 0] }, "invalid"),
      () => models.write({ model: "store", path: ["plain", 2] }, "sparse"),
    ].map((action) => {
      try {
        action();
        return false;
      } catch {
        return true;
      }
    });
    return {
      before,
      removed,
      absentDense,
      projection,
      merged,
      invalid,
      unchanged: JSON.stringify(models.get("store")) === JSON.stringify(before),
      logical: {
        length: logical.length,
        zero: Object.hasOwn(logical, 0),
        one: Object.hasOwn(logical, 1),
        value: logical[1],
        tail: logical[2],
        last: Object.hasOwn(logical, 3),
      },
    };
  });
  expect(result.before).toEqual({
    names: { length: 4, entries: { 0: "", 1: null, 2: "tail" } },
    plain: ["dense"],
    rows: { length: 5, entries: { 4: { name: "fifth" } } },
  });
  expect(result.removed).toEqual({
    names: { length: 4, entries: { 1: null, 2: "tail" } },
    plain: ["dense"],
    rows: { length: 5, entries: { 4: { name: "fifth" } } },
  });
  expect(result.projection).toEqual({ names: { length: 4, entries: {} } });
  expect((result.merged as Record<string, JSONValue>).names).toEqual({
    length: 1,
    entries: { 0: "replacement" },
  });
  expect(result.logical).toEqual({
    length: 4,
    zero: false,
    one: true,
    value: null,
    tail: "tail",
    last: false,
  });
  expect(result.invalid).toEqual([true, true, true]);
  expect(result.absentDense).toEqual(result.before);
  expect(result.unchanged).toBe(true);
});

async function open(page: Page) {
  await page.goto("/components/form?csp=1&fixtures=1");
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
}
async function submit(page: Page) {
  const response = page.waitForResponse("**/actions/form-sparse-finish");
  await page.locator("#sparse-submit").click();
  const result = await response;
  expect(result.ok()).toBe(true);
  const values = result.request().postDataJSON().data.values;
  await expect(page.locator('[data-antgo-message-key][role="alert"]').last()).toHaveText(
    `已收到无损数组：${values.names.length} / ${values.flags.length}`,
  );
  return values;
}
async function version(page: Page, value: string) {
  await page.locator("#sparse-version").fill(value);
  await expect(page.locator("#sparse-form")).toHaveAttribute("data-form-generation", value);
}

test("Form submits trailing holes, null and false through a typed Go endpoint", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await open(page);
  expect(await submit(page)).toEqual({
    names: { length: 4, entries: { 1: null, 2: "tail" } },
    flags: { length: 3, entries: { 0: false, 2: true } },
  });
  await page.locator("#sparse-name-zero").fill("first");
  await page.locator("#sparse-flag-hole").check();
  await page.locator("#sparse-name-null").fill("x");
  await page.locator("#sparse-name-null").fill("");
  expect(await submit(page)).toEqual({
    names: { length: 4, entries: { 0: "first", 1: "", 2: "tail" } },
    flags: { length: 3, entries: { 0: false, 1: true, 2: true } },
  });
  expect(errors).toEqual([]);
});

test("Sparse fields share local updates, Go validation and reset lifecycles", async ({ page }) => {
  await open(page);
  await page.locator("#sparse-set-zero").click();
  await expect(page.locator("#sparse-name-zero")).toHaveValue("local value");
  await page.locator("#sparse-name-tail").fill("taken");
  const item = page.locator("[data-antgo-form-item]:has(#sparse-name-tail)");
  await expect(item.getByRole("alert")).toHaveText("此数组值已占用");
  await page.locator("#sparse-name-tail").fill("available");
  await expect(item.getByRole("alert")).toBeHidden();
  const old = await page.locator("#sparse-name-tail").elementHandle();
  await page.locator("#sparse-reset").click();
  expect(await old?.evaluate((n) => n.isConnected)).toBe(false);
  await expect(page.locator("#sparse-name-tail")).toHaveValue("tail");
  await expect(page.locator("#sparse-mirror-zero")).toHaveValue("");
  expect(await submit(page)).toEqual({
    names: { length: 4, entries: { 1: null, 2: "tail" } },
    flags: { length: 3, entries: { 0: false, 2: true } },
  });
});

test("preserve=false removes sparse slots and retains siblings across Region replacement", async ({
  page,
}) => {
  await open(page);
  await page.locator("#sparse-name-zero").fill("temporary");
  await page.locator("#sparse-name-last").fill("last");
  await page.locator("#sparse-flag-hole").check();
  await version(page, "compact");
  await expect(page.locator("#sparse-mirror-zero")).toHaveValue("");
  await expect(page.locator("#sparse-name-tail")).toHaveValue("tail");
  expect(await submit(page)).toEqual({
    names: { length: 3, entries: { 2: "tail" } },
    flags: { length: 3, entries: { 2: true } },
  });
  await version(page, "full");
  expect(await submit(page)).toEqual({
    names: { length: 4, entries: { 1: null, 2: "tail" } },
    flags: { length: 3, entries: { 0: false, 2: true } },
  });
});

test("replacing a sparse array does not merge removed entries back into its value", async ({
  page,
}) => {
  await open(page);
  await page.locator("#sparse-name-zero").fill("temporary");
  await page.locator("#sparse-replace").click();
  await expect(page.locator("#sparse-name-zero")).toHaveValue("replacement");
  await expect(page.locator("#sparse-name-tail")).toHaveValue("");
  expect(await submit(page)).toEqual({
    names: { length: 4, entries: { 0: "replacement" } },
    flags: { length: 3, entries: { 0: false, 2: true } },
  });
});

test("failed Sparse Region mount rolls back slot presence, length and working validation", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });
  await open(page);
  await page.locator("#sparse-name-zero").fill("before failure");
  await page.locator("#sparse-flag-hole").check();
  await page.evaluate(() => {
    const original = EventTarget.prototype.addEventListener;
    EventTarget.prototype.addEventListener = function (
      ...args: Parameters<EventTarget["addEventListener"]>
    ) {
      if (
        this instanceof HTMLInputElement &&
        this.id === "sparse-name-tail" &&
        this.closest('[data-form-generation="compact"]')
      )
        throw new Error("injected sparse mount failure");
      return original.apply(this, args);
    };
  });
  await page.locator("#sparse-version").fill("compact");
  await expect.poll(() => errors.join(" ")).toContain("injected sparse mount failure");
  await expect(page.locator("#sparse-form")).toHaveAttribute("data-form-generation", "full");
  expect(await submit(page)).toEqual({
    names: { length: 4, entries: { 0: "before failure", 1: null, 2: "tail" } },
    flags: { length: 3, entries: { 0: false, 1: true, 2: true } },
  });
  await page.locator("#sparse-name-tail").fill("taken");
  await expect(
    page.locator("[data-antgo-form-item]:has(#sparse-name-tail)").getByRole("alert"),
  ).toHaveText("此数组值已占用");
});
