import { test, drawn, expectCount } from "./field";
import { expect, type Page } from "@playwright/test";

async function expectFullGrid(page: Page, rows: number) {
  // Transparent cells more than 800px from the last touch are skipped.
  // Center the pointer so every cell is visible when measuring the edges.
  await page.locator(".arrow-renderer").hover();
  await expectCount(page, rows * 20);
  const edges = await page.evaluate(() => {
    const canvas = document
      .querySelector(".arrow-renderer")!
      .getBoundingClientRect();
    const first = window.arrows[0],
      last = window.arrows.at(-1)!;
    const halfWidth = (window.arrows[1].x - first.x) / 2;
    const halfHeight = (window.arrows[20].y - first.y) / 2;
    const toolbar = document
      .querySelector(".image-interaction")!
      .getBoundingClientRect();
    return [
      canvas.left + first.x - halfWidth,
      canvas.top + first.y - halfHeight - toolbar.bottom,
      innerWidth - canvas.left - last.x - halfWidth,
      innerHeight - canvas.top - last.y - halfHeight,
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
    .poll(async () => (await drawn(page, -1)).opacity)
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
      '<svg xmlns="http://www.w3.org/2000/svg" width="80" height="40"/>',
    ),
  });
  const last = page.locator("section img").last();
  await expect(last).toHaveAttribute("src", /^blob:/);
  await expect.poll(async () => (await drawn(page, -1)).height).toBe(10);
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
  await expect(arrows).toHaveCount(1);
  await expect(reset).toHaveCount(0);
  await expect(picker).toHaveValue("");
  await expect(page.getByRole("textbox")).toHaveValue("");
  await expectFullGrid(page, 31);
  await picker.setInputFiles("public/next.svg");
  await expect(last).toHaveAttribute("src", /^blob:/);
  await expect(reset).toBeVisible();
});
