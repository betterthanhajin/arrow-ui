import { expect, test, type Page } from "@playwright/test";

async function arrowScale(page: Page) {
  return page
    .locator("section img")
    .first()
    .evaluate((img) => {
      const matrix = new DOMMatrix(getComputedStyle(img).transform);
      return Math.hypot(matrix.a, matrix.b);
    });
}

test("all four palette choices stay in view on a small phone in either orientation", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto("/?palette=sunset");
  await page.getByRole("button", { name: /Grid/ }).tap();
  const options = page.getByRole("radio");
  await expect(options).toHaveCount(4);
  for (const [width, height] of [
    [320, 568],
    [568, 320],
    [640, 320],
  ]) {
    await page.setViewportSize({ width, height });
    await expect(options.first()).toBeInViewport({ ratio: 1 });
    await expect(options.last()).toBeInViewport({ ratio: 1 });
    await expect(
      page.getByRole("button", { name: "코드 보기" }),
    ).toBeInViewport({ ratio: 1 });
    await expect(page.getByRole("radio", { name: "노을" })).toBeChecked();
  }
});

test("size changes independently of density and survives closing the controls", async ({
  page,
}) => {
  await page.goto("/");
  const toggle = page.getByRole("button", { name: /Grid/ });
  const size = page.getByRole("slider", { name: "크기" });
  const density = page.getByRole("slider", { name: "밀도" });
  const arrows = page.locator("section img");
  await expect(arrows).toHaveCount(720);
  await expect(toggle).toHaveAttribute("aria-expanded", "false");
  await toggle.tap();
  await expect(size).toHaveValue("100");
  await expect(density).toHaveValue("20");

  await size.press("Home");
  await expect.poll(() => arrowScale(page)).toBeCloseTo(0.4, 2);
  await expect(arrows).toHaveCount(720);
  await density.press("ArrowLeft");
  await expect(density).toHaveValue("18");
  await expect(arrows).toHaveCount(18 * 33);
  await expect.poll(() => arrowScale(page)).toBeCloseTo(0.4, 2);

  await density.press("Escape");
  await expect(toggle).toBeFocused();
  await expect(size).toBeHidden();
  await toggle.press("Enter");
  await expect(size).toHaveValue("40");
  await expect(density).toHaveValue("18");
  await page.touchscreen.tap(200, 550);
  await expect(size).toBeHidden();
  await expect(arrows).toHaveCount(18 * 33);
  await expect.poll(() => arrowScale(page)).toBeCloseTo(0.4, 2);
});

test("grid defaults and image Reset work independently across rotation", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto("/?palette=ocean");
  const toggle = page.getByRole("button", { name: /Grid/ });
  const size = page.getByRole("slider", { name: "크기" });
  const density = page.getByRole("slider", { name: "밀도" });
  const arrows = page.locator("section img");
  await expect(arrows).toHaveCount(620);
  await toggle.tap();
  await expect(size).toBeInViewport({ ratio: 1 });
  await expect(density).toBeInViewport({ ratio: 1 });
  await size.press("End");
  await density.press("Home");
  await expect(arrows).toHaveCount(8 * 12);
  await toggle.tap();
  await page.getByLabel("Custom").setInputFiles("public/arrow-ui.svg");
  await expect(arrows.last()).toHaveAttribute("src", /^blob:/);
  await expect.poll(() => arrowScale(page)).toBeCloseTo(1.4, 2);
  await page.setViewportSize({ width: 844, height: 390 });
  await expect(arrows).toHaveCount(8 * 2);
  await toggle.tap();
  await density.press("End");
  await expect(arrows).toHaveCount(32 * 10);
  await page.getByRole("button", { name: "기본값" }).tap();
  await expect(arrows).toHaveCount(20 * 6);
  await expect(arrows.last()).toHaveAttribute("src", /^blob:/);
  await expect(size).toHaveValue("100");
  await expect(density).toHaveValue("20");
  await density.press("ArrowLeft");
  await page.getByRole("button", { name: "Reset" }).tap();
  await expect(arrows.last()).toHaveAttribute("src", "/arrow-ui.svg");
  await expect(arrows).toHaveCount(18 * 5);
  await toggle.tap();
  await expect(page.getByRole("radio", { name: "바다" })).toBeChecked();
});
