const SPACING = 6;
const MAX_POINTS = 256;
const RADIUS = 44;
const CYCLE = 360;
const HALF_CYCLE = CYCLE / 2;

export type Palette = readonly [string, string, string];
type Point = { x: number; y: number };
type Ink = { center: string; edge: string };

// Sample the CSS gradient once, reusing the hidden canvas before the first stroke.
function samplePalette(ctx: CanvasRenderingContext2D, colors: Palette) {
  const width = HALF_CYCLE + 1;
  ctx.canvas.width = width;
  ctx.canvas.height = 1;
  const gradient = ctx.createLinearGradient(0.5, 0, HALF_CYCLE + 0.5, 0);
  colors.forEach((color, i) => {
    ctx.fillStyle = color;
    gradient.addColorStop(i / 2, ctx.fillStyle);
  });
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, width, 1);
  const { data } = ctx.getImageData(0, 0, width, 1);
  return Array.from({ length: width }, (_, i) => {
    // Tone down the light on black so the arrows stay visible through the trail.
    const channel = (offset: number) => Math.round(data[4 * i + offset] * 0.65);
    const rgb = `${channel(0)} ${channel(1)} ${channel(2)}`;
    return {
      center: `rgb(${rgb} / ${data[4 * i + 3] / 255})`,
      edge: `rgb(${rgb} / 0)`,
    };
  });
}

export function createDragTrail(
  canvas: HTMLCanvasElement,
  lifetime: number,
  colors: Palette | "rainbow",
) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  let palette: Ink[] | undefined;
  let pen: (Point & { id: number; phase: number }) | undefined;
  let points: (Point & { time: number; ink: Ink })[] = [];

  function begin(event: PointerEvent, phase: number) {
    pen = { id: event.pointerId, x: event.clientX, y: event.clientY, phase };
  }

  function end(event: PointerEvent) {
    if (event.pointerId === pen?.id) pen = undefined;
  }

  function clear() {
    pen = undefined;
    points = [];
    canvas.hidden = true;
  }

  const move = (event: PointerEvent) => {
    if (!pen || event.pointerId !== pen.id) return;
    if (!(event.buttons & 1)) return end(event);
    const dx = event.clientX - pen.x;
    const dy = event.clientY - pen.y;
    const distance = Math.hypot(dx, dy);
    if (distance < 3) return;

    // Traverse the palette forward and back to avoid a seam on long strokes.
    if (colors !== "rainbow") palette ??= samplePalette(ctx, colors);
    const time = performance.now();
    const steps = Math.min(MAX_POINTS, Math.ceil(distance / SPACING));
    for (let i = 1; i <= steps; i++) {
      const t = i / steps;
      const phase = (pen.phase + distance * t) % CYCLE;
      points.push({
        x: pen.x + dx * t,
        y: pen.y + dy * t,
        ink: palette
          ? palette[Math.round(Math.min(phase, CYCLE - phase))]
          : {
              center: `hsl(${phase} 60% 37%)`,
              edge: `hsl(${phase} 60% 37% / 0)`,
            },
        time,
      });
    }
    if (points.length > MAX_POINTS)
      points.splice(0, points.length - MAX_POINTS);
    pen.x += dx;
    pen.y += dy;
    pen.phase = (pen.phase + distance) % CYCLE;
  };

  const draw = (now: number, bounds: DOMRect) => {
    if (!points.length) return false;
    points = points.filter((point) => now - point.time < lifetime);
    canvas.hidden = !points.length;
    if (canvas.hidden) return false;

    // This soft color layer needs only one pixel per 4x4 CSS pixels.
    const width = Math.ceil(bounds.width / 4);
    const height = Math.ceil(bounds.height / 4);
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    // Map all input samples together using the current frame's grid position.
    ctx.setTransform(width / bounds.width, 0, 0, height / bounds.height, 0, 0);
    ctx.clearRect(0, 0, bounds.width, bounds.height);
    ctx.translate(-bounds.left, -bounds.top);
    for (const { x, y, ink, time } of points) {
      const fade = 1 - Math.max(0, now - time) / lifetime;
      const brush = ctx.createRadialGradient(x, y, 0, x, y, RADIUS);
      brush.addColorStop(0, ink.center);
      brush.addColorStop(1, ink.edge);
      ctx.globalAlpha = 0.72 * fade * fade;
      ctx.fillStyle = brush;
      ctx.fillRect(x - RADIUS, y - RADIUS, RADIUS * 2, RADIUS * 2);
    }
    return true;
  };

  return { begin, move, end, clear, draw };
}
