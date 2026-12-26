import { expect, test, type Page } from "@playwright/test";

test.beforeEach(async ({ page }) => {
  const start = new Date("2026-01-01T00:00:00Z");
  await page.clock.install({ time: start });
  await page.goto("/");
  await expect(page.locator("section img").first()).not.toHaveCSS(
    "opacity",
    "0"
  );
  await page.clock.pauseAt(new Date(start.getTime() + 30_000));
});

// At 400 x 800 the centers of these two cells are 200 px apart on the same row.
async function sample(page: Page, col: number) {
  return page
    .locator("section img")
    .nth(16 * 20 + col)
    .evaluate((img) => {
      const style = getComputedStyle(img);
      return {
        size: parseFloat(style.scale) || 1,
        shift: parseFloat(style.translate) || 0,
        opacity: Number(style.opacity),
      };
    });
}

test("a tap moves nearby arrows first, then distant arrows, then settles", async ({
  page,
}) => {
  await page.touchscreen.tap(90, 406);
  await page.clock.runFor(96);
  const crest = await sample(page, 5);
  expect(crest.size).toBeGreaterThan(1.15);
  expect(crest.shift).toBeGreaterThan(1);
  expect((await sample(page, 3)).shift).toBeLessThan(-1);
  expect((await sample(page, 15)).size).toBe(1);

  await page.clock.runFor(288);
  expect((await sample(page, 5)).size).toBe(1);
  expect((await sample(page, 15)).size).toBeGreaterThan(1.1);
  await page.clock.runFor(1300);
  const settled = await sample(page, 15);
  expect(settled.size).toBe(1);
  expect(settled.shift).toBe(0);
  expect(settled.opacity).toBeCloseTo(0.725, 3);
});

test("a second click starts a new crest while the first keeps traveling", async ({
  page,
}) => {
  await page.mouse.click(90, 406);
  await page.clock.runFor(288);
  await page.mouse.click(70, 406);
  await page.clock.runFor(96);
  expect((await sample(page, 4)).size).toBeGreaterThan(1.15);
  expect((await sample(page, 15)).size).toBeGreaterThan(1.1);
});

test("reduced motion suppresses ripples but keeps pointer tracking", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.touchscreen.tap(90, 406);
  await page.clock.runFor(96);
  const near = await sample(page, 5);
  expect(near.size).toBe(1);
  expect(near.shift).toBe(0);
  expect(near.opacity).toBeCloseTo(0.975, 3);
});

test("moving or pressing the file status does not launch a wave", async ({
  page,
}) => {
  await page.mouse.move(90, 406);
  await page.clock.runFor(96);
  expect((await sample(page, 5)).size).toBe(1);
  await page.mouse.click(110, 36);
  await page.clock.runFor(576);
  expect((await sample(page, 5)).size).toBe(1);
});
