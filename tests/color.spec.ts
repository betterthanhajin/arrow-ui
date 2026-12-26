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
    let redMinusGreen = 0;
    const columns = new Set<number>();
    const channels = new Set<string>();
    for (let i = 0; i < pixels.length; i += 4) {
      const r = pixels[i],
        g = pixels[i + 1],
        b = pixels[i + 2];
      if (Math.max(r, g, b) - Math.min(r, g, b) < 24) continue;
      total++;
      redMinusGreen += r - g;
      const x = (i / 4) % canvas.width;
      const y = Math.floor(i / 4 / canvas.width);
      if (Math.abs(y - 364) < 12) {
        columns.add(x);
        if (r > g && r > b) channels.add("red");
        if (g > r && g > b) channels.add("green");
        if (b > r && b > g) channels.add("blue");
      }
      const distance = Math.hypot(x - 200, y - 364);
      if (distance < 100) nearby++;
      if (distance > 175) distant++;
    }
    return {
      nearby,
      distant,
      total,
      redMinusGreen,
      coloredColumns: columns.size,
      dominantChannels: channels.size,
    };
  }, png.toString("base64"));
}

async function openGrid(page: Page, url = "/") {
  const start = new Date("2026-01-01T00:00:00Z");
  await page.clock.install({ time: start });
  await page.goto(url);
  const arrow = page.locator("section img").first();
  await expect(arrow).not.toHaveCSS("opacity", "0");
  await arrow.evaluate((img: HTMLImageElement) => img.decode());
  await page.clock.pauseAt(new Date(start.getTime() + 30_000));
}

test("the default demo advances the rainbow on each tap", async ({ page }) => {
  await openGrid(page);
  await page.touchscreen.tap(200, 436);
  await page.clock.runFor(160);
  const first = await colors(page);
  expect(first.total).toBeGreaterThan(200);
  expect(first.redMinusGreen).toBeGreaterThan(0);

  await page.clock.runFor(1500);
  await page.touchscreen.tap(200, 436);
  await page.clock.runFor(160);
  const second = await colors(page);
  expect(second.total).toBeGreaterThan(200);
  expect(second.redMinusGreen).toBeLessThan(0);
});

test("color follows the expanding crest and fades back to white", async ({
  page,
}) => {
  await openGrid(page, "/?palette=ocean");
  expect((await colors(page)).total).toBe(0);
  await page.touchscreen.tap(200, 436);
  await page.clock.runFor(160);
  const first = await colors(page);
  expect(first.nearby).toBeGreaterThan(200);
  expect(first.redMinusGreen).toBeLessThan(0);
  expect(first.distant).toBe(0);
  await page.clock.runFor(208);
  expect((await colors(page)).distant).toBeGreaterThan(200);
  await page.clock.runFor(1500);
  expect((await colors(page)).total).toBe(0);
});

test("reduced motion keeps the grid monochrome on tap", async ({ page }) => {
  await openGrid(page);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.touchscreen.tap(200, 436);
  await page.clock.runFor(160);
  expect((await colors(page)).total).toBe(0);
});

test("a fast drag leaves a continuous rainbow that fades after release", async ({
  page,
}) => {
  await openGrid(page);
  await page.mouse.move(50, 436);
  await page.mouse.down();
  // Hold still until the initial ripple has fully disappeared.
  await page.clock.runFor(1800);
  expect((await colors(page)).total).toBe(0);
  await page.mouse.move(350, 436);
  await page.mouse.up();
  await page.clock.runFor(48);
  const trail = await colors(page);
  expect(trail.coloredColumns).toBeGreaterThanOrEqual(300);
  expect(trail.dominantChannels).toBe(3);
  await page.clock.runFor(600);
  await page.mouse.move(50, 436);
  await page.clock.runFor(48);
  expect((await colors(page)).total).toBe(0);
});

test("only the active finger paints and cancellation ends the stroke", async ({
  page,
}) => {
  await openGrid(page);
  const arrow = page.locator("section img").first();
  const touch = (type: string, x: number, id = 1) =>
    arrow.dispatchEvent(type, {
      pointerType: "touch",
      pointerId: id,
      isPrimary: id === 1,
      buttons: type === "pointercancel" ? 0 : 1,
      clientX: x,
      clientY: 436,
    });
  await touch("pointerdown", 50);
  await page.clock.runFor(1800);
  await touch("pointermove", 350, 2);
  await page.clock.runFor(48);
  expect((await colors(page)).total).toBe(0);
  await touch("pointermove", 350);
  await page.clock.runFor(48);
  expect((await colors(page)).coloredColumns).toBeGreaterThanOrEqual(300);
  await touch("pointercancel", 350);
  await page.clock.runFor(600);
  await touch("pointermove", 50);
  await page.clock.runFor(48);
  expect((await colors(page)).total).toBe(0);
});

test("reduced motion suppresses a drag trail", async ({ page }) => {
  await openGrid(page);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.mouse.move(50, 436);
  await page.mouse.down();
  await page.mouse.move(350, 436);
  await page.clock.runFor(48);
  expect((await colors(page)).total).toBe(0);
  await page.mouse.up();
});

test("a drag from the picker cannot paint the grid", async ({ page }) => {
  await openGrid(page);
  await page.mouse.move(50, 36);
  await page.mouse.down();
  await page.mouse.move(50, 436);
  await page.mouse.move(350, 436);
  await page.mouse.up();
  await page.clock.runFor(48);
  expect((await colors(page)).total).toBe(0);
});

test("a trail stays under the pointer when the grid has moved", async ({
  page,
}) => {
  await openGrid(page);
  await page.locator("section").evaluate((section) => {
    section.style.transform = "translateY(100px)";
  });
  await page.mouse.move(50, 436);
  await page.mouse.down();
  await page.clock.runFor(1800);
  await page.mouse.move(350, 436);
  await page.mouse.up();
  await page.clock.runFor(48);
  expect((await colors(page)).coloredColumns).toBeGreaterThanOrEqual(300);
});
