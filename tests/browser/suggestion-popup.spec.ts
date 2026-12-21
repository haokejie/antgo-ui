import { expect, test } from "../../tools/web/testing";
import { openComponent } from "./component-interaction";

test("AutoComplete wraps the original virtual list, forwards the host and supports custom popup commands", async ({
  page,
}) => {
  const health = await openComponent(
    page,
    "/components/autocomplete?fixtures=1&example=autocomplete-popup",
  );
  const input = page.locator("#autocomplete-normal-popup");
  const declared = await page
    .locator("#autocomplete-normal-popup-root")
    .getAttribute("data-antgo-props");
  expect(JSON.parse(declared ?? "")).toMatchObject({
    popupOverflow: "scroll",
    popupContainer: "autocomplete-local-host",
    popupTemplate: "wrap",
  });
  await input.fill("In");
  const popup = page.locator("#autocomplete-local-host #autocomplete-menu-wrapper");
  await expect(popup).toBeVisible();
  await expect(popup.locator("[data-antgo-select-list]")).toHaveCount(1);
  await popup.getByText("Input 输入框", { exact: true }).click();
  await expect(input).toHaveValue("Input");
  await input.fill("Bu");
  const active = popup.locator(".ant-select-item-option-active");
  await expect(active).toHaveText("Button 按钮");
  await input.press("ArrowDown");
  await expect(active).toHaveText("Input 输入框");
  await input.press("Enter");
  await expect(input).toHaveValue("Input");
  await input.fill("Bu");
  await expect(active).toHaveText("Button 按钮");
  await input.press("Enter");
  await expect(input).toHaveValue("Button");
  await input.fill("Ta");
  await popup.locator("#autocomplete-quick").click();
  await expect(input).toHaveValue("Table");
  await input.press("Escape");
  await page.locator("#autocomplete-normal-replacement").fill("A");
  await expect(page.locator("#autocomplete-empty-popup")).toBeVisible();
  await expect(
    page.locator(
      '[data-antgo-select-popup="autocomplete-normal-replacement-root"] [data-antgo-select-list]',
    ),
  ).toHaveCount(0);
  await health();
});

test("Mentions renders one real Menu, supports selection, custom actions, closing and remount", async ({
  page,
}) => {
  const health = await openComponent(
    page,
    "/components/mentions?fixtures=1&example=mentions-popup",
  );
  const input = page.locator("#mentions-normal-popup"),
    popup = page.locator("#mentions-local-host #mentions-menu-wrapper");
  await input.pressSequentially("@al");
  await expect(popup).toBeVisible();
  await expect(popup.locator('[data-antgo-component="menu"]')).toHaveCount(1);
  await expect(popup.getByText("Bob · 开发", { exact: true })).not.toBeVisible();
  await popup.getByText("Alice · 设计", { exact: true }).click();
  await expect(input).toHaveValue("@alice ");
  await expect(popup).not.toBeVisible();
  await input.pressSequentially("@al");
  await input.press("ArrowDown");
  await input.press("Enter");
  await expect(input).toHaveValue("@alice @allen ");
  await input.pressSequentially("@");
  await popup.locator("#mentions-quick").click();
  await expect(input).toHaveValue("@team ");
  await page.locator("#mentions-normal-replacement").pressSequentially("@");
  await expect(page.locator("#mentions-empty-popup")).toBeVisible();
  await expect(
    page.locator('[data-antgo-mentions-popup="mentions-normal-replacement-root"] ul'),
  ).toHaveCount(0);
  await health();
});
