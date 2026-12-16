import { readFile } from "node:fs/promises";
import path from "node:path";
import type { Config, Token } from "../../internal/browser/theme";
import { build, expect, test } from "../../tools/web/testing";

test("browser derives every token against the fixed upstream fixtures @smoke", async ({ page }) => {
  const fixtures = JSON.parse(
    await readFile(
      path.resolve(__dirname, "../../internal/themeengine/testdata/upstream.json"),
      "utf8",
    ),
  ) as {
    cases: { name: string; token: Token; algorithms: Config["algorithm"]; expected: Token }[];
  };
  const bundle = await build({
    entryPoints: [path.resolve(__dirname, "../../internal/browser/theme/index.ts")],
    bundle: true,
    format: "esm",
    target: "es2022",
    write: false,
  });
  const code = bundle.outputFiles?.[0]?.text;
  if (!code) throw new Error("missing theme test bundle");
  await page.route("**/_theme-test.js", (route) =>
    route.fulfill({ contentType: "text/javascript", body: code }),
  );
  await page.goto("/");
  const actual = await page.evaluate(async (cases) => {
    const url = "/_theme-test.js";
    const { compute } = (await import(url)) as { compute: (config: Config) => Token };
    return cases.map((item) => ({
      name: item.name,
      token: compute({ algorithm: item.algorithms, token: item.token }),
    }));
  }, fixtures.cases);
  for (const [index, result] of actual.entries()) {
    expect(result.token, result.name).toEqual(fixtures.cases[index]?.expected);
  }
  const rejected = await page.evaluate(async () => {
    const url = "/_theme-test.js";
    const { compute } = (await import(url)) as { compute: (config: unknown) => Token };
    const cases = [
      { algorithm: [] },
      { algorithm: null },
      { algorithm: ["mystery"] },
      { token: null },
      { token: { unknown: 1 } },
      { token: { fontSize: null } },
      { token: { fontSize: "14" } },
      { token: { motion: 0 } },
      { token: { fontSize: Number.NaN } },
      { token: { fontSize: Number.POSITIVE_INFINITY } },
      { token: { fontSize: Number.MAX_SAFE_INTEGER + 1 } },
      { token: { fontSize: 0 } },
      { token: { colorPrimary: "not-a-color" } },
      { token: { colorPrimary: "#12345" } },
      { token: { colorPrimary: "rgb(1,2,3)extra" } },
      { token: { colorPrimary: "rgb()" } },
      { token: { colorPrimary: "rgb(1,2)" } },
    ];
    return cases.map((config) => {
      try {
        compute(config);
        return false;
      } catch {
        return true;
      }
    });
  });
  expect(rejected.every(Boolean)).toBe(true);
});
