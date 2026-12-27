import { test, drawn, expectCount, expectDirection } from "./field";
import { expect, type Page } from "@playwright/test";

const index = 90;

async function center(page: Page) {
  const cell = await drawn(page, index);
  const box = (await page.locator(".arrow-renderer").boundingBox())!;
  return { x: box.x + cell.x, y: box.y + cell.y };
}

async function expectTarget(page: Page, x: number, y: number) {
  const cell = await center(page);
  const distance = Math.hypot(x - cell.x, y - cell.y);
  await expect
    .poll(async () => (await drawn(page, index)).opacity)
    .toBeCloseTo(Math.max(0, 1 - distance / 800), 4);
  if (distance) await expectDirection(page, index, { x, y });
}

test.beforeEach(async ({ page }) => {
  await page.goto("/");
  await expectCount(page, 720);
  await expectTarget(page, 200, 400);
});

test("updates during continuous movement and settles on the latest point", async ({
  page,
}) => {
  const changes = await page
    .locator(".arrow-renderer")
    .evaluate(async (img) => {
      const samples = new Set<number>();
      for (let x = 20; x <= 180; x += 2) {
        const point = { clientX: x, clientY: 150, bubbles: true };
        img.dispatchEvent(
          new PointerEvent("pointermove", {
            ...point,
            pointerType: "mouse",
            isPrimary: true,
          }),
        );
        img.dispatchEvent(new MouseEvent("mousemove", point));
        samples.add(window.arrows[90].opacity);
        await new Promise((resolve) => setTimeout(resolve, 4));
      }
      return samples.size;
    });
  expect(changes).toBeGreaterThan(2);
  await expectTarget(page, 180, 150);
});

test("responds to the first touch and ignores a second finger", async ({
  page,
}) => {
  await page.locator(".arrow-renderer").dispatchEvent("pointerdown", {
    pointerType: "touch",
    isPrimary: true,
    clientX: 110,
    clientY: 282,
  });
  await expectTarget(page, 110, 282);
  await page.locator(".arrow-renderer").dispatchEvent("pointermove", {
    pointerType: "touch",
    isPrimary: true,
    clientX: 310,
    clientY: 282,
  });
  await page.locator(".arrow-renderer").dispatchEvent("pointermove", {
    pointerType: "touch",
    isPrimary: false,
    clientX: 30,
    clientY: 40,
  });
  await expectTarget(page, 310, 282);
});

test("takes the short turn across north", async ({ page }) => {
  const { x, y } = await center(page);
  // WebKit truncates fractional mouse coordinates from the automation driver.
  const above = Math.round(y) - 100;
  const rotation = async () =>
    ((await drawn(page, index)).radians * 180) / Math.PI;
  await page.mouse.move(x - 5, above);
  await expectTarget(page, x - 5, above);
  const left = await rotation();
  await page.mouse.move(x + 5, above);
  for (let i = 0; i < 5; i++) {
    await page.evaluate(() => new Promise(requestAnimationFrame));
    expect(Math.abs(await rotation())).toBeLessThan(4);
  }
  await expectTarget(page, x + 5, above);
  expect(Math.abs((await rotation()) - left)).toBeLessThan(6);
});

test("refreshes the initial center and a stationary target on resize", async ({
  page,
}) => {
  await page.setViewportSize({ width: 800, height: 400 });
  await expectCount(page, 140);
  await expectTarget(page, 400, 200);
  await page.mouse.move(105, 190);
  await expectTarget(page, 105, 190);
  await page.setViewportSize({ width: 400, height: 800 });
  await expectCount(page, 720);
  await expectTarget(page, 105, 190);
});

test("keeps tracking when a wide image replaces the arrows", async ({
  page,
}) => {
  await page.mouse.move(90, 240);
  await expectTarget(page, 90, 240);
  await page.getByLabel("Custom").setInputFiles({
    name: "wide.svg",
    mimeType: "image/svg+xml",
    buffer: Buffer.from(
      '<svg xmlns="http://www.w3.org/2000/svg" width="80" height="40"><rect width="80" height="40" fill="white"/></svg>',
    ),
  });
  await expect.poll(async () => (await drawn(page, index)).height).toBe(10);
  await expectTarget(page, 90, 240);
  await page.touchscreen.tap(300, 150);
  await expectTarget(page, 300, 150);
});

test("a broken upload leaves the last working image in place", async ({
  page,
}) => {
  const picker = page.getByLabel("Custom");
  await picker.setInputFiles({
    name: "working.svg",
    mimeType: "image/svg+xml",
    buffer: Buffer.from(
      '<svg xmlns="http://www.w3.org/2000/svg" width="40" height="20"/>',
    ),
  });
  await expect.poll(async () => (await drawn(page, index)).height).toBe(10);
  const previous = await page.locator("section img").getAttribute("src");
  await picker.setInputFiles({
    name: "broken.png",
    mimeType: "image/png",
    buffer: Buffer.from("invalid image"),
  });
  await expect(page.getByRole("textbox")).toHaveValue(/열 수 없/);
  await expect(page.locator("section img")).toHaveAttribute("src", previous!);
  await page.mouse.move(20, 160);
  await expectTarget(page, 20, 160);
  await picker.setInputFiles("public/arrow-ui.svg");
  await expect(page.getByRole("textbox")).toHaveValue("파일 선택됨");
  await expect.poll(async () => (await drawn(page, index)).height).toBe(20);
  await expectTarget(page, 20, 160);
});

test("keyboard reset clears a failed replacement and keeps tracking", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 });
  const picker = page.getByLabel("Custom");
  const reset = page.getByRole("button", { name: "Reset" });
  const status = page.getByRole("textbox");
  await picker.setInputFiles("public/next.svg");
  await expect(page.locator("section img")).toHaveAttribute("src", /^blob:/);
  await picker.setInputFiles({
    name: "broken.png",
    mimeType: "image/png",
    buffer: Buffer.from("invalid image"),
  });
  await expect(status).toHaveValue(/열 수 없/);
  const fits = await status.evaluate((el) => el.scrollWidth <= el.clientWidth);
  expect(fits).toBe(true);
  await expect(reset).toBeVisible();
  await reset.press("Enter");
  await expect(page.locator("section img")).toHaveAttribute(
    "src",
    "/arrow-ui.svg",
  );
  await expect(status).toHaveValue("");
  await expect(picker).toBeFocused();
  await page.mouse.move(90, 240);
  await expectTarget(page, 90, 240);
});

test("tracks an embedded grid that moved without changing size", async ({
  page,
}) => {
  await page.locator("section").evaluate((section) => {
    section.style.transform = "translateY(55px)";
  });
  await page.mouse.move(115, 200);
  await expectTarget(page, 115, 200);
});
