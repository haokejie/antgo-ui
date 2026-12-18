import { expect, type Page, recordConsoleError } from "../../tools/web/testing";

// Record both boot failures and later errors during asynchronous fragment updates.
export async function openComponent(page: Page, url: string) {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.stack ?? error.message));
  page.on("console", (message) => recordConsoleError(message, errors));
  page.on("response", (response) => {
    if (response.status() >= 400) errors.push(`${response.status()} ${response.url()}`);
  });
  await page.addInitScript(() => {
    const problems: string[] = [];
    Object.assign(window, { componentErrors: problems });
    document.addEventListener("antgo:error", (e) => {
      const detail = (e as CustomEvent).detail;
      problems.push(detail instanceof Error ? (detail.stack ?? detail.message) : String(detail));
    });
    document.addEventListener("securitypolicyviolation", (e) => problems.push(e.violatedDirective));
  });
  const response = await page.goto(`${url}${url.includes("?") ? "&" : "?"}csp=strict`);
  if (!response?.ok()) throw Error(`${response?.status()} ${await response?.text()}`);
  expect(response.headers()["content-security-policy"]).toContain("style-src-attr 'none'");
  await expect(page.locator("html"))
    .toHaveAttribute("data-antgo-ready", "true", { timeout: 8000 })
    .catch((error) => {
      throw Error(`${error} ${errors.join("\n")}`);
    });
  await expect(page).toHaveTitle(/\S/);
  return async () => {
    expect(errors).toEqual([]);
    expect(await page.evaluate(() => Reflect.get(window, "componentErrors"))).toEqual([]);
  };
}

// Count DOM writes, including repeated assignments of the same attribute.
export async function watchDOMWrites(target: ReturnType<Page["locator"]>) {
  const read = await target.evaluateHandle((root) => {
    let writes = 0;
    const observer = new MutationObserver((records) => {
      writes += records.length;
    });
    observer.observe(root, {
      subtree: true,
      childList: true,
      attributes: true,
      characterData: true,
    });
    return () => {
      writes += observer.takeRecords().length;
      observer.disconnect();
      return writes;
    };
  });
  return async () => {
    const writes = await read.evaluate((stop) => stop());
    await read.dispose();
    return writes;
  };
}
