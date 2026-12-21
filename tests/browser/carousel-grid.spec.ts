import { expect, test } from "../../tools/web/testing";
import { openComponent } from "./component-interaction";

test("Slick groups rows, displays custom arrows, loads each row and navigates a partially filled last slide", async ({
  page,
}) => {
  const health = await openComponent(page, "/components/carousel?fixtures=1&example=carousel-grid");
  const grid = page.locator("#carousel-normal-grid"),
    current = grid.locator(".slick-current:not(.slick-cloned)"),
    previous = grid.locator(".slick-prev"),
    next = grid.locator(".slick-next");
  await expect(grid.locator(".slick-track > .slick-slide")).toHaveCount(3);
  await expect(grid.locator(".slick-dots li")).toHaveCount(3);
  await expect(current.locator(":scope>div")).toHaveCount(2);
  const cells = current.locator("[data-antgo-carousel-child]");
  await expect(cells).toHaveCount(4);
  const positions = await cells.evaluateAll((elements) =>
    elements.map((el) => {
      const { x, y, width } = el.getBoundingClientRect();
      return { x, y, width };
    }),
  );
  expect(positions[0]?.width).toBeCloseTo(
    (await current.evaluate((node) => node.getBoundingClientRect().width)) / 2,
    0,
  );
  expect(positions[0]?.y).toBe(positions[1]?.y);
  expect(positions[2]?.y).toBeGreaterThan(positions[0]?.y ?? Infinity);
  await expect(previous.locator('svg[data-icon="arrow-left"]')).toHaveCount(1);
  await expect(previous).toHaveAttribute("aria-disabled", "true");
  await expect(next.locator('svg[data-icon="arrow-right"]')).toHaveCount(1);
  await expect(next).toHaveAttribute("data-navigation", "forward");
  await expect(next).toHaveAttribute("aria-label", /.+/);
  await next.click();
  await expect(current).toHaveAttribute("data-index", "1");
  await expect(cells).toHaveCount(4);
  await expect(previous).toHaveAttribute("aria-disabled", "false");
  await next.press("Enter");
  await expect(current).toHaveAttribute("data-index", "2");
  await expect(cells).toHaveCount(1);
  await expect(next).toHaveAttribute("aria-disabled", "true");
  await previous.click();
  await expect(current).toHaveAttribute("data-index", "1");
  await health();
});

test("Unslick removes the track, clones, dots and arrows, then restores the input, index and responsive controls", async ({
  page,
}) => {
  const health = await openComponent(page, "/components/carousel?fixtures=1&example=carousel-grid");
  const main = page.locator("#carousel-normal-grid"),
    input = page.locator("#carousel-grid-draft"),
    other = page.locator("#carousel-normal-responsive"),
    current = main.locator(".slick-current:not(.slick-cloned)");
  await input.fill("我的草稿");
  await main.locator(".slick-next").click();
  await expect(current).toHaveAttribute("data-index", "1");
  await expect(other.locator(".slick-cloned")).toHaveCount(2);
  await expect(other.locator(".slick-next")).toHaveCount(0);
  await page.setViewportSize({ width: 750, height: 970 });
  await expect(other.locator('.slick-next svg[data-icon="right"]')).toHaveCount(1);
  await expect(main.locator(".slick-next")).toHaveCount(0);
  for (const width of [390, 520]) {
    await page.setViewportSize({ width, height: 840 });
    for (const [carousel, count] of [
      [main, 9],
      [other, 7],
    ] as const) {
      await expect(carousel.locator(".regular.slider > [data-antgo-carousel-child]")).toHaveCount(
        count,
      );
      await expect(
        carousel.locator(".slick-list,.slick-dots,.slick-arrow,.slick-cloned"),
      ).toHaveCount(0);
      const children = await carousel
        .locator(".regular.slider > [data-antgo-carousel-child]")
        .evaluateAll((nodes) =>
          nodes.map((n) => Number(n.getAttribute("data-antgo-carousel-child"))),
        );
      expect(children).toEqual(Array.from({ length: count }, (_, i) => i));
    }
    await expect(input).toHaveValue("我的草稿");
    await expect(input).toBeVisible();
    await expect(main.locator('[data-antgo-carousel-child="0"]')).toHaveCSS("margin-bottom", "8px");
    await page.setViewportSize({ width: 1300, height: 970 });
    await expect(main.locator('.slick-next svg[data-icon="arrow-right"]')).toHaveCount(1);
    await expect(current).toHaveAttribute("data-index", "1");
    await expect(other.locator(".slick-cloned")).toHaveCount(2);
  }
  await main.locator(".slick-prev").click();
  await expect(input).toHaveValue("我的草稿");
  await expect(page.locator("#carousel-grid-draft")).toHaveCount(1);
  await health();
});

test("A narrow initial viewport starts with the plain original children, then attaches Slick", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 840 });
  const health = await openComponent(page, "/components/carousel?fixtures=1&example=carousel-grid");
  const root = page.locator("#carousel-normal-responsive");
  await expect(root.locator(".regular.slider > div")).toHaveCount(7);
  await page.setViewportSize({ width: 820, height: 950 });
  await expect(root.locator('.slick-next svg[data-icon="right"]')).toHaveCount(1);
  await root.locator(".slick-next").click();
  await expect(root.locator(".slick-current:not(.slick-cloned)")).toHaveAttribute(
    "data-index",
    "1",
  );
  await health();
});

test("Carousel custom paging survives autoplay, an image error and breakpoint changes", async ({
  page,
}) => {
  const epoch = new Date("2030-01-01T00:00:00Z");
  await page.clock.install({ time: epoch });
  await page.clock.pauseAt(new Date(epoch.getTime() + 1000));
  const resize = async (width: number, height: number) => {
    const resized = page.evaluate(
      () =>
        new Promise<number>((resolve) =>
          window.addEventListener("resize", () => resolve(window.innerWidth), { once: true }),
        ),
    );
    await page.setViewportSize({ width, height });
    expect(await resized).toBe(width);
    await page.clock.runFor(300);
  };
  const errors: string[] = [];
  page.on("request", (r) => {
    if (new URL(r.url()).pathname === "/events/carousel/paging/cr-paging/error")
      errors.push(r.method());
  });
  const health = await openComponent(page, "/components/carousel?audit=carousel&profile=paging");
  const root = page.locator("#cr-paging"),
    dots = root.locator('ol.slick-dots[aria-label="轮播分页"]'),
    pages = dots.getByRole("button");
  await page.clock.runFor(200);
  await expect(pages).toHaveCount(4);
  const original = await pages.first().elementHandle();
  // Only the supplied items belong to the paging controller.
  await dots.evaluate((node) => node.append(document.createElement("template")));
  await expect(pages.nth(2)).toHaveAccessibleName("转到第 3 组");
  const error = page.waitForResponse("**/events/carousel/paging/cr-paging/error");
  await root.locator("img").evaluate((n: HTMLImageElement) => {
    n.src = "data:image/png;base64,AA==";
  });
  await resize(750, 900);
  expect((await error).status()).toBe(200);
  await expect(pages).toHaveCount(6);
  await expect(dots.locator(":scope > template:last-child")).toHaveCount(1);
  await page.clock.runFor(1450);
  const active = root.locator(".slick-current:not(.slick-cloned)");
  await expect(active).toHaveAttribute("data-index", "1");
  await pages.nth(4).press("Enter");
  await page.clock.runFor(150);
  await expect(active).toHaveAttribute("data-index", "4");
  await expect(dots.locator("li.slick-active button")).toHaveAccessibleName("转到第 5 组");
  await resize(390, 844);
  await expect(dots).toHaveCount(0);
  await resize(1440, 970);
  await expect(pages).toHaveCount(4);
  expect(await pages.first().evaluate((n, before) => n === before, original)).toBe(true);
  expect(errors).toEqual(["POST"]);
  await health();
});
