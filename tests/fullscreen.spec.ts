import { expect, test, type Page } from "@playwright/test";

async function expectFullGrid(page: Page, rows: number) {
  const cells = page.locator("section img");
  await expect(cells).toHaveCount(rows * 20);
  const edges = await page.evaluate(() => {
    const images = document.querySelectorAll("section img");
    const first = images[0].parentElement!.getBoundingClientRect();
    const last =
      images[images.length - 1].parentElement!.getBoundingClientRect();
    const toolbar = document
      .querySelector(".image-interaction")!
      .getBoundingClientRect();
    return [
      first.left,
      first.top - toolbar.bottom,
      innerWidth - last.right,
      innerHeight - last.bottom,
    ];
  });
  for (const gap of edges) expect(Math.abs(gap)).toBeLessThan(1);
}

test("fills the area below the picker in portrait and landscape", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await expectFullGrid(page, 40);
  await page.touchscreen.tap(380, 834);
  await expect
    .poll(() =>
      page
        .locator("section img")
        .last()
        .evaluate((img) => Number(getComputedStyle(img).opacity))
    )
    .toBeGreaterThan(0.99);

  await page.setViewportSize({ width: 390, height: 700 });
  await expectFullGrid(page, 32);
  await page.setViewportSize({ width: 844, height: 390 });
  await expectFullGrid(page, 6);
  await page.setViewportSize({ width: 320, height: 568 });
  await expectFullGrid(page, 31);
  await page.setViewportSize({ width: 1440, height: 900 });
  await expectFullGrid(page, 11);
});

test("a wide custom image keeps its proportions without collapsing the grid", async ({
  page,
}) => {
  await page.goto("/");
  await expectFullGrid(page, 36);
  await page.getByLabel("Custom").setInputFiles({
    name: "wide.svg",
    mimeType: "image/svg+xml",
    buffer: Buffer.from(
      '<svg xmlns="http://www.w3.org/2000/svg" width="80" height="40"/>'
    ),
  });
  const last = page.locator("section img").last();
  await expect(last).toHaveAttribute("src", /^blob:/);
  await expect.poll(() => last.evaluate((img) => img.clientHeight)).toBe(10);
  await expectFullGrid(page, 36);
});

test("Reset restores the arrows on a narrow screen and allows the same file again", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto("/");
  await expectFullGrid(page, 31);
  const picker = page.getByLabel("Custom");
  const reset = page.getByRole("button", { name: "Reset" });
  const last = page.locator("section img").last();
  await expect(reset).toHaveCount(0);
  await picker.setInputFiles("public/next.svg");
  await expect(last).toHaveAttribute("src", /^blob:/);
  await expect(reset).toBeInViewport({ ratio: 1 });
  await expect(page.getByRole("textbox")).toBeInViewport({ ratio: 1 });
  await expectFullGrid(page, 31);

  await reset.tap();
  const arrows = page.locator('section img[src="/arrow-ui.svg"]');
  await expect(arrows).toHaveCount(620);
  await expect(reset).toHaveCount(0);
  await expect(picker).toHaveValue("");
  await expect(page.getByRole("textbox")).toHaveValue("");
  await expectFullGrid(page, 31);
  await picker.setInputFiles("public/next.svg");
  await expect(last).toHaveAttribute("src", /^blob:/);
  await expect(reset).toBeVisible();
});
