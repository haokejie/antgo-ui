import { expect, recordConsoleError, test } from "../../tools/web/testing";

type Health = { errors: string[]; csp: string[] };
type Saved = {
  input: HTMLInputElement;
  row: HTMLLIElement;
  region: HTMLElement;
  revision: string | undefined;
  fired: number;
};
type RollbackWindow = Window & { cascaderRollbackHealth: Health; cascaderRollbackNodes: Saved };

test("Cascader development restores real rows, Go Input and source Region after insert failure", {
  tag: "@development",
}, async ({ page }) => {
  const errors: string[] = [],
    pageErrors: string[] = [];
  page.on("console", (message) => recordConsoleError(message, errors));
  page.on("pageerror", (error) => pageErrors.push(error.message));
  await page.addInitScript(() => {
    const health: Health = { errors: [], csp: [] };
    (window as unknown as RollbackWindow).cascaderRollbackHealth = health;
    document.addEventListener("antgo:error", (event) => {
      const error = (event as CustomEvent).detail;
      health.errors.push(error instanceof Error ? error.message : String(error));
    });
    document.addEventListener("securitypolicyviolation", (event) =>
      health.csp.push(event.violatedDirective),
    );
  });
  const response = await page.goto(
    "/components/cascader?audit=cascader&profile=content-region&csp=strict",
  );
  expect(response?.status()).toBe(200);
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
  const changed = () =>
    page.waitForResponse(
      (reply) => new URL(reply.url()).pathname === "/events/cascader/content-region/input",
    );
  const initialChange = changed();
  await page.getByLabel("Cascader Go draft", { exact: true }).fill("Rollback Go draft");
  const initialResponse = await initialChange,
    initialEnvelope = initialResponse.request().postDataJSON();
  expect(initialResponse.status()).toBe(200);
  expect((await initialResponse.json()).outcome).toBe("ok");
  await page.evaluate(() => {
    const input = document.querySelector<HTMLInputElement>(
        '#ca-content input[aria-label="Cascader Go draft"]',
      ),
      region = document.getElementById("ca-content-region"),
      row = input?.closest("li"),
      original = HTMLUListElement.prototype.insertBefore;
    if (!input || !region || !(row instanceof HTMLLIElement))
      throw Error("missing original Cascader content owners");
    const saved: Saved = { input, row, region, revision: region.dataset.antgoRevision, fired: 0 };
    (window as unknown as RollbackWindow).cascaderRollbackNodes = saved;
    HTMLUListElement.prototype.insertBefore = function <T extends Node>(
      this: HTMLUListElement,
      node: T,
      child: Node | null,
    ): T {
      const result = original.call(this, node, child) as T;
      if (
        this.closest("#ca-content") &&
        node instanceof HTMLLIElement &&
        node.textContent === "Gamma"
      ) {
        saved.fired++;
        HTMLUListElement.prototype.insertBefore = original;
        throw Error("Cascader injected insert failure");
      }
      return result;
    };
  });
  const panel = page.locator(".ca-content-root");
  await panel.getByText("Other", { exact: true }).click();
  await expect
    .poll(() =>
      page.evaluate(() => (window as unknown as RollbackWindow).cascaderRollbackHealth.errors),
    )
    .toEqual(["Cascader injected insert failure"]);
  expect(
    await page.evaluate(() => {
      const saved = (window as unknown as RollbackWindow).cascaderRollbackNodes;
      return {
        fired: saved.fired,
        sameInput:
          document.querySelector('#ca-content input[aria-label="Cascader Go draft"]') ===
          saved.input,
        sameRow: saved.input.closest("li") === saved.row,
        connected: saved.row.isConnected && saved.input.isConnected,
        draft: saved.input.value,
        sameRegion: document.getElementById("ca-content-region") === saved.region,
        sameRevision: saved.region.dataset.antgoRevision === saved.revision,
      };
    }),
  ).toEqual({
    fired: 1,
    sameInput: true,
    sameRow: true,
    connected: true,
    draft: "Rollback Go draft",
    sameRegion: true,
    sameRevision: true,
  });
  await page.screenshot({
    caret: "initial",
    path: test.info().outputPath("rollback-restored.png"),
  });
  const recoveredChange = changed();
  await page.getByLabel("Cascader Go draft", { exact: true }).fill("Recovered Go draft");
  const recoveredResponse = await recoveredChange,
    recoveredEnvelope = recoveredResponse.request().postDataJSON();
  expect(recoveredResponse.status()).toBe(200);
  expect((await recoveredResponse.json()).outcome).toBe("ok");
  expect(recoveredEnvelope.region).toBe(initialEnvelope.region);
  expect(recoveredEnvelope.revision).toBe(initialEnvelope.revision);
  await panel.getByText("Other", { exact: true }).click();
  await expect(panel.getByText("Gamma", { exact: true })).toBeVisible();
  await expect(panel.locator("li[data-path-key]")).toHaveCount(3);
  await panel.getByText("Workspace", { exact: true }).click();
  await expect(page.getByLabel("Cascader Go draft", { exact: true })).toHaveValue("Go draft");
  const keys = await panel
    .locator("li[data-path-key]")
    .evaluateAll((nodes) => nodes.map((node) => (node as HTMLElement).dataset.pathKey));
  expect(keys).toHaveLength(5);
  expect(new Set(keys).size).toBe(keys.length);
  const health = await page.evaluate(
    () => (window as unknown as RollbackWindow).cascaderRollbackHealth,
  );
  expect(health).toEqual({ errors: ["Cascader injected insert failure"], csp: [] });
  expect(pageErrors).toEqual([]);
  expect(errors).toHaveLength(1);
  expect(errors[0]).toContain("Cascader injected insert failure");
  expect(await page.locator("[style]").count()).toBe(0);
  await test.info().attach("cascader-rollback.json", {
    body: JSON.stringify(
      { health, errors, pageErrors, initialEnvelope, recoveredEnvelope, keys },
      null,
      2,
    ),
    contentType: "application/json",
  });
});
