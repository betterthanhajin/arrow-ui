import { expect, test } from "@playwright/test";

test("a dense drag changes the image without per-cell DOM updates", async ({
  page,
}) => {
  await page.goto("/");
  const menu = page.getByRole("button", { name: "Grid" });
  await menu.tap();
  await page.getByRole("slider", { name: "밀도" }).press("End");
  await menu.tap();
  const grid = page.locator(".arrow-field");
  const before = await grid.screenshot();
  // Count writes instead of timing the machine running the test.
  const writes = await grid.evaluate(async (field) => {
    let mutations = 0;
    const observer = new MutationObserver((records) => {
      mutations += records.length;
    });
    observer.observe(field, { attributes: true, subtree: true });
    for (let i = 0; i < 6; i++) {
      field.dispatchEvent(
        new PointerEvent(i ? "pointermove" : "pointerdown", {
          isPrimary: true,
          pointerId: 2,
          clientX: 30 + 55 * i,
          clientY: 210,
          buttons: 1,
          bubbles: true,
        }),
      );
      await new Promise(requestAnimationFrame);
    }
    field.dispatchEvent(
      new PointerEvent("pointerup", { pointerId: 2, bubbles: true }),
    );
    observer.disconnect();
    return mutations;
  });
  expect(writes).toBeLessThan(60);
  expect(await grid.screenshot()).not.toEqual(before);
});

test("a still field stops drawing after the last input", async ({ page }) => {
  const start = new Date("2026-01-01T00:00:00Z");
  await page.clock.install({ time: start });
  await page.goto("/");
  const canvas = page.locator(".arrow-renderer");
  await expect(canvas).toBeVisible({ timeout: 3000 });
  await page.clock.pauseAt(new Date(start.getTime() + 30_000));
  await page.mouse.click(142, 311);
  await page.clock.runFor(2100);
  await canvas.evaluate((element) => {
    const ctx = (element as HTMLCanvasElement).getContext("2d")!;
    const draw = ctx.clearRect.bind(ctx);
    ctx.clearRect = (...args: Parameters<typeof draw>) => {
      element.setAttribute("data-repainted", "");
      draw(...args);
    };
  });
  await page.clock.runFor(250);
  await expect(canvas).not.toHaveAttribute("data-repainted");
  await page.mouse.move(70, 235);
  await page.clock.runFor(32);
  await expect(canvas).toHaveAttribute("data-repainted");
});

// Rasterizing an animated upload once would freeze the first frame.
test("an animated upload keeps playing, then Reset returns to the shared bitmap", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByLabel("Custom").setInputFiles({
    name: "pulse.svg",
    mimeType: "image/svg+xml",
    buffer: Buffer.from(
      '<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20"><circle cx="10" cy="10" r="8" fill="red"><animate attributeName="fill" values="red;blue;red" dur="1s" repeatCount="indefinite"/></circle></svg>',
    ),
  });
  await expect(page.getByRole("button", { name: "Reset" })).toBeVisible();
  const grid = page.locator(".arrow-field");
  const still = await grid.screenshot();
  await expect
    .poll(async () => (await grid.screenshot()).equals(still), {
      timeout: 2500,
    })
    .toBe(false);
  await page.getByRole("button", { name: "Reset" }).click();
  await expect(grid.locator("img")).toHaveCount(1);
  await expect(grid.locator(".arrow-renderer")).toBeVisible();
});
