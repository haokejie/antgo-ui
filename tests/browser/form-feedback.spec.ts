import { createRequire } from "node:module";
import path from "node:path";
import { build, expect, type Page, recordConsoleError, test } from "../../tools/web/testing";

for (const fault of ["parent", "holder"] as const)
  test(`invalid feedback ${fault} fails before a ready runtime`, async ({ page }) => {
    const parser = await page.context().newPage();
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    page.on("console", (message) => {
      recordConsoleError(message, errors);
    });
    await page.route("**/components/form?csp=1&fixtures=1", async (route) => {
      const response = await route.fetch();
      const html = await response.text();
      const body = await parser.evaluate(
        ({ html, fault }) => {
          const doc = new DOMParser().parseFromString(html, "text/html");
          if (fault === "parent") {
            const item = doc.querySelector<HTMLElement>("[data-antgo-form-status]");
            if (!item?.dataset.antgoFormStatus) throw Error("missing status");
            item.dataset.antgoFormStatus = JSON.stringify({
              ...JSON.parse(item.dataset.antgoFormStatus),
              parent: "forged-parent",
            });
          } else
            doc
              .getElementById("feedback-name")
              ?.closest("[data-antgo-component=input]")
              ?.querySelector("[data-antgo-part=form-feedback]")
              ?.remove();
          return `<!doctype html>${doc.documentElement.outerHTML}`;
        },
        { html, fault },
      );
      await route.fulfill({ response, body });
    });
    await page.goto("/components/form?csp=1&fixtures=1");
    await expect
      .poll(() => errors.join(" "))
      .toContain(fault === "parent" ? "invalid status parent" : "feedback container missing");
    await expect(page.locator("html")).not.toHaveAttribute("data-antgo-ready", "true");
    await parser.close();
  });

for (const mobile of [false, true])
  test(`${mobile ? "touch" : "desktop"} feedback themes, RTL and decorative semantics remain correct`, {
    tag: mobile ? "@chromium-only" : [],
  }, async ({ browser }) => {
    const context = await browser.newContext({
      viewport: mobile ? { width: 390, height: 844 } : { width: 1440, height: 1000 },
      isMobile: mobile,
      hasTouch: mobile,
      reducedMotion: "reduce",
    });
    const page = await context.newPage();
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    page.on("console", (message) => {
      recordConsoleError(message, errors);
    });
    try {
      await open(page);
      await page.locator("#feedback-name").fill("available");
      await expect(icon(page, "name")).toHaveAttribute("data-antgo-feedback-slot", "success");
      await page.locator("#feedback-warning").fill("a");
      await page.locator("#feedback-custom").fill("a");
      for (const theme of ["default", "dark", "compact"]) {
        await page.locator(`#feedback-${theme}`).click();
        const expected = await icon(page, "name").evaluate((node) => {
          const style = getComputedStyle(node),
            hex = style.getPropertyValue("--ant-color-success").trim().replace("#", "");
          return {
            color: `rgb(${Number.parseInt(hex.slice(0, 2), 16)}, ${Number.parseInt(hex.slice(2, 4), 16)}, ${Number.parseInt(hex.slice(4, 6), 16)})`,
            font: `${Number.parseFloat(style.getPropertyValue("--ant-font-size"))}px`,
          };
        });
        await expect(icon(page, "name")).toHaveCSS("color", expected.color);
        await expect(icon(page, "name")).toHaveCSS("font-size", expected.font);
        await expect(icon(page, "custom")).toHaveCSS("animation-name", "none");
        await page.locator("#feedback-custom").focus();
        await expect
          .poll(() => wrapper(page, "custom").evaluate((node) => getComputedStyle(node).boxShadow))
          .not.toBe("none");
        await page.keyboard.press("Tab");
        await expect(page.locator("#feedback-silent")).toBeFocused();
        await expect(
          wrapper(page, "name").locator("[data-antgo-part=form-feedback]"),
        ).toHaveAttribute("aria-hidden", "true");
        await expect(
          wrapper(page, "name").locator("[data-antgo-part=form-feedback]"),
        ).toHaveAttribute("inert", "");
        const rtl = await wrapper(page, "rtl-input").evaluate((root) => {
          const input = root.querySelector("input")?.getBoundingClientRect(),
            suffix = root.querySelector("[data-antgo-part=input-suffix]")?.getBoundingClientRect();
          if (!input || !suffix) throw Error("RTL parts missing");
          return {
            direction: getComputedStyle(root).direction,
            left: suffix.right <= input.left + 1,
          };
        });
        expect(rtl).toEqual({ direction: "rtl", left: true });
        expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(
          false,
        );
      }
      expect(errors).toEqual([]);
    } finally {
      await context.close();
    }
  });

const wrapper = (page: Page, id: string) =>
  page.locator(`[data-antgo-component=input]:has(> #feedback-${id})`);
const item = (page: Page, id: string) =>
  page.locator(
    `[data-antgo-form-item]:has(> [data-antgo-form-row-owner] > [data-antgo-part=form-control] #feedback-${id})`,
  );
const icon = (page: Page, id: string) =>
  wrapper(page, id).locator(
    ":scope > [data-antgo-part=input-suffix] > [data-antgo-part=form-feedback] > [data-antgo-feedback-slot]:not([hidden])",
  );
async function open(page: Page) {
  await page.goto("/components/form?csp=1&fixtures=1");
  // Avoid building the entire form's accessibility tree while the runtime is still loading.
  await expect(page.locator('html[data-antgo-ready="true"]')).toHaveCount(1);
}

test("feedback glyphs and NoStyle status inheritance are correct before JavaScript", async ({
  browser,
}) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  const page = await context.newPage();
  try {
    await page.goto("/components/form?csp=1&fixtures=1");
    await expect(icon(page, "override")).toHaveAttribute("data-antgo-feedback-slot", "success");
    await expect(wrapper(page, "nested")).toHaveAttribute("data-antgo-field-status", "error");
    await expect(icon(page, "nested")).toHaveAttribute("data-antgo-feedback-slot", "warning");
    await expect(icon(page, "name")).toHaveCount(0);
    const require = createRequire(path.resolve(__dirname, "../../tools/web/package.json"));
    const source = require("@ant-design/icons-svg/lib/asn/CheckCircleFilled").default;
    await expect(icon(page, "override").locator("svg")).toHaveAttribute(
      "viewBox",
      source.icon.attrs.viewBox,
    );
    await expect(icon(page, "override").locator("path")).toHaveAttribute(
      "d",
      source.icon.children[0].attrs.d,
    );
  } finally {
    await context.close();
  }
});

test("async feedback switches validating, error and success without replacing the focused input", async ({
  page,
}) => {
  await open(page);
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  let pending = 0,
    held = false;
  await page.route("**/actions/feedback-check", async (route) => {
    pending++;
    try {
      const response = await route.fetch();
      if (route.request().postDataJSON().data.value.scalar === "taken") {
        held = true;
        await gate;
      }
      await route.fulfill({ response });
    } finally {
      pending--;
    }
  });
  try {
    const original = await page.locator("#feedback-name").elementHandle();
    await page.locator("#feedback-name").fill("taken");
    await page.locator("#feedback-name").evaluate((input) => {
      if (input instanceof HTMLInputElement) input.setSelectionRange(1, 3);
    });
    await expect.poll(() => held).toBe(true);
    await expect(icon(page, "name")).toHaveAttribute("data-antgo-feedback-slot", "validating");
    await expect(icon(page, "name").locator("[data-antgo-icon-spin]")).toHaveCSS(
      "animation-name",
      "loadingCircle",
    );
    release();
    await expect.poll(() => pending).toBe(0);
    await expect(icon(page, "name")).toHaveAttribute("data-antgo-feedback-slot", "error");
    await expect(item(page, "name").getByRole("alert")).toHaveText("名称已被使用");
    await expect(page.locator("#feedback-name")).toBeFocused();
    expect(await original?.evaluate((node) => node.isConnected)).toBe(true);
    expect(
      await page
        .locator("#feedback-name")
        .evaluate((input) =>
          input instanceof HTMLInputElement ? [input.selectionStart, input.selectionEnd] : null,
        ),
    ).toEqual([1, 3]);
    await expect(wrapper(page, "name").locator("[data-antgo-part=input-clear-icon]")).toBeVisible();
    await expect(wrapper(page, "name").locator("[data-antgo-part=input-suffix]")).toContainText(
      "名称",
    );
    await page.locator("#feedback-name").fill("available");
    await expect(icon(page, "name")).toHaveAttribute("data-antgo-feedback-slot", "success");
    await expect(item(page, "name").getByRole("alert")).toBeHidden();
  } finally {
    release();
    await expect.poll(() => pending).toBe(0);
    await page.unrouteAll({ behavior: "wait" });
  }
});

test("Form and Item icon maps, live text and explicit suppression retain distinct semantics", async ({
  page,
}) => {
  await open(page);
  await page.locator("#feedback-warning").fill("a");
  await expect(icon(page, "warning")).toHaveAttribute("data-antgo-feedback-slot", "warning");
  await expect(icon(page, "warning")).toHaveText("警告 1");
  await page.locator("#feedback-custom").fill("a");
  await expect(icon(page, "custom")).toHaveText("E1 至少三个字符");
  await expect(item(page, "custom").getByRole("alert")).toHaveText("至少三个字符");
  await page.locator("#feedback-submit").click();
  await expect(item(page, "silent").getByRole("alert")).toHaveText("此项必填");
  await expect(wrapper(page, "silent")).toHaveAttribute("data-antgo-has-feedback", "true");
  await expect(icon(page, "silent")).toHaveCount(0);
  await expect(icon(page, "override")).toHaveAttribute("data-antgo-feedback-slot", "success");
  await expect(item(page, "override").getByRole("alert")).toHaveText("仍然必填");
  await expect(page.locator("#feedback-override")).toHaveAttribute("aria-invalid", "true");
  await expect(wrapper(page, "nested")).toHaveAttribute("data-antgo-field-status", "error");
  await expect(icon(page, "nested")).toHaveAttribute("data-antgo-feedback-slot", "warning");
  await page.locator("#feedback-reset").click();
  await expect(icon(page, "name")).toHaveCount(0);
  await expect(icon(page, "custom")).toHaveCount(0);
  await expect(icon(page, "override")).toHaveAttribute("data-antgo-feedback-slot", "success");
  await expect(item(page, "custom").getByRole("alert")).toBeHidden();
});

test("validated but untouched success depends on hasFeedback and server errors paint feedback", async ({
  page,
}) => {
  await open(page);
  await page.locator("#feedback-empty-errors").click();
  await expect(icon(page, "name")).toHaveCount(0);
  await page.locator("#feedback-validated").click();
  await expect(icon(page, "name")).toHaveAttribute("data-antgo-feedback-slot", "success");
  await page.locator("#feedback-server-error").click();
  await expect(icon(page, "name")).toHaveAttribute("data-antgo-feedback-slot", "error");
  await expect(item(page, "name").getByRole("alert")).toHaveText("服务端字段错误");
  await page.locator("#feedback-update").fill("off");
  await expect(wrapper(page, "name")).toHaveAttribute("data-antgo-has-feedback", "false");
  await expect(icon(page, "name")).toHaveCount(0);
  await page.locator("#feedback-validated").click();
  await expect(item(page, "name")).toHaveAttribute("data-antgo-status", "");
});

test("explicit empty validateStatus overrides automatic status without suppressing real errors", async ({
  page,
}) => {
  await open(page);
  await page.locator("#feedback-form").evaluate(async (form) => {
    const item = form.querySelector<HTMLElement>("[data-antgo-form-item]:has(#feedback-name)");
    const script = document.querySelector<HTMLScriptElement>("script[type=module][src]");
    if (!item?.dataset.antgoFormStatus || !script?.src) throw Error("status missing");
    const runtime = await import(script.src);
    runtime.destroy(form);
    item.dataset.antgoFormStatus = JSON.stringify({
      ...JSON.parse(item.dataset.antgoFormStatus),
      status: "",
    });
    await runtime.mount(form);
  });
  await page.locator("#feedback-server-error").click();
  await expect(item(page, "name").getByRole("alert")).toHaveText("服务端字段错误");
  await expect(wrapper(page, "name")).toHaveAttribute("data-antgo-field-status", "");
  await expect(icon(page, "name")).toHaveCount(0);
});

test("a failed feedback Region mount restores current messages, icon and working input", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("console", (message) => {
    recordConsoleError(message, errors);
  });
  await open(page);
  await page.locator("#feedback-server-error").click();
  await page.evaluate(() => {
    const original = EventTarget.prototype.addEventListener;
    let once = false;
    EventTarget.prototype.addEventListener = function (
      ...args: Parameters<EventTarget["addEventListener"]>
    ) {
      if (
        !once &&
        this instanceof HTMLInputElement &&
        this.id === "feedback-name" &&
        args[0] === "input"
      ) {
        once = true;
        throw Error("injected feedback failure");
      }
      return original.apply(this, args);
    };
  });
  await page.locator("#feedback-update").fill("replace");
  await expect.poll(() => errors.join(" ")).toContain("injected feedback failure");
  await expect(icon(page, "name")).toHaveAttribute("data-antgo-feedback-slot", "error");
  await expect(item(page, "name").getByRole("alert")).toHaveText("服务端字段错误");
  await page.locator("#feedback-name").fill("available");
  await expect(icon(page, "name")).toHaveAttribute("data-antgo-feedback-slot", "success");
});

test("reset cancels pending validation and feedback cannot return from an obsolete response", async ({
  page,
}) => {
  await open(page);
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  let pending = 0,
    held = false;
  await page.route("**/actions/feedback-check", async (route) => {
    pending++;
    try {
      const response = await route.fetch();
      held = true;
      await gate;
      await route.fulfill({ response });
    } finally {
      pending--;
    }
  });
  try {
    await page.locator("#feedback-name").fill("taken");
    await expect.poll(() => held).toBe(true);
    await expect(icon(page, "name")).toHaveAttribute("data-antgo-feedback-slot", "validating");
    await page.locator("#feedback-reset").click();
    release();
    await expect.poll(() => pending).toBe(0);
    await expect(icon(page, "name")).toHaveCount(0);
    await expect(item(page, "name").getByRole("alert")).toBeHidden();
  } finally {
    release();
    await expect.poll(() => pending).toBe(0);
    await page.unrouteAll({ behavior: "wait" });
  }
});

test("a failed Go transport reports failure and never paints successful validation", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("console", (message) => {
    recordConsoleError(message, errors);
  });
  await open(page);
  await page.route("**/actions/feedback-check", (route) =>
    route.fulfill({ status: 503, body: "injected transport failure" }),
  );
  await page.locator("#feedback-name").fill("available");
  await expect.poll(() => errors.join(" ")).toContain("503");
  await expect(icon(page, "name")).toHaveCount(0);
  await expect(item(page, "name")).not.toHaveAttribute("data-antgo-status", "success");
  await expect(item(page, "name").getByRole("alert")).toBeHidden();
  await page.unrouteAll({ behavior: "wait" });
  await page.locator("#feedback-name").fill("recovered");
  await expect(icon(page, "name")).toHaveAttribute("data-antgo-feedback-slot", "success");
});

for (const fail of [false, true])
  test(`pending validation resumes after a ${fail ? "failed" : "successful"} Region replacement`, async ({
    page,
  }) => {
    await open(page);
    let release!: () => void;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    let requests = 0,
      pending = 0;
    await page.route("**/actions/feedback-check", async (route) => {
      pending++;
      const index = ++requests;
      try {
        const response = await route.fetch();
        if (index === 1) await gate;
        await route.fulfill({ response });
      } finally {
        pending--;
      }
    });
    try {
      await page.locator("#feedback-name").fill("taken");
      await expect.poll(() => requests).toBe(1);
      await expect(icon(page, "name")).toHaveAttribute("data-antgo-feedback-slot", "validating");
      if (fail)
        await page.evaluate(() => {
          const original = EventTarget.prototype.addEventListener;
          let once = false;
          EventTarget.prototype.addEventListener = function (
            ...args: Parameters<EventTarget["addEventListener"]>
          ) {
            if (
              !once &&
              this instanceof HTMLInputElement &&
              this.id === "feedback-name" &&
              args[0] === "input"
            ) {
              once = true;
              throw Error("pending feedback failure");
            }
            return original.apply(this, args);
          };
        });
      await page.locator("#feedback-update").fill("replace");
      await expect.poll(() => requests).toBeGreaterThan(1);
      await expect(icon(page, "name")).toHaveAttribute("data-antgo-feedback-slot", "error");
      await expect(item(page, "name").getByRole("alert")).toHaveText("名称已被使用");
      release();
      await expect.poll(() => pending).toBe(0);
      await expect(icon(page, "name")).toHaveAttribute("data-antgo-feedback-slot", "error");
    } finally {
      release();
      await expect.poll(() => pending).toBe(0);
      await page.unrouteAll({ behavior: "wait" });
    }
  });

test("feedback status and icon choices agree with pinned Ant Design including NoStyle and validated metadata", async ({
  page,
}) => {
  const bundle = await build({
    stdin: {
      resolveDir: path.resolve(__dirname, "../../tools/web"),
      loader: "js",
      contents: `
 import React from 'react';import{createRoot}from'react-dom/client';import{flushSync}from'react-dom';import Form from 'antd/es/form';import Input from 'antd/es/input';
 export function probe(){let form;function App(){[form]=Form.useForm();return React.createElement(Form,{form},
  ...['success','warning','error','validating',''].map((status,index)=>React.createElement(Form.Item,{key:index,validateStatus:status,hasFeedback:true},React.createElement(Input,{id:'native-'+index}))),
  React.createElement(Form.Item,{hasFeedback:true,validateStatus:'warning'},React.createElement(Form.Item,{noStyle:true,name:'nested',validateStatus:'error'},React.createElement(Input,{id:'native-nested'}))),
  React.createElement(Form.Item,{name:'validated',hasFeedback:true},React.createElement(Input,{id:'native-validated'})),
  React.createElement(Form.Item,{name:'plain'},React.createElement(Input,{id:'native-plain'})),
  React.createElement(Form.Item,{hasFeedback:{icons:()=>({error:false})},validateStatus:'error'},React.createElement(Input,{id:'native-hidden'}))
 )}const container=document.createElement('div');document.body.append(container);const root=createRoot(container);flushSync(()=>root.render(React.createElement(App)));
 flushSync(()=>form.setFields([{name:'validated',errors:[],touched:false,validating:false},{name:'plain',errors:[],touched:false,validating:false}]));
 const read=id=>{const input=document.getElementById(id),wrap=input.closest('.ant-input-affix-wrapper')??input;const icon=wrap.querySelector('.ant-form-item-feedback-icon');return {status:['success','warning','error','validating'].find(status=>wrap.classList.contains('ant-input-status-'+status))??'',icon:icon?['success','warning','error','validating'].find(status=>icon.classList.contains('ant-form-item-feedback-icon-'+status)):'',paths:[...wrap.querySelectorAll('.ant-form-item-feedback-icon path')].map(path=>path.getAttribute('d')),color:icon?getComputedStyle(icon).color:null,font:icon?getComputedStyle(icon).fontSize:null}}
 const result=Object.fromEntries(['0','1','2','3','4','nested','validated','plain','hidden'].map(id=>[id,read('native-'+id)]));root.unmount();container.remove();return result;}
 `,
    },
    bundle: true,
    write: false,
    format: "iife",
    globalName: "feedbackOracle",
    platform: "browser",
  });
  await page.goto("about:blank");
  await page.addScriptTag({ content: bundle.outputFiles[0]?.text ?? "" });
  const native = await page.evaluate(() =>
    (
      globalThis as unknown as {
        feedbackOracle: {
          probe(): Record<
            string,
            {
              status: string;
              icon: string;
              paths: string[];
              color: string | null;
              font: string | null;
            }
          >;
        };
      }
    ).feedbackOracle.probe(),
  );
  expect(native.nested).toMatchObject({ status: "error", icon: "warning" });
  expect(native.validated).toMatchObject({ status: "success", icon: "success" });
  expect(native.plain).toMatchObject({ status: "", icon: "" });
  expect(native.hidden.icon).toBe("");
  await open(page);
  const ours = await icon(page, "override").evaluate((icon) => ({
    paths: [...icon.querySelectorAll("path")].map((path) => path.getAttribute("d")),
    color: getComputedStyle(icon).color,
    font: getComputedStyle(icon).fontSize,
  }));
  expect(ours).toEqual({
    paths: native["0"]?.paths,
    color: native["0"]?.color,
    font: native["0"]?.font,
  });
  expect(await wrapper(page, "nested").getAttribute("data-antgo-field-status")).toBe(
    native.nested?.status,
  );
  expect(await icon(page, "nested").getAttribute("data-antgo-feedback-slot")).toBe(
    native.nested?.icon,
  );
});
