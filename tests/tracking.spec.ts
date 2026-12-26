import { expect, test, type Page } from "@playwright/test";

function arrow(page: Page) {
  return page.locator("section img").nth(90);
}

async function center(page: Page) {
  return arrow(page).evaluate((img) => {
    const rect = img.parentElement!.getBoundingClientRect();
    return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
  });
}

async function expectTarget(page: Page, x: number, y: number) {
  const cell = await center(page);
  const distance = Math.hypot(x - cell.x, y - cell.y);
  await expect
    .poll(() =>
      arrow(page).evaluate((img) => Number(getComputedStyle(img).opacity))
    )
    .toBeCloseTo(Math.max(0, 1 - distance / 800), 4);
  if (distance === 0) return;

  // The image initially points up. Its transformed up vector should point at the target.
  await expect
    .poll(() =>
      arrow(page).evaluate(
        (img, { dx, dy }) => {
          const matrix = new DOMMatrix(getComputedStyle(img).transform);
          return -matrix.c * dx - matrix.d * dy;
        },
        { dx: (x - cell.x) / distance, dy: (y - cell.y) / distance }
      )
    )
    .toBeCloseTo(1, 4);
}

test.beforeEach(async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("section img")).toHaveCount(720);
  await expectTarget(page, 200, 400);
});

test("updates during continuous movement and settles on the latest point", async ({
  page,
}) => {
  const changes = await arrow(page).evaluate(async (img) => {
    const samples = new Set<string>();
    for (let x = 20; x <= 180; x += 2) {
      const point = { clientX: x, clientY: 150, bubbles: true };
      img.dispatchEvent(
        new PointerEvent("pointermove", {
          ...point,
          pointerType: "mouse",
          isPrimary: true,
        })
      );
      img.dispatchEvent(new MouseEvent("mousemove", point));
      samples.add(getComputedStyle(img).opacity);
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
  await arrow(page).dispatchEvent("pointerdown", {
    pointerType: "touch",
    isPrimary: true,
    clientX: 110,
    clientY: 282,
  });
  await expectTarget(page, 110, 282);
  await arrow(page).dispatchEvent("pointermove", {
    pointerType: "touch",
    isPrimary: true,
    clientX: 310,
    clientY: 282,
  });
  await arrow(page).dispatchEvent("pointermove", {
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
  const rotation = () =>
    arrow(page).evaluate((img) =>
      Number(img.style.transform.match(/rotate\(([-.\d]+)deg\)/)?.[1])
    );
  await page.mouse.move(x - 5, above);
  await expectTarget(page, x - 5, above);
  const left = await rotation();
  await page.mouse.move(x + 5, above);
  await expectTarget(page, x + 5, above);
  expect(Math.abs((await rotation()) - left)).toBeLessThan(6);
});

test("refreshes the initial center and a stationary target on resize", async ({
  page,
}) => {
  await page.setViewportSize({ width: 800, height: 400 });
  await expect(page.locator("section img")).toHaveCount(140);
  await expectTarget(page, 400, 200);
  await page.mouse.move(105, 190);
  await expectTarget(page, 105, 190);
  await page.setViewportSize({ width: 400, height: 800 });
  await expect(page.locator("section img")).toHaveCount(720);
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
      '<svg xmlns="http://www.w3.org/2000/svg" width="80" height="40"><rect width="80" height="40" fill="white"/></svg>'
    ),
  });
  await expect
    .poll(() => arrow(page).evaluate((img) => img.clientHeight))
    .toBe(10);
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
      '<svg xmlns="http://www.w3.org/2000/svg" width="40" height="20"/>'
    ),
  });
  await expect
    .poll(() => arrow(page).evaluate((img) => img.clientHeight))
    .toBe(10);
  const previous = await arrow(page).getAttribute("src");
  await picker.setInputFiles({
    name: "broken.png",
    mimeType: "image/png",
    buffer: Buffer.from("invalid image"),
  });
  await expect(page.getByRole("textbox")).toHaveValue(/열 수 없/);
  await expect(arrow(page)).toHaveAttribute("src", previous!);
  await page.mouse.move(20, 160);
  await expectTarget(page, 20, 160);
  await picker.setInputFiles("public/arrow-ui.svg");
  await expect(page.getByRole("textbox")).toHaveValue("파일 선택됨");
  await expect
    .poll(() => arrow(page).evaluate((img) => img.clientHeight))
    .toBe(20);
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
  await expect(arrow(page)).toHaveAttribute("src", /^blob:/);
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
  await expect(arrow(page)).toHaveAttribute("src", "/arrow-ui.svg");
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
