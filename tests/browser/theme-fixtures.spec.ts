import { execFileSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";
import type { ThemeSpec } from "../../internal/browser/generated/protocol";
import type { Resolved } from "../../internal/browser/theme";
import { cssValue } from "../../internal/browser/theme/css";
import { build, expect, test } from "../../tools/web/testing";

test("CSS value encoding agrees with the Go safety fixtures", async () => {
  const cases = JSON.parse(
    await readFile(path.resolve(__dirname, "../../internal/themecss/testdata/values.json"), "utf8"),
  ) as { input: string; expected?: string; valid: boolean }[];
  for (const item of cases) {
    if (item.valid) expect(cssValue(item.input)).toBe(item.expected);
    else expect(() => cssValue(item.input)).toThrow();
  }
});
test("Chromium resolves all inherited and component tokens against React SSR fixtures", async ({
  page,
}) => {
  const cases = (
    JSON.parse(
      await readFile(
        path.resolve(__dirname, "../../internal/themeengine/testdata/scopes.json"),
        "utf8",
      ),
    ) as {
      cases: {
        name: string;
        parent?: ThemeSpec;
        local: ThemeSpec;
        expected: { token: Resolved["token"]; components: Resolved["components"] };
      }[];
    }
  ).cases;
  const require = createRequire(path.resolve(__dirname, "../../tools/web/package.json"));
  expect(require("antd/package.json").version).toBe("6.7.4");
  const nativeSelectToken = require("antd/lib/select/style/token").prepareComponentToken as (
    token: Resolved["token"],
  ) => Record<string, string | number | boolean>;
  const alertNative = JSON.parse(
    await readFile(path.resolve(__dirname, "../conformance/alert-tokens.json"), "utf8"),
  ) as {
    cases: {
      name: string;
      parent?: ThemeSpec;
      local: ThemeSpec;
      expected: Record<string, string | number | boolean>;
    }[];
  };
  expect(alertNative.cases).toHaveLength(55);
  for (const [index, item] of cases.entries()) {
    const native = alertNative.cases[index];
    expect(native?.name).toBe(item.name);
    expect(native?.parent).toEqual(item.parent);
    expect(native?.local).toEqual(item.local);
  }
  const resultNative = JSON.parse(
    await readFile(path.resolve(__dirname, "../conformance/result-tokens.json"), "utf8"),
  ) as typeof alertNative;
  const radioNative = JSON.parse(
    await readFile(path.resolve(__dirname, "../conformance/radio-tokens.json"), "utf8"),
  ) as typeof alertNative;
  const spinNative = (
    JSON.parse(await readFile(path.resolve(__dirname, "../conformance/spin.json"), "utf8")) as {
      tokens: typeof alertNative;
    }
  ).tokens;
  const badgeNative = (
    JSON.parse(await readFile(path.resolve(__dirname, "../conformance/badge.json"), "utf8")) as {
      tokenCases: {
        name: string;
        parent?: ThemeSpec;
        local: ThemeSpec;
        expected: { Badge: Record<string, string | number | boolean> };
      }[];
    }
  ).tokenCases;
  expect(badgeNative).toHaveLength(55);
  for (const [index, item] of cases.entries()) {
    const native = badgeNative[index];
    expect(native?.name).toBe(item.name);
    expect(native?.parent).toEqual(item.parent);
    expect(native?.local).toEqual(item.local);
  }
  const tooltipNative = (
    JSON.parse(await readFile(path.resolve(__dirname, "../conformance/tooltip.json"), "utf8")) as {
      tokens: {
        cases: {
          name: string;
          parent?: ThemeSpec;
          local: ThemeSpec;
          expected: { Tooltip: Record<string, string | number | boolean> };
        }[];
      };
    }
  ).tokens.cases;
  expect(tooltipNative).toHaveLength(55);
  for (const [index, item] of cases.entries()) {
    const native = tooltipNative[index];
    expect(native?.name).toBe(item.name);
    expect(native?.parent).toEqual(item.parent);
    expect(native?.local).toEqual(item.local);
  }
  expect(spinNative.cases).toHaveLength(55);
  for (const [index, item] of cases.entries()) {
    const native = spinNative.cases[index];
    expect(native?.name).toBe(item.name);
    expect(native?.parent).toEqual(item.parent);
    expect(native?.local).toEqual(item.local);
  }
  expect(radioNative.cases).toHaveLength(56);
  for (const [index, item] of cases.entries()) {
    const native = radioNative.cases[index];
    expect(native?.name).toBe(item.name);
    expect(native?.parent).toEqual(item.parent);
    expect(native?.local).toEqual(item.local);
  }
  expect(resultNative.cases).toHaveLength(56);
  for (const [index, item] of cases.entries()) {
    const native = resultNative.cases[index];
    expect(native?.name).toBe(item.name);
    expect(native?.parent).toEqual(item.parent);
    expect(native?.local).toEqual(item.local);
  }
  const progressNative = JSON.parse(
    await readFile(path.resolve(__dirname, "../conformance/progress-tokens.json"), "utf8"),
  ) as {
    cases: {
      name: string;
      parent?: ThemeSpec;
      local: ThemeSpec;
      expected: Record<string, string | number | boolean | null>;
    }[];
  };
  expect(progressNative.cases).toHaveLength(55);
  for (const [index, item] of cases.entries()) {
    const native = progressNative.cases[index];
    expect(native?.name).toBe(item.name);
    expect(native?.parent).toEqual(item.parent);
    expect(native?.local).toEqual(item.local);
  }
  const popoverNative = JSON.parse(
    await readFile(path.resolve(__dirname, "../conformance/popover-tokens.json"), "utf8"),
  ) as typeof progressNative;
  expect(popoverNative.cases).toHaveLength(55);
  for (const [index, item] of cases.entries()) {
    const native = popoverNative.cases[index];
    expect(native?.name).toBe(item.name);
    expect(native?.parent).toEqual(item.parent);
    expect(native?.local).toEqual(item.local);
  }
  const avatarNative = JSON.parse(
    await readFile(path.resolve(__dirname, "../conformance/avatar-tokens.json"), "utf8"),
  ) as typeof progressNative;
  expect(avatarNative.cases).toHaveLength(55);
  for (const [index, item] of cases.entries()) {
    const native = avatarNative.cases[index];
    expect(native?.name).toBe(item.name);
    expect(native?.parent).toEqual(item.parent);
    expect(native?.local).toEqual(item.local);
  }
  const cardNative = JSON.parse(
    await readFile(path.resolve(__dirname, "../conformance/card-tokens.json"), "utf8"),
  ) as typeof progressNative;
  expect(cardNative.cases).toHaveLength(55);
  for (const [index, item] of cases.entries()) {
    const native = cardNative.cases[index];
    expect(native?.name).toBe(item.name);
    expect(native?.parent).toEqual(item.parent);
    expect(native?.local).toEqual(item.local);
  }
  const tabsNative = JSON.parse(
    await readFile(path.resolve(__dirname, "../conformance/tabs-tokens.json"), "utf8"),
  ) as typeof progressNative;
  expect(tabsNative.cases).toHaveLength(55);
  for (const [index, item] of cases.entries()) {
    const native = tabsNative.cases[index];
    expect(native?.name).toBe(item.name);
    expect(native?.parent).toEqual(item.parent);
    expect(native?.local).toEqual(item.local);
  }
  const result = await build({
    entryPoints: [path.resolve(__dirname, "../../internal/browser/theme/index.ts")],
    bundle: true,
    format: "esm",
    write: false,
    target: "es2022",
  });
  const code = result.outputFiles?.[0]?.text;
  if (!code) throw new Error("theme test bundle missing");
  await page.route("**/_theme-scope-test.js", (route) =>
    route.fulfill({ body: code, contentType: "text/javascript" }),
  );
  await page.goto("/");
  const actual = await page.evaluate(
    async (serialized) => {
      const cases = JSON.parse(serialized) as { parent?: ThemeSpec; local: ThemeSpec }[];
      const url = "/_theme-scope-test.js";
      const { resolve } = (await import(url)) as {
        resolve: (spec: ThemeSpec, parent?: Resolved) => Resolved;
      };
      return cases.map((item) => {
        const parent = item.parent ? resolve(item.parent) : undefined;
        const result = resolve(item.local, parent);
        return { token: result.token, components: result.components };
      });
    },
    JSON.stringify([
      ...cases,
      ...alertNative.cases.slice(cases.length),
      ...resultNative.cases.slice(cases.length),
      ...radioNative.cases.slice(cases.length),
      ...spinNative.cases.slice(cases.length),
      ...badgeNative.slice(cases.length),
      ...tooltipNative.slice(cases.length),
    ]),
  );
  const layoutNative = JSON.parse(
    await readFile(path.resolve(__dirname, "../conformance/layout-tokens.json"), "utf8"),
  ) as {
    cases: {
      name: string;
      parent?: ThemeSpec;
      local: ThemeSpec;
      expected: Record<string, string | number | boolean>;
    }[];
  };
  const tagNative = JSON.parse(
    await readFile(path.resolve(__dirname, "../conformance/tag-tokens.json"), "utf8"),
  ) as {
    cases: {
      name: string;
      parent?: ThemeSpec;
      local: ThemeSpec;
      expected: Record<string, string | number | boolean>;
    }[];
  };
  expect(tagNative.cases).toHaveLength(cases.length);
  for (const [index, item] of cases.entries()) {
    const native = tagNative.cases[index];
    expect(native?.name).toBe(item.name);
    expect(native?.parent).toEqual(item.parent);
    expect(native?.local).toEqual(item.local);
  }
  expect(layoutNative.cases).toHaveLength(cases.length);
  for (const [index, item] of cases.entries()) {
    const native = layoutNative.cases[index];
    expect(native?.name).toBe(item.name);
    expect(native?.parent).toEqual(item.parent);
    expect(native?.local).toEqual(item.local);
  }
  // The immutable scopes fixture covers the original six domains. Use the
  // same native React SSR preparers as the Node audit for all later domains,
  // and retain the dedicated component fixtures below.
  const nativeScopes = JSON.parse(
    execFileSync(
      process.execPath,
      [path.resolve(__dirname, "../../tools/web/theme-scope-fixtures.mjs"), "--print-native"],
      { encoding: "utf8", maxBuffer: 8 * 1024 * 1024 },
    ),
  ) as { name: string; components: Resolved["components"] }[];
  expect(nativeScopes.map((item) => item.name)).toEqual(cases.map((item) => item.name));
  for (const [index, item] of cases.entries()) {
    // These native fixture inputs have no Affix component override. Reject an
    // expanded input contract rather than silently treating it as the default.
    expect(item.local.components?.Affix, item.name).toBeUndefined();
    expect(item.parent?.components?.Affix, item.name).toBeUndefined();
    // The immutable alias fixture also predates Select. Use the independent
    // pinned native preparer, and reject new overrides instead of guessing.
    expect(item.local.components?.Select, item.name).toBeUndefined();
    expect(item.parent?.components?.Select, item.name).toBeUndefined();
    const nativeZIndexBase = item.expected.token.zIndexBase;
    if (typeof nativeZIndexBase !== "number")
      throw Error(`invalid native zIndexBase: ${item.name}`);
    expect(actual[index], item.name).toEqual({
      token: item.expected.token,
      components: {
        ...nativeScopes[index].components,
        ...item.expected.components,
        Flex: {},
        Empty: {},
        Space: {},
        Addon: {},
        Skeleton: {
          color: item.expected.token.colorFillContent,
          colorGradientEnd: item.expected.token.colorFill,
          gradientFromColor: item.expected.token.colorFillContent,
          gradientToColor: item.expected.token.colorFill,
          titleHeight: Number(item.expected.token.controlHeight) / 2,
          blockRadius: item.expected.token.borderRadiusSM,
          paragraphMarginTop:
            Number(item.expected.token.marginLG) + Number(item.expected.token.marginXXS),
          paragraphLiHeight: Number(item.expected.token.controlHeight) / 2,
        },
        Grid: {},
        Layout: layoutNative.cases[index]?.expected,
        Tag: tagNative.cases[index]?.expected,
        Alert: alertNative.cases[index]?.expected,
        Result: resultNative.cases[index]?.expected,
        Radio: radioNative.cases[index]?.expected,
        Spin: spinNative.cases[index]?.expected,
        Badge: badgeNative[index]?.expected.Badge,
        Tooltip: tooltipNative[index]?.expected.Tooltip,
        Progress: progressNative.cases[index]?.expected,
        Popover: popoverNative.cases[index]?.expected,
        Avatar: avatarNative.cases[index]?.expected,
        Card: cardNative.cases[index]?.expected,
        Tabs: tabsNative.cases[index]?.expected,
        Affix: { zIndexPopup: nativeZIndexBase + 10 },
        Select: nativeSelectToken(item.expected.token),
        Divider: {
          textPaddingInline: "1em",
          orientationMargin: 0.05,
          verticalMarginInline: item.expected.token.marginXS,
        },
      },
    });
  }
  for (const [index, item] of alertNative.cases.slice(cases.length).entries())
    expect(actual[cases.length + index]?.components.Alert, item.name).toEqual(item.expected);
  for (const [index, item] of resultNative.cases.slice(cases.length).entries())
    expect(actual[alertNative.cases.length + index]?.components.Result, item.name).toEqual(
      item.expected,
    );
  for (const [index, item] of radioNative.cases.slice(cases.length).entries())
    expect(
      actual[alertNative.cases.length + resultNative.cases.length - cases.length + index]
        ?.components.Radio,
      item.name,
    ).toEqual(item.expected);
  const spinOffset =
    alertNative.cases.length +
    resultNative.cases.length +
    radioNative.cases.length -
    2 * cases.length;
  for (const [index, item] of spinNative.cases.slice(cases.length).entries())
    expect(actual[spinOffset + index]?.components.Spin, item.name).toEqual(item.expected);
  const badgeOffset = spinOffset + spinNative.cases.length - cases.length;
  for (const [index, item] of badgeNative.slice(cases.length).entries())
    expect(actual[badgeOffset + index]?.components.Badge, item.name).toEqual(item.expected.Badge);
  const tooltipOffset = badgeOffset + badgeNative.length - cases.length;
  for (const [index, item] of tooltipNative.slice(cases.length).entries())
    expect(actual[tooltipOffset + index]?.components.Tooltip, item.name).toEqual(
      item.expected.Tooltip,
    );
});

test("Progress 55 independent native token vectors preserve numeric/string fonts and reject native null token values", async ({
  page,
}) => {
  const fixture = JSON.parse(
    await readFile(path.resolve(__dirname, "../conformance/progress-tokens.json"), "utf8"),
  ) as {
    cases: {
      name: string;
      parent?: ThemeSpec;
      local: ThemeSpec;
      expected: Record<string, unknown>;
    }[];
  };
  expect(fixture.cases).toHaveLength(55);
  const result = await build({
    entryPoints: [path.resolve(__dirname, "../../internal/browser/theme/index.ts")],
    bundle: true,
    format: "esm",
    write: false,
    target: "es2022",
  });
  const code = result.outputFiles?.[0]?.text;
  if (!code) throw Error("missing theme bundle");
  await page.route("**/_progress-theme-test.js", (r) =>
    r.fulfill({ body: code, contentType: "text/javascript" }),
  );
  await page.goto("/");
  const actual = await page.evaluate(async (serialized) => {
    const cases = JSON.parse(serialized) as { parent?: ThemeSpec; local: ThemeSpec }[];
    const url = "/_progress-theme-test.js";
    const { resolve } = await import(url);
    return cases.map((c) => {
      try {
        return {
          value: resolve(c.local, c.parent ? resolve(c.parent) : undefined).components.Progress,
        };
      } catch (e) {
        return { error: String(e) };
      }
    });
  }, JSON.stringify(fixture.cases));
  for (const [index, c] of fixture.cases.entries()) {
    if (c.name === "progress-null-fields")
      expect(actual[index]?.error).toContain("theme: token circleTextColor requires string");
    else expect(actual[index]?.value, c.name).toEqual(c.expected);
  }
});

test("Popover 13 additional native token scopes retain aliases, wireframe and component algorithms", async ({
  page,
}) => {
  const fixture = JSON.parse(
    await readFile(path.resolve(__dirname, "../conformance/popover-tokens.json"), "utf8"),
  ) as {
    cases: {
      name: string;
      parent?: ThemeSpec;
      local: ThemeSpec;
      expected: Record<string, unknown>;
    }[];
  };
  expect(fixture.cases).toHaveLength(55);
  const result = await build({
    entryPoints: [path.resolve(__dirname, "../../internal/browser/theme/index.ts")],
    bundle: true,
    format: "esm",
    write: false,
    target: "es2022",
  });
  const code = result.outputFiles?.[0]?.text;
  if (!code) throw Error("missing theme bundle");
  await page.route("**/_popover-theme-test.js", (r) =>
    r.fulfill({ body: code, contentType: "text/javascript" }),
  );
  await page.goto("/");
  const extraCases = fixture.cases.slice(42);
  expect(extraCases).toHaveLength(13);
  const actual = await page.evaluate(async (serialized) => {
    const cases = JSON.parse(serialized) as { parent?: ThemeSpec; local: ThemeSpec }[];
    const url = "/_popover-theme-test.js";
    const { resolve } = await import(url);
    return cases.map((c) => {
      try {
        return {
          value: resolve(c.local, c.parent ? resolve(c.parent) : undefined).components.Popover,
        };
      } catch (e) {
        return { error: String(e) };
      }
    });
  }, JSON.stringify(extraCases));
  for (const [index, c] of extraCases.entries()) {
    if (c.name === "popover-null-fields")
      expect(actual[index]?.error).toContain("theme: token titleMinWidth requires number,string");
    else expect(actual[index]?.value, c.name).toEqual(c.expected);
  }
});

test("Avatar 13 additional native token scopes and isolated typed CSS-string rejection", async ({
  page,
}) => {
  const fixture = JSON.parse(
    await readFile(path.resolve(__dirname, "../conformance/avatar-tokens.json"), "utf8"),
  ) as {
    cases: {
      name: string;
      parent?: ThemeSpec;
      local: ThemeSpec;
      expected: Record<string, unknown>;
    }[];
  };
  expect(fixture.cases).toHaveLength(55);
  const result = await build({
    entryPoints: [path.resolve(__dirname, "../../internal/browser/theme/index.ts")],
    bundle: true,
    format: "esm",
    write: false,
    target: "es2022",
  });
  const code = result.outputFiles?.[0]?.text;
  if (!code) throw Error("missing Avatar theme bundle");
  await page.route("**/_avatar-theme-test.js", (r) =>
    r.fulfill({ body: code, contentType: "text/javascript" }),
  );
  await page.goto("/");
  const extras = fixture.cases.slice(42);
  expect(extras).toHaveLength(13);
  const actual = await page.evaluate(async (serialized) => {
    const cases = JSON.parse(serialized) as { parent?: ThemeSpec; local: ThemeSpec }[];
    const url = "/_avatar-theme-test.js";
    const { resolve } = await import(url);
    return cases.map((c) => {
      try {
        return {
          value: resolve(c.local, c.parent ? resolve(c.parent) : undefined).components.Avatar,
        };
      } catch (e) {
        return { error: String(e) };
      }
    });
  }, JSON.stringify(extras));
  for (const [index, c] of extras.entries()) {
    if (c.name === "avatar-css-unit-strings" || c.name === "avatar-null-fields")
      expect(actual[index]?.error, c.name).toBe(
        "Error: theme: token containerSize requires number",
      );
    else expect(actual[index]?.value, c.name).toEqual(c.expected);
  }
  const isolated = await page.evaluate(async () => {
    const url = "/_avatar-theme-test.js";
    const { resolve } = await import(url);
    return ["containerSize", "textFontSize", "groupOverlapping"].map((name) => {
      try {
        resolve({ components: { Avatar: { token: { [name]: "2em" } } } });
        return { name, error: "" };
      } catch (e) {
        return { name, error: String(e) };
      }
    });
  });
  for (const item of isolated)
    expect(item.error).toBe(`Error: theme: token ${item.name} requires number`);
});

test("Card 13 additional native token scopes and isolated typed CSS-string rejection", async ({
  page,
}) => {
  const fixture = JSON.parse(
    await readFile(path.resolve(__dirname, "../conformance/card-tokens.json"), "utf8"),
  ) as {
    cases: {
      name: string;
      parent?: ThemeSpec;
      local: ThemeSpec;
      expected: Record<string, unknown>;
    }[];
  };
  expect(fixture.cases).toHaveLength(55);
  const result = await build({
    entryPoints: [path.resolve(__dirname, "../../internal/browser/theme/index.ts")],
    bundle: true,
    format: "esm",
    write: false,
    target: "es2022",
  });
  const code = result.outputFiles?.[0]?.text;
  if (!code) throw Error("missing Card theme bundle");
  await page.route("**/_card-theme-test.js", (r) =>
    r.fulfill({ body: code, contentType: "text/javascript" }),
  );
  await page.goto("/");
  const extras = fixture.cases.slice(42);
  expect(extras).toHaveLength(13);
  const actual = await page.evaluate(async (serialized) => {
    const cases = JSON.parse(serialized) as { parent?: ThemeSpec; local: ThemeSpec }[];
    const url = "/_card-theme-test.js";
    const { resolve } = await import(url);
    return cases.map((c) => {
      try {
        return {
          value: resolve(c.local, c.parent ? resolve(c.parent) : undefined).components.Card,
        };
      } catch (e) {
        return { error: String(e) };
      }
    });
  }, JSON.stringify(extras));
  for (const [index, c] of extras.entries()) {
    if (c.name === "card-raw-numeric-css-strings" || c.name === "card-null-fields")
      expect(actual[index]?.error, c.name).toBe("Error: theme: token bodyPadding requires number");
    else expect(actual[index]?.value, c.name).toEqual(c.expected);
  }
  const isolated = await page.evaluate(async () => {
    const url = "/_card-theme-test.js";
    const { resolve } = await import(url);
    return ["bodyPadding", "headerPadding", "tabsMarginBottom"].map((name) => {
      try {
        resolve({ components: { Card: { token: { [name]: "2em" } } } });
        return { name, error: "" };
      } catch (e) {
        return { name, error: String(e) };
      }
    });
  });
  for (const item of isolated)
    expect(item.error).toBe(`Error: theme: token ${item.name} requires number`);
});

test("Tabs 13 additional native token scopes and isolated typed CSS-string rejection", async ({
  page,
}) => {
  const fixture = JSON.parse(
    await readFile(path.resolve(__dirname, "../conformance/tabs-tokens.json"), "utf8"),
  ) as {
    cases: {
      name: string;
      parent?: ThemeSpec;
      local: ThemeSpec;
      expected: Record<string, unknown>;
    }[];
  };
  expect(fixture.cases).toHaveLength(55);
  const result = await build({
    entryPoints: [path.resolve(__dirname, "../../internal/browser/theme/index.ts")],
    bundle: true,
    format: "esm",
    write: false,
    target: "es2022",
  });
  const code = result.outputFiles?.[0]?.text;
  if (!code) throw Error("missing Tabs theme bundle");
  await page.route("**/_tabs-theme-test.js", (r) =>
    r.fulfill({ body: code, contentType: "text/javascript" }),
  );
  await page.goto("/");
  const extras = fixture.cases.slice(42);
  expect(extras).toHaveLength(13);
  const actual = await page.evaluate(async (serialized) => {
    const cases = JSON.parse(serialized) as { parent?: ThemeSpec; local: ThemeSpec }[];
    const url = "/_tabs-theme-test.js";
    const { resolve } = await import(url);
    return cases.map((c) => {
      try {
        return {
          value: resolve(c.local, c.parent ? resolve(c.parent) : undefined).components.Tabs,
        };
      } catch (e) {
        return { error: String(e) };
      }
    });
  }, JSON.stringify(extras));
  for (const [index, c] of extras.entries()) {
    if (c.name === "tabs-raw-css-number-strings" || c.name === "tabs-null-fields")
      expect(actual[index]?.error, c.name).toBe(
        "Error: theme: token titleFontSize requires number",
      );
    else expect(actual[index]?.value, c.name).toEqual(c.expected);
  }
  const isolated = await page.evaluate(async () => {
    const url = "/_tabs-theme-test.js";
    const { resolve } = await import(url);
    return ["titleFontSize", "horizontalItemGutter", "cardHeight"].map((name) => {
      try {
        resolve({ components: { Tabs: { token: { [name]: "2em" } } } });
        return { name, error: "" };
      } catch (e) {
        return { name, error: String(e) };
      }
    });
  });
  for (const item of isolated)
    expect(item.error).toBe(`Error: theme: token ${item.name} requires number`);
});
