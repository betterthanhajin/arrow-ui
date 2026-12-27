import { expect, test as base, type Page } from "@playwright/test";

type DrawnArrow = {
  x: number;
  y: number;
  width: number;
  height: number;
  scale: number;
  opacity: number;
  radians: number;
};

declare global {
  interface Window {
    arrows: DrawnArrow[];
  }
}

// Read the actual drawing commands rather than exposing internal component state.
// The local coordinates below are in CSS pixels, even on a Retina display.
export const test = base.extend({
  page: async ({ page }, use) => {
    await page.addInitScript(() => {
      window.arrows = [];
      const proto = CanvasRenderingContext2D.prototype;
      const clear = proto.clearRect;
      let sx = 1,
        sy = 1;
      proto.clearRect = function (...args) {
        if (this.canvas.classList.contains("arrow-renderer")) {
          window.arrows = [];
          sx = this.canvas.width / this.canvas.clientWidth;
          sy = this.canvas.height / this.canvas.clientHeight;
        }
        return clear.apply(this, args);
      };
      proto.drawImage = new Proxy(proto.drawImage, {
        apply(draw, ctx: CanvasRenderingContext2D, args) {
          if (ctx.canvas.classList.contains("arrow-renderer")) {
            const m = ctx.getTransform();
            window.arrows.push({
              x: m.e / sx,
              y: m.f / sy,
              width: args[3],
              height: args[4],
              scale: Math.hypot(m.a / sx, m.b / sy),
              radians: Math.atan2(m.b / sy, m.a / sx),
              opacity: ctx.globalAlpha,
            });
          }
          return Reflect.apply(draw, ctx, args);
        },
      });
    });
    await use(page);
  },
});

export async function drawn(page: Page, index: number) {
  return page.evaluate((i) => window.arrows.at(i)!, index);
}

export async function expectCount(page: Page, count: number) {
  await expect
    .poll(() => page.evaluate(() => window.arrows.length))
    .toBe(count);
}

export async function expectDirection(
  page: Page,
  index: number,
  target: { x: number; y: number },
) {
  await expect
    .poll(() =>
      page.evaluate(
        ({ index, target }) => {
          const arrow = window.arrows[index];
          if (!arrow) return 0;
          const box = document
            .querySelector(".arrow-renderer")!
            .getBoundingClientRect();
          const dx = target.x - box.left - arrow.x;
          const dy = target.y - box.top - arrow.y;
          return (
            (Math.sin(arrow.radians) * dx - Math.cos(arrow.radians) * dy) /
            Math.hypot(dx, dy)
          );
        },
        { index, target },
      ),
    )
    .toBeGreaterThan(0.99999);
}
