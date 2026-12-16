import type { Page } from "../../../tools/web/testing";

export async function canvasOracle(page: Page, name: string) {
  const oracle = await page.context().newPage();
  // Firefox's canvas encoding depends on the document origin. Serve the
  // isolated Ant Design fixture with the same origin and encoding as the app.
  const url = new URL(`/${name}-oracle`, page.url()).href;
  await oracle.route(url, (route) =>
    route.fulfill({
      contentType: "text/html; charset=utf-8",
      body: '<!doctype html><html><head><meta charset="utf-8"></head><body><div id="holder"></div></body></html>',
    }),
  );
  await oracle.goto(url);
  return oracle;
}

// After a theme switch Firefox may omit inherited custom properties from
// enumeration while getPropertyValue still resolves them. Read every name
// exposed on either side of the comparison.
export async function canvasStyleKeys(page: Page, oracle: Page, ids: string[]) {
  const result = await Promise.all(
    [page, oracle].map((p) =>
      p.evaluate((ids) => {
        const names = new Set<string>();
        for (const id of ids) {
          const el = document.getElementById(id);
          if (!el) throw Error(`missing root ${id}`);
          for (const node of [el.parentElement, el, ...el.children]) {
            if (!node) continue;
            for (const key of getComputedStyle(node)) if (key.startsWith("--")) names.add(key);
          }
        }
        return [...names];
      }, ids),
    ),
  );
  return [...new Set(result.flat())];
}
