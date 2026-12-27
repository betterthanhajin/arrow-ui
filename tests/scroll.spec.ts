import { expect, test, type Page } from "@playwright/test";
import { scrollBy } from "./scroll";

async function ready(page: Page, url = "/?scroll=1&palette=ocean") {
  await page.goto(url);
  await expect(page.locator(".arrow-cell img").first()).toHaveAttribute(
    "style",
    /rotate/,
  );
}

async function alignment(page: Page) {
  return page.locator(".arrow-cell img").evaluateAll((images) => {
    const angles = [
      images[0],
      images[Math.floor(images.length / 2)],
      images[images.length - 1],
    ].map((img) => {
      const matrix = new DOMMatrix(getComputedStyle(img).transform);
      return -matrix.d / Math.hypot(matrix.c, matrix.d);
    });
    if (angles.every((n) => n > 0.999)) return "down";
    if (angles.every((n) => n < -0.999)) return "up";
    return "tracking";
  });
}

test("actual page movement turns the arrows both ways, then returns to tracking", async ({
  page,
}) => {
  await ready(page);
  await expect(
    page.getByRole("button", { name: "사용 예시 보기" }),
  ).toBeVisible();
  const projects = page.getByRole("link", { name: /Projects/ });
  await projects.hover();
  await expect(projects).toHaveAttribute("data-near", "");
  await expect.poll(() => alignment(page)).toBe("tracking");
  await page.mouse.wheel(0, 140);
  await expect.poll(() => alignment(page)).toBe("down");
  expect(await projects.getAttribute("data-near")).toBeNull();
  await page.evaluate(() => window.scrollBy(0, -80));
  await expect.poll(() => alignment(page)).toBe("up");
  await expect.poll(() => alignment(page)).toBe("tracking");
  await projects.hover();
  await expect(projects).toHaveAttribute("data-near", "");
});

test("scroll is opt-in, shareable and keeps the selected image, grid and palette", async ({
  page,
}) => {
  await ready(page, "/?palette=dusk&keep=yes#demo");
  const grid = page.getByRole("button", { name: "Grid" });
  const option = page.getByRole("checkbox", { name: "Arrow Scroll" });
  await page.getByLabel("Custom").setInputFiles("public/arrow-ui.svg");
  await grid.tap();
  await expect(option).not.toBeChecked();
  await page.getByRole("slider", { name: "밀도" }).press("ArrowLeft");
  await option.check();
  await expect(page).toHaveURL(/palette=dusk&keep=yes&scroll=1#demo$/);
  await expect(page.getByRole("radio", { name: "오로라" })).toBeChecked();
  await grid.tap();
  const surface = page.locator("[data-arrow-menu]");
  await expect(surface).toHaveCSS("touch-action", /pan-y/);
  await expect(surface.locator("img").first()).toHaveAttribute("src", /^blob:/);
  const example = page.getByRole("region", { name: "React 사용 예시" });
  await expect(example).toContainText("columns={18}");
  await expect(example).toContainText("#ff68bf");
  await expect(example).toContainText("followScroll");
  await grid.tap();
  await option.uncheck();
  await expect(page).toHaveURL("/?palette=dusk&keep=yes#demo");
  await expect(surface).toHaveCSS("touch-action", "pinch-zoom");
  await expect(page.getByRole("slider", { name: "밀도" })).toHaveValue("18");
  await expect(example).toHaveCount(0);
  await expect(surface.locator("img").first()).toHaveAttribute("src", /^blob:/);
});

test("the jump buttons lead to a usable example and back, including on small screens", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await ready(page);
  const down = page.getByRole("button", { name: "사용 예시 보기" });
  await expect(down).toBeInViewport({ ratio: 1 });
  await down.press("Enter");
  const demo = page.getByRole("region", { name: "React 사용 예시" });
  await expect(demo).toBeFocused();
  const top = page.getByRole("button", { name: "맨 위로" });
  await expect(top).toBeInViewport({ ratio: 1 });
  await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(0);
  await expect(
    page.evaluate(() => document.documentElement.scrollWidth),
  ).resolves.toBe(320);
  await top.press("Enter");
  await expect(down).toBeFocused();
  await expect.poll(() => page.evaluate(() => scrollY)).toBe(0);
  await expect(page.getByRole("button", { name: "Grid" })).toBeInViewport({
    ratio: 1,
  });
  await page.setViewportSize({ width: 568, height: 320 });
  await page.getByRole("button", { name: "Grid" }).tap();
  await expect(
    page.getByRole("checkbox", { name: "Arrow Scroll" }),
  ).toBeInViewport({ ratio: 1 });
});

test("scrolling code does not trigger Arrow Scroll and the example exports the setting", async ({
  page,
}) => {
  await ready(page);
  await page.getByRole("button", { name: "Grid" }).tap();
  await page.getByRole("button", { name: "코드 보기" }).tap();
  const dialog = page.getByRole("dialog");
  const field = dialog.getByRole("textbox");
  await expect(field).toHaveValue(/export default ArrowMenu/);
  await field.evaluate((el) => (el.scrollTop = 240));
  await expect
    .poll(() => field.evaluate((el) => el.scrollTop))
    .toBeGreaterThan(0);
  await page.waitForTimeout(175);
  expect(await alignment(page)).toBe("tracking");
  await dialog.getByRole("button", { name: "사용 예시" }).tap();
  await expect(field).toHaveValue(/followScroll/);
  expect(await field.inputValue()).toBe(
    await page.locator("pre code").textContent(),
  );
});

test("reduced motion keeps native scrolling without the directional effect", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await ready(page);
  await page.evaluate(() => window.scrollBy(0, 140));
  await expect
    .poll(() => page.evaluate(() => window.scrollY))
    .toBeGreaterThan(0);
  await page.waitForTimeout(175);
  expect(await alignment(page)).toBe("tracking");
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.evaluate(() => window.scrollTo(0, 0));
  await expect.poll(() => alignment(page)).toBe("up");
  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect.poll(() => alignment(page)).toBe("tracking");
});

// Keep the 180 ms speed reset from firing between frames on a busy browser.
async function prepareSpeedTest(page: Page) {
  const start = new Date("2026-01-01T00:00:00Z");
  await page.clock.install({ time: start });
  await ready(page);
  await page.addStyleTag({
    content: ".arrow-cell img { transition: none !important; }",
  });
  await page.clock.pauseAt(new Date(start.getTime() + 30_000));
}

async function scrollSample(page: Page, delta: number) {
  if (delta) await scrollBy(page, delta);
  await page.clock.runFor(32);
  return page.evaluate(() => {
    const img = document.querySelector<HTMLImageElement>(".arrow-cell img")!;
    const m = new DOMMatrix(getComputedStyle(img).transform);
    return { scale: Math.hypot(m.a, m.b), shift: m.f / img.offsetHeight };
  });
}

test("speed changes travel and size in both directions, without carrying momentum through reversal", async ({
  page,
}) => {
  await prepareSpeedTest(page);
  const slow = await scrollSample(page, 2);
  const fast = await scrollSample(page, 160);
  expect(slow.shift).toBeGreaterThan(0);
  expect(fast.shift).toBeGreaterThan(slow.shift + 0.12);
  expect(fast.scale).toBeGreaterThan(slow.scale + 0.15);
  const reverse = await scrollSample(page, -2);
  expect(reverse.shift).toBeLessThan(0);
  expect(reverse.scale).toBeCloseTo(slow.scale, 2);
  const fastUp = await scrollSample(page, -160);
  expect(fastUp.shift).toBeLessThan(reverse.shift - 0.12);
  expect(fastUp.scale).toBeGreaterThan(reverse.scale + 0.15);
});

test("speed is bounded and settles back to the chosen image scale", async ({
  page,
}) => {
  await prepareSpeedTest(page);
  const grid = page.getByRole("button", { name: "Grid" });
  await grid.tap();
  await page.getByRole("slider", { name: "크기" }).press("Home");
  await grid.tap();
  const max = await scrollSample(page, 10000);
  expect(max.scale).toBeGreaterThan(0.48);
  expect(max.scale).toBeLessThanOrEqual(0.4 * 1.4);
  expect(max.shift).toBeGreaterThan(0.2);
  expect(max.shift).toBeLessThanOrEqual(0.4);
  await page.clock.runFor(180);
  const settled = await scrollSample(page, 0);
  expect(settled.scale).toBeCloseTo(0.4, 2);
  expect(settled.shift).toBeGreaterThan(0);
  await page.clock.runFor(300);
  expect((await scrollSample(page, 0)).shift).toBeCloseTo(0, 2);
});

test("the same distance in less time produces a stronger response", async ({
  page,
}) => {
  await prepareSpeedTest(page);
  let start = 0;
  async function stroke(step: number, interval: number) {
    // Keep real scroll offsets, but supply exact event times so the test is
    // independent of the browser's frame rate and machine load.
    await page.evaluate(
      ({ step, interval, start }) => {
        for (let i = 1; i <= 8; i++) {
          window.scrollBy(0, step);
          const event = new Event("scroll");
          Object.defineProperty(event, "timeStamp", {
            value: start + i * interval,
          });
          document.dispatchEvent(event);
        }
      },
      { step, interval, start },
    );
    start += 8 * interval;
    return scrollSample(page, 0);
  }
  const slow = await stroke(12, 100);
  const fast = await stroke(-12, 10);
  expect(Math.abs(fast.shift)).toBeGreaterThan(slow.shift + 0.15);
  expect(fast.scale).toBeGreaterThan(slow.scale + 0.15);
});
