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

// A final screenshot misses transitions from the browser's default border
// and spacing when a popup is measured before its styles are ready.
export async function watchControlStyles(page: Page, selector: string) {
  const watch = await page.evaluateHandle((selector) => {
    const properties = new Set<string>();
    const widths = new Set<string>();
    const sample = () => {
      for (const node of document.querySelectorAll(selector)) {
        if (node.getClientRects().length) widths.add(getComputedStyle(node).borderTopWidth);
      }
      frame = requestAnimationFrame(sample);
    };
    const record = (event: TransitionEvent) => {
      if (
        event.target instanceof Element &&
        event.target.matches(selector) &&
        /^(border-.*-(width|radius)|padding-)/.test(event.propertyName)
      )
        properties.add(event.propertyName);
    };
    document.addEventListener("transitionrun", record, true);
    let frame = requestAnimationFrame(sample);
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener("transitionrun", record, true);
      return { widths: [...widths], properties: [...properties] };
    };
  }, selector);
  return async () => {
    const result = await watch.evaluate((stop) => stop());
    await watch.dispose();
    return result;
  };
}
