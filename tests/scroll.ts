import type { Page } from "@playwright/test";

// Wait for the browser to deliver native scroll input before advancing the clock.
export async function scrollBy(page: Page, pixels: number) {
  await page.evaluate(
    (amount) =>
      new Promise<void>((resolve) => {
        window.addEventListener("scroll", () => resolve(), { once: true });
        window.scrollBy(0, amount);
      }),
    pixels,
  );
}
