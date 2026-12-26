import { expect, test, type Page } from "@playwright/test";

// Inspect actual pixels so a gradient hidden behind the grid cannot pass.
async function colors(page: Page) {
  const png = await page.screenshot({
    clip: { x: 0, y: 72, width: 400, height: 728 },
  });
  return page.evaluate(async (data) => {
    const image = new Image();
    image.src = "data:image/png;base64," + data;
    await image.decode();
    const canvas = document.createElement("canvas");
    canvas.width = image.width;
    canvas.height = image.height;
    const ctx = canvas.getContext("2d")!;
    ctx.drawImage(image, 0, 0);
    const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
    let nearby = 0;
    let distant = 0;
    let total = 0;
    for (let i = 0; i < pixels.length; i += 4) {
      const r = pixels[i],
        g = pixels[i + 1],
        b = pixels[i + 2];
      if (Math.max(r, g, b) - Math.min(r, g, b) < 24) continue;
      total++;
      const x = (i / 4) % canvas.width;
      const y = Math.floor(i / 4 / canvas.width);
      const distance = Math.hypot(x - 200, y - 364);
      if (distance < 100) nearby++;
      if (distance > 175) distant++;
    }
    return { nearby, distant, total };
  }, png.toString("base64"));
}

test.beforeEach(async ({ page }) => {
  const start = new Date("2026-01-01T00:00:00Z");
  await page.clock.install({ time: start });
  await page.goto("/?palette=ocean");
  await expect(page.locator("section img").first()).not.toHaveCSS(
    "opacity",
    "0"
  );
  await page.clock.pauseAt(new Date(start.getTime() + 30_000));
});

test("color follows the expanding crest and fades back to white", async ({
  page,
}) => {
  expect((await colors(page)).total).toBe(0);
  await page.touchscreen.tap(200, 436);
  await page.clock.runFor(160);
  const first = await colors(page);
  expect(first.nearby).toBeGreaterThan(200);
  expect(first.distant).toBe(0);
  await page.clock.runFor(208);
  expect((await colors(page)).distant).toBeGreaterThan(200);
  await page.clock.runFor(1500);
  expect((await colors(page)).total).toBe(0);
});

test("reduced motion keeps the grid monochrome on tap", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.touchscreen.tap(200, 436);
  await page.clock.runFor(160);
  expect((await colors(page)).total).toBe(0);
});
