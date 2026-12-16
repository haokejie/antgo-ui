import { writeFile } from "node:fs/promises";
import { expect, type Page, recordConsoleError, test } from "../../tools/web/testing";

type Completion = { request: string; sequence: number; at: number };
type Envelope = { request: string; sequence: number; instance: string };
type Ack = {
  protocol: number;
  build: string;
  scope: string;
  request: string;
  sequence: number;
  region: string;
  revision: number;
  outcome: string;
  resources: unknown[];
  operations: unknown[];
  fragments: unknown[];
  error?: string;
};
type Transport = {
  envelope: Envelope;
  status: number | null;
  body?: Ack;
  bodyError?: string;
  failed: boolean;
  failure?: string;
};
type Gate = {
  captured: boolean;
  status: number | null;
  body: Ack | null;
  readAt: number | null;
  releasedAt: number | null;
  deliveredAt: number | null;
  restored: boolean;
  owner: HTMLElement | null;
  descriptor: { configurable: boolean; enumerable: boolean; writable: boolean; source: string };
  release(): void;
  restore(): void;
};
type AuditWindow = Window & {
  emptyAckAudit: { completions: Completion[]; gate?: Gate };
};
const runtimePath = "/actions/runtime";
const searchPath = "/events/select89/events-single/search";
const profile = "events-single";
const selectID = "select89-events-single";

async function prepare(page: Page, url: string) {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => recordConsoleError(message, errors));
  await page.addInitScript(() => {
    const audit = { completions: [] as Completion[] };
    (window as unknown as AuditWindow).emptyAckAudit = audit;
    document.addEventListener("antgo:event-complete", (event) => {
      const detail = (event as CustomEvent<{ request: string; sequence: number }>).detail;
      audit.completions.push({ ...detail, at: performance.now() });
    });
  });
  const response = await page.goto(url);
  expect(response?.status()).toBe(200);
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
  expect(errors).toEqual([]);
  return errors;
}
function transport(page: Page, pathname: string) {
  const entries: Transport[] = [],
    reads: Promise<void>[] = [],
    byRequest = new Map<object, Transport>();
  page.on("request", (request) => {
    if (request.method() !== "POST" || new URL(request.url()).pathname !== pathname) return;
    const entry: Transport = { envelope: request.postDataJSON(), status: null, failed: false };
    entries.push(entry);
    byRequest.set(request, entry);
  });
  page.on("response", (response) => {
    const entry = byRequest.get(response.request());
    if (!entry) return;
    entry.status = response.status();
    reads.push(
      response.json().then(
        (body) => {
          entry.body = body;
        },
        (error) => {
          entry.bodyError = String(error);
        },
      ),
    );
  });
  page.on("requestfailed", (request) => {
    const entry = byRequest.get(request);
    if (entry) {
      entry.failed = true;
      entry.failure = request.failure()?.errorText ?? "failed";
    }
  });
  return { entries, reads };
}
async function completions(page: Page, request: string) {
  return page.evaluate(
    (request) =>
      (window as unknown as AuditWindow).emptyAckAudit.completions.filter(
        (event) => event.request === request,
      ),
    request,
  );
}
async function installGate(page: Page, pathname: string, ownerID: string) {
  await page.evaluate(
    ({ pathname, ownerID }) => {
      const descriptor = Object.getOwnPropertyDescriptor(Response.prototype, "json");
      if (!descriptor || typeof descriptor.value !== "function")
        throw Error("missing native Response.json descriptor");
      const original = descriptor.value;
      let release!: () => void;
      const barrier = new Promise<void>((resolve) => {
        release = resolve;
      });
      const gate: Gate = {
        captured: false,
        status: null,
        body: null,
        readAt: null,
        releasedAt: null,
        deliveredAt: null,
        restored: false,
        owner: document.getElementById(ownerID),
        descriptor: {
          configurable: descriptor.configurable ?? false,
          enumerable: descriptor.enumerable ?? false,
          writable: descriptor.writable ?? false,
          source: String(original),
        },
        release() {
          if (gate.releasedAt !== null) return;
          gate.releasedAt = performance.now();
          release();
        },
        restore() {
          if (gate.restored) return;
          Object.defineProperty(Response.prototype, "json", descriptor);
          const current = Object.getOwnPropertyDescriptor(Response.prototype, "json");
          if (
            !current ||
            current.value !== original ||
            current.configurable !== descriptor.configurable ||
            current.enumerable !== descriptor.enumerable ||
            current.writable !== descriptor.writable
          )
            throw Error("Response.json descriptor restoration failed");
          gate.restored = true;
        },
      };
      if (!gate.owner) throw Error("missing source owner");
      (window as unknown as AuditWindow).emptyAckAudit.gate = gate;
      Object.defineProperty(Response.prototype, "json", {
        ...descriptor,
        value: function (this: Response, ...args: []) {
          const native = Reflect.apply(original, this, args) as Promise<Ack>;
          if (new URL(this.url).pathname !== pathname || gate.captured) return native;
          return native.then(async (body) => {
            if (gate.captured) return body;
            gate.captured = true;
            gate.status = this.status;
            gate.body = body;
            gate.readAt = performance.now();
            await barrier;
            gate.deliveredAt = performance.now();
            return body;
          });
        },
      });
    },
    { pathname, ownerID },
  );
}
async function gateState(page: Page) {
  return page.evaluate(() => {
    const gate = (window as unknown as AuditWindow).emptyAckAudit.gate;
    if (!gate) return null;
    const { release, restore, owner, ...record } = gate;
    return { ...record, ownerConnected: owner?.isConnected ?? false };
  });
}
async function held(page: Page, ledger: ReturnType<typeof transport>) {
  await expect.poll(async () => (await gateState(page))?.captured).toBe(true);
  const gate = await gateState(page);
  if (!gate?.body) throw Error("missing fully read browser ACK body");
  expect(gate.status).toBe(200);
  expect(gate.body.outcome).toBe("ok");
  for (const key of ["resources", "operations", "fragments"] as const)
    expect(gate.body[key]).toEqual([]);
  expect(gate.readAt).not.toBeNull();
  expect(gate.releasedAt).toBeNull();
  expect(gate.deliveredAt).toBeNull();
  const entry = ledger.entries.find((entry) => entry.envelope.request === gate.body?.request);
  expect(entry).toBeDefined();
  await expect.poll(() => entry?.status).toBe(200);
  await expect.poll(() => entry?.body).toEqual(gate.body);
  expect(entry?.bodyError).toBeUndefined();
  expect(entry?.failed).toBe(false);
  return { gate, entry, request: gate.body.request };
}
async function release(page: Page) {
  await page.evaluate(() => (window as unknown as AuditWindow).emptyAckAudit.gate?.release());
  await expect.poll(async () => (await gateState(page))?.deliveredAt).toEqual(expect.any(Number));
}
async function restore(page: Page) {
  await page.evaluate(() => {
    const gate = (window as unknown as AuditWindow).emptyAckAudit.gate;
    gate?.release();
    gate?.restore();
  });
}
async function runtimeView(page: Page) {
  return page.evaluate(() => {
    const name = document.getElementById("name"),
      mirror = document.getElementById("name-mirror"),
      reply = document.getElementById("server-reply");
    if (
      !(name instanceof HTMLInputElement) ||
      !(mirror instanceof HTMLInputElement) ||
      !(reply instanceof HTMLInputElement)
    )
      throw Error("missing public runtime controls");
    return {
      value: name.value,
      mirror: mirror.value,
      reply: reply.value,
      focus: document.activeElement?.id,
      selection: [name.selectionStart, name.selectionEnd, name.selectionDirection],
      statuses: [...document.querySelectorAll('[role="status"]')].map((node) => node.outerHTML),
      resources: [...document.querySelectorAll<HTMLLinkElement>('link[rel="stylesheet"]')].map(
        (node) => ({ href: node.href, integrity: node.integrity }),
      ),
    };
  });
}
async function selectView(page: Page) {
  return page.evaluate((id) => {
    const root = document.getElementById(`${id}-root`),
      input = document.getElementById(id),
      region = document.getElementById(`${id}-region`);
    if (!root || !(input instanceof HTMLInputElement) || !region)
      throw Error("missing Select Region controls");
    return {
      revision: region.dataset.antgoRevision,
      instance: root.dataset.antgoInstance,
      search: input.value,
      expanded: input.getAttribute("aria-expanded"),
      selected: root.querySelector('[data-antgo-part="select-content"]')?.textContent,
      focus: document.activeElement?.id,
      selection: [input.selectionStart, input.selectionEnd, input.selectionDirection],
      options: [
        ...document.querySelectorAll(".ant-select-dropdown:not([hidden]) .ant-select-item"),
      ].map((node) => ({ text: node.textContent, selected: node.getAttribute("aria-selected") })),
    };
  }, selectID);
}
async function evidence(
  page: Page,
  ledger: ReturnType<typeof transport>,
  extra: Record<string, unknown>,
) {
  const beforeCleanup = await gateState(page);
  await restore(page);
  await Promise.all(ledger.reads);
  const file = test.info().outputPath("empty-ack-evidence.json");
  await writeFile(
    file,
    JSON.stringify(
      {
        ...extra,
        transport: ledger.entries,
        beforeCleanup,
        afterCleanup: await gateState(page),
        completions: await page.evaluate(
          () => (window as unknown as AuditWindow).emptyAckAudit.completions,
        ),
      },
      null,
      2,
    ),
  );
  await test.info().attach("empty-ack-contract", { path: file, contentType: "application/json" });
}

// The real Go response keeps its protocol/build/scope/request/sequence identity;
// only the explicit public result is changed to an empty acknowledgement.
async function emptyRuntimeResponse(page: Page, mutate?: (ack: Ack) => void) {
  const rewritten: { original: Ack; delivered: Ack }[] = [];
  await page.route("**/actions/runtime", async (route) => {
    const response = await route.fetch();
    expect(response.status()).toBe(200);
    const original = (await response.json()) as Ack;
    const delivered: Ack = { ...original, resources: [], operations: [], fragments: [] };
    mutate?.(delivered);
    rewritten.push({ original, delivered });
    await route.fulfill({ response, json: delivered });
  });
  return rewritten;
}

test("empty OK ACK publishes one matching completion and preserves newer local draft focus selection and output", async ({
  page,
}) => {
  const ledger = transport(page, runtimePath),
    rewritten = await emptyRuntimeResponse(page),
    errors = await prepare(page, "/runtime");
  try {
    await installGate(page, runtimePath, "server-action");
    await page.locator("#server-action").dispatchEvent("click");
    const ack = await held(page, ledger);
    await page.locator("#name").fill("new local draft");
    await page
      .locator("#name")
      .evaluate((node) => (node as HTMLInputElement).setSelectionRange(1, 7, "backward"));
    await expect(page.locator("#name-mirror")).toHaveValue("new local draft");
    const before = await runtimeView(page);
    expect(before.focus).toBe("name");
    expect(before.selection).toEqual([1, 7, "backward"]);
    expect(before.reply).toBe("尚未请求");
    await release(page);
    await expect.poll(async () => (await completions(page, ack.request)).length).toBe(1);
    expect(await runtimeView(page)).toEqual(before);
    expect((await completions(page, ack.request))[0]?.sequence).toBe(ack.gate.body?.sequence);
    expect(ack.entry?.failed).toBe(false);
    expect(errors).toEqual([]);
  } finally {
    await evidence(page, ledger, { rewritten, errors });
    await page.unroute("**/actions/runtime");
  }
});

test("a fully read empty ACK from a replaced Select owner cannot publish completion or change the new Region", async ({
  page,
}) => {
  const ledger = transport(page, searchPath),
    errors = await prepare(page, `/audit/select-model-events?profile=${profile}&csp=strict`);
  try {
    await installGate(page, searchPath, `${selectID}-root`);
    await page.locator(`#${selectID}`).fill("a");
    const ack = await held(page, ledger);
    const region = page.locator(`#${selectID}-region`),
      revision = Number(await region.getAttribute("data-antgo-revision"));
    await page.locator(`#${selectID}-refresh`).dispatchEvent("click");
    await expect(region).toHaveAttribute("data-antgo-revision", String(revision + 1));
    expect((await gateState(page))?.ownerConnected).toBe(false);
    const before = await selectView(page);
    await release(page);
    expect(await selectView(page)).toEqual(before);
    // A new real ACK advances the same browser transport after the old body
    // was returned. It also proves the replacement controller still works.
    await page.locator(`#${selectID}`).fill("b");
    await expect.poll(() => ledger.entries.length).toBeGreaterThan(1);
    const fresh = ledger.entries.at(-1);
    if (!fresh || fresh.envelope.request === ack.request)
      throw Error("missing fresh owner request");
    await expect.poll(async () => (await completions(page, fresh.envelope.request)).length).toBe(1);
    await expect(page.locator(`#${selectID}`)).toHaveValue("b");
    expect(await completions(page, ack.request)).toEqual([]);
    expect(
      ack.entry?.failed,
      "the original browser body was fully read before owner replacement",
    ).toBe(false);
    expect(errors).toEqual([]);
  } finally {
    await evidence(page, ledger, { errors });
  }
});

for (const scenario of ["wrong request", "wrong sequence", "error outcome"] as const) {
  test(`an empty ACK with ${scenario} reports the original error and publishes no completion`, async ({
    page,
  }) => {
    const ledger = transport(page, runtimePath),
      rewritten = await emptyRuntimeResponse(page, (ack) => {
        if (scenario === "wrong request") ack.request += "-wrong";
        else if (scenario === "wrong sequence") ack.sequence++;
        else {
          ack.outcome = "error";
          ack.error = "empty-ack contract failure";
        }
      }),
      errors = await prepare(page, "/runtime");
    try {
      await page.locator("#name").fill("keep this draft");
      await page.locator("#server-action").dispatchEvent("click");
      await expect.poll(() => ledger.entries.length).toBe(1);
      const entry = ledger.entries[0];
      if (!entry) throw Error("missing actual request");
      const pattern =
        scenario === "error outcome"
          ? /empty-ack contract failure/
          : /event response identity mismatch/;
      await expect.poll(() => errors.some((error) => pattern.test(error))).toBe(true);
      await Promise.all(ledger.reads);
      expect(entry.status).toBe(200);
      expect(entry.failed).toBe(false);
      expect(entry.bodyError).toBeUndefined();
      expect(await completions(page, entry.envelope.request)).toEqual([]);
      await expect(page.locator("#name")).toHaveValue("keep this draft");
      await expect(page.locator("#name-mirror")).toHaveValue("keep this draft");
      await expect(page.locator("#server-reply")).toHaveValue("尚未请求");
      expect(errors.every((error) => pattern.test(error))).toBe(true);
    } finally {
      await evidence(page, ledger, { scenario, rewritten, errors });
      await page.unroute("**/actions/runtime");
    }
  });
}
