import fs from "node:fs";
import path from "node:path";
import { expect, test } from "../../tools/web/testing";

const oracle = JSON.parse(
  fs.readFileSync(path.resolve(__dirname, "../conformance/input-count-utf16.json"), "utf8"),
) as {
  caseCount: number;
  cases: {
    id: string;
    UTF8Wire: { parsedHTMLDOM: { textCodeUnits: number[] }; countTextUTF8Hex: string };
    createRootDOM: { textCodeUnits: number[] };
  }[];
};
if (oracle.caseCount !== 3) throw Error("sealed UTF16 scope changed");

test.describe("Count UTF8 SSR transport", () => {
  test.use({ javaScriptEnabled: false });
  for (const c of oracle.cases)
    test(`Count UTF8 parsed SSR ${c.id}`, async ({ page }) => {
      const response = await page.goto(`/components/input?csp=strict&count-audit=utf16:${c.id}`);
      expect(response?.status()).toBe(200);
      const bytes = await response?.body();
      if (!bytes) throw Error("SSR body absent");
      expect(bytes.equals(Buffer.from(bytes.toString("utf8"), "utf8"))).toBe(true);
      const units = await page
        .locator('[data-antgo-part="input-count"]')
        .evaluate((n) =>
          Array.from({ length: n.textContent?.length ?? 0 }, (_, i) =>
            n.textContent?.charCodeAt(i),
          ),
        );
      expect(units).toEqual(c.UTF8Wire.parsedHTMLDOM.textCodeUnits);
    });
});
for (const c of oracle.cases)
  test(`Count CSR preserves native UTF16 units ${c.id}`, async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (m) => {
      if (m.type() === "error") errors.push(m.text());
    });
    const response = await page.goto(`/components/input?csp=strict&count-audit=utf16:${c.id}`);
    expect(response?.status()).toBe(200);
    await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
    const units = await page
      .locator('[data-antgo-part="input-count"]')
      .evaluate((n) =>
        Array.from({ length: n.textContent?.length ?? 0 }, (_, i) => n.textContent?.charCodeAt(i)),
      );
    expect(units).toEqual(c.createRootDOM.textCodeUnits);
    expect(errors).toEqual([]);
  });
