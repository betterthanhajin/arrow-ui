import { expect, test, type Locator, type Page } from "@playwright/test";

async function center(link: Locator) {
  return link.evaluate((element) => {
    const box = element.getBoundingClientRect();
    return { x: box.left + box.width / 2, y: box.top + box.height / 2 };
  });
}

async function expectDirection(
  page: Page,
  index: number,
  target: { x: number; y: number },
) {
  const img = page.locator("section img").nth(index);
  await expect
    .poll(() =>
      img.evaluate((el, point) => {
        const box = el.parentElement!.getBoundingClientRect();
        const dx = point.x - box.left - box.width / 2;
        const dy = point.y - box.top - box.height / 2;
        const m = new DOMMatrix(getComputedStyle(el).transform);
        return (
          (-m.c * dx - m.d * dy) / (Math.hypot(dx, dy) * Math.hypot(m.c, m.d))
        );
      }, target),
    )
    .toBeGreaterThan(0.99999);
}

test("nearby arrows aim at the closest menu link, distant ones keep tracking", async ({
  page,
}) => {
  await page.goto("/");
  const menu = page.getByRole("navigation", { name: "Arrow Menu" });
  await expect(menu).toBeVisible();
  const projects = menu.getByRole("link", { name: /Projects/ });
  const about = menu.getByRole("link", { name: /About/ });
  await expect(projects).toHaveAttribute(
    "href",
    "https://github.com/betterthanhajin?tab=repositories",
  );
  const left = await center(projects);
  const right = await center(about);
  const pointer = { x: Math.round(left.x), y: Math.round(left.y) - 50 };
  await page.mouse.move(pointer.x, pointer.y);
  await expect(projects).toHaveAttribute("data-near", "");
  // At 400 x 800, row 24 sits near the menu and row 0 is outside its reach.
  await expectDirection(page, 24 * 20 + 8, left);
  await expectDirection(page, 18, pointer);
  await page.mouse.move(right.x, right.y - 50);
  await expect(about).toHaveAttribute("data-near", "");
  await expect(projects).not.toHaveAttribute("data-near");
  await expectDirection(page, 24 * 20 + 11, right);
  await page.mouse.move(50, 280);
  await expect(about).not.toHaveAttribute("data-near");
  await expectDirection(page, 24 * 20 + 11, { x: 50, y: 280 });
});

test("keyboard focus guides the arrows and the menu can be hidden independently", async ({
  page,
}) => {
  await page.goto("/?palette=dusk");
  const grid = page.getByRole("button", { name: "Grid" });
  const projects = page.getByRole("link", { name: /Projects/ });
  const about = page.getByRole("link", { name: /About/ });
  await expect(projects).toBeVisible();
  await grid.focus();
  await page.keyboard.press("Tab");
  await expect(projects).toBeFocused();
  await expectDirection(page, 24 * 20 + 8, await center(projects));
  await page.keyboard.press("Tab");
  await expect(about).toBeFocused();
  await expectDirection(page, 24 * 20 + 11, await center(about));
  const left = await center(projects);
  await page.mouse.move(left.x, left.y - 50);
  await expectDirection(page, 24 * 20 + 8, left);
  await expect(about).not.toHaveAttribute("data-near");
  await grid.tap();
  const toggle = page.getByRole("checkbox", { name: "Arrow Menu" });
  await toggle.uncheck();
  await expect(projects).toHaveCount(0);
  await expect(page.getByRole("radio", { name: "오로라" })).toBeChecked();
  await toggle.check();
  await grid.tap();
  await expect(about).toBeVisible();
});

test("dragging from the grid onto a link keeps drawing without navigating", async ({
  page,
}) => {
  await page.goto("/");
  const link = page.getByRole("link", { name: /Projects/ });
  const point = await center(link);
  await page.mouse.move(point.x, point.y - 150);
  await page.mouse.down();
  await page.mouse.move(point.x, point.y, { steps: 5 });
  await expect(link).toHaveAttribute("data-near", "");
  await expect(page.locator("section canvas")).toBeVisible();
  await page.mouse.up();
  await expect(page.locator("section canvas")).toBeHidden();
  expect(page.context().pages()).toHaveLength(1);
  await expect(page).toHaveURL("/");
});

test("touching near a link only guides, tapping it opens the destination in a new tab", async ({
  page,
}) => {
  await page
    .context()
    .route("https://better.md/**", (route) => route.fulfill({ body: "About" }));
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto("/");
  const about = page.getByRole("link", { name: /About/ });
  await expect(about).toBeInViewport({ ratio: 1 });
  const pos = await center(about);
  await page.touchscreen.tap(pos.x, pos.y - 52);
  await expect(about).toHaveAttribute("data-near", "");
  expect(page.context().pages()).toHaveLength(1);
  await page.setViewportSize({ width: 568, height: 320 });
  await expect(about).toBeInViewport({ ratio: 1 });
  const popup = page.waitForEvent("popup", { timeout: 5000 });
  await about.tap();
  const destination = await popup;
  await expect(destination).toHaveURL("https://better.md/");
  await destination.close();
  await expect(page).toHaveURL("/");
});
