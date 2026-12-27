import { expect, test, type Page } from "@playwright/test";
import { scrollBy } from "./scroll";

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
    let sumY = 0;
    const bandChannels = new Set<string>();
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
      sumY += y;
      const dominant =
        r > g && r > b
          ? "red"
          : g > r && g > b
            ? "green"
            : b > r && b > g
              ? "blue"
              : null;
      if (dominant) bandChannels.add(dominant);
      if (Math.abs(y - 364) < 12) {
        columns.add(x);
        if (dominant) channels.add(dominant);
      }
      const distance = Math.hypot(x - 200, y - 364);
      if (distance < 100) nearby++;
      if (distance > 175) distant++;
    }
    return {
      nearby,
      distant,
      total,
      meanY: sumY / Math.max(1, total),
      bandChannels: bandChannels.size,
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

test("the palette picker changes the next ripple and keeps the current image and grid", async ({
  page,
}) => {
  await openGrid(page);
  await page.getByLabel("Custom").setInputFiles("public/arrow-ui.svg");
  const image = page.locator("section img").first();
  await expect(image).toHaveAttribute("src", /^blob:/);
  const src = await image.getAttribute("src");
  const grid = page.getByRole("button", { name: /Grid/ });
  await grid.tap();
  const picker = page.getByRole("group", { name: "컬러 팔레트" });
  await expect(picker.getByRole("radio", { name: "무지개" })).toBeChecked();
  const size = page.getByRole("slider", { name: "크기" });
  await size.press("End");
  await picker.getByRole("radio", { name: "바다" }).tap();
  await expect(page.locator("section canvas")).toBeHidden();
  await expect(size).toHaveValue("140");
  await expect(image).toHaveAttribute("src", src!);
  await grid.tap();
  await page.clock.runFor(32);
  expect((await colors(page)).total).toBe(0);
  await page.touchscreen.tap(200, 436);
  await page.clock.runFor(160);
  expect((await colors(page)).redMinusGreen).toBeLessThan(0);

  await grid.tap();
  await picker.getByRole("radio", { name: "노을" }).tap();
  await page.getByRole("button", { name: "기본값" }).tap();
  await expect(picker.getByRole("radio", { name: "노을" })).toBeChecked();
  await expect(size).toHaveValue("100");
  await grid.tap();
  await page.clock.runFor(32);
  expect((await colors(page)).total).toBe(0);
  await page.touchscreen.tap(200, 436);
  await page.clock.runFor(160);
  expect((await colors(page)).redMinusGreen).toBeGreaterThan(0);
});

test("palette links and keyboard selection survive reload without losing URL details", async ({
  page,
}) => {
  await page.goto("/?demo=1&palette=dusk#sample");
  const grid = page.getByRole("button", { name: /Grid/ });
  const aurora = page.getByRole("radio", { name: "오로라" });
  const rainbow = page.getByRole("radio", { name: "무지개" });
  await grid.tap();
  await expect(aurora).toBeChecked();
  const historyLength = await page.evaluate(() => history.length);
  await aurora.press("ArrowLeft");
  await expect(rainbow).toBeChecked();
  await expect(page.locator("section canvas")).toHaveCount(1);
  await expect(page).toHaveURL(/\?demo=1&palette=rainbow#sample$/);
  await rainbow.press("Escape");
  await expect(grid).toBeFocused();
  await grid.tap();
  await page.getByRole("radio", { name: "바다" }).tap();
  await expect(page).toHaveURL(/\?demo=1&palette=ocean#sample$/);
  expect(await page.evaluate(() => history.length)).toBe(historyLength);
  await page.reload();
  await grid.tap();
  await expect(page.getByRole("radio", { name: "바다" })).toBeChecked();
  await page.goto("/?palette=unknown");
  await grid.tap();
  await expect(rainbow).toBeChecked();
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

for (const [palette, stops] of [
  ["dusk", [0xff68bf, 0xb16aff, 0x51dfff]],
  ["sunset", [0xfff066, 0xff962e, 0xff5367]],
  ["ocean", [0x32ffeb, 0x387aff, 0xa451ff]],
] as const) {
  test(`${palette} drags follow the three palette colors and fade`, async ({
    page,
  }) => {
    await openGrid(page, "/?palette=" + palette);
    await page.mouse.move(40, 436);
    await page.mouse.down();
    await page.clock.runFor(1800);
    await page.mouse.move(360, 436);
    await page.mouse.up();
    await page.clock.runFor(48);
    await expect(page.locator("section canvas")).toBeVisible();
    expect((await colors(page)).coloredColumns).toBeGreaterThanOrEqual(320);

    // Sample the brush before blending with the black and white arrows.
    const samples = await page.locator("section canvas").evaluate((element) => {
      const canvas = element as HTMLCanvasElement;
      const ctx = canvas.getContext("2d")!;
      return [40, 130, 220, 310].map((x) => {
        const { data } = ctx.getImageData(
          (x * canvas.width) / canvas.clientWidth,
          canvas.height / 2,
          1,
          1,
        );
        return Array.from(data.slice(0, 3));
      });
    });
    const expected = [...stops, stops[1]];
    samples.forEach((sample, i) => {
      const color = expected[i];
      const rgb = [color >> 16, (color >> 8) & 255, color & 255];
      for (let c = 0; c < 3; c++) {
        const delta =
          sample[c] / Math.max(...sample) - rgb[c] / Math.max(...rgb);
        expect(Math.abs(delta)).toBeLessThan(0.18);
      }
    });
    await page.clock.runFor(480);
    expect((await colors(page)).total).toBe(0);
  });
}

test("switching palettes clears an active trail before the next stroke", async ({
  page,
}) => {
  await openGrid(page, "/?palette=sunset");
  await page.mouse.move(50, 436);
  await page.mouse.down();
  await page.mouse.move(350, 436);
  await page.mouse.up();
  await page.clock.runFor(48);
  const canvas = page.locator("section canvas");
  await expect(canvas).toBeVisible();
  const grid = page.getByRole("button", { name: /Grid/ });
  await grid.tap();
  await page.getByRole("radio", { name: "바다" }).tap();
  await grid.tap();
  await page.clock.runFor(32);
  await expect(canvas).toBeHidden();
  expect((await colors(page)).total).toBe(0);
  await page.mouse.move(50, 436);
  await page.mouse.down();
  await page.clock.runFor(1800);
  await page.mouse.move(350, 436);
  await page.mouse.up();
  await page.clock.runFor(48);
  expect((await colors(page)).redMinusGreen).toBeLessThan(0);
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

test("the scroll wave moves through visible rows, reverses and clears", async ({
  page,
}) => {
  await openGrid(page, "/?scroll=1&palette=ocean");
  await scrollBy(page, 48);
  await page.clock.runFor(120);
  const first = await colors(page);
  expect(first.total).toBeGreaterThan(500);
  expect(first.meanY).toBeLessThan(260);
  await page.clock.runFor(160);
  const last = await colors(page);
  expect(last.total).toBeGreaterThan(500);
  expect(last.meanY).toBeGreaterThan(first.meanY + 180);
  expect(last.redMinusGreen).toBeLessThan(0);

  await scrollBy(page, -48);
  await page.clock.runFor(120);
  const lower = await colors(page);
  expect(lower.total).toBeGreaterThan(500);
  expect(lower.meanY).toBeGreaterThan(430);
  await page.clock.runFor(160);
  const upper = await colors(page);
  expect(upper.total).toBeGreaterThan(500);
  expect(upper.meanY).toBeLessThan(lower.meanY - 180);
  await page.clock.runFor(300);
  expect((await colors(page)).total).toBe(0);
});

test("continuous input carries the rainbow scroll wave past the center and starts another pass", async ({
  page,
}) => {
  await openGrid(page, "/?scroll=1");
  for (let i = 0; i < 5; i++) {
    await scrollBy(page, 8);
    await page.clock.runFor(60);
  }
  const band = await colors(page);
  expect(band.meanY).toBeGreaterThan(350);
  expect(band.bandChannels).toBe(3);
  await page.clock.runFor(210);
  await scrollBy(page, 8);
  await page.clock.runFor(125);
  const next = await colors(page);
  expect(next.total).toBeGreaterThan(500);
  expect(next.meanY).toBeLessThan(250);
});

test("a palette switch cancels the scroll wave and the next tap uses the new palette", async ({
  page,
}) => {
  await openGrid(page, "/?scroll=1&palette=sunset");
  await scrollBy(page, 12);
  await page.clock.runFor(190);
  expect((await colors(page)).redMinusGreen).toBeGreaterThan(0);
  const grid = page.getByRole("button", { name: "Grid" });
  await grid.tap();
  await page.getByRole("radio", { name: "오로라" }).tap();
  await grid.tap();
  await page.clock.runFor(32);
  expect((await colors(page)).total).toBe(0);
  await scrollBy(page, 10);
  await page.clock.runFor(140);
  const gradient = () =>
    page
      .locator(".ripple-color")
      .evaluate((el) => getComputedStyle(el, "::before").backgroundImage);
  expect(await gradient()).toContain("rgb(255, 104, 191)");
  await page.touchscreen.tap(200, 340);
  await page.clock.runFor(125);
  const tap = await gradient();
  expect(tap).toContain("circle at 200px");
  expect(tap).toContain("rgb(255, 104, 191)");
  await page.clock.runFor(1300);
  expect((await colors(page)).total).toBe(0);
});

test("reduced motion stops an active scroll wave and prevents new ones", async ({
  page,
}) => {
  await openGrid(page, "/?scroll=1&palette=ocean");
  await scrollBy(page, 24);
  await page.clock.runFor(160);
  expect((await colors(page)).total).toBeGreaterThan(500);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.clock.runFor(48);
  await expect.poll(async () => (await colors(page)).total).toBe(0);
  await scrollBy(page, -24);
  await page.clock.runFor(180);
  expect((await colors(page)).total).toBe(0);
});

test("the scroll wave reaches the visible rows after most of the grid leaves the screen", async ({
  page,
}) => {
  await openGrid(page, "/?scroll=1&palette=ocean");
  await scrollBy(page, 520);
  await page.clock.runFor(205);
  const band = await colors(page);
  expect(band.total).toBeGreaterThan(500);
  expect(band.meanY).toBeLessThan(170);
});
