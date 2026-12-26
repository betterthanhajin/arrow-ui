const SPACING = 6;
const MAX_POINTS = 256;
const RADIUS = 44;

interface Point {
  x: number;
  y: number;
  hue: number;
}

export function createRainbowTrail(canvas: HTMLCanvasElement, lifetime: number) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  let pen: (Point & { id: number }) | undefined;
  let points: (Point & { time: number })[] = [];

  function begin(event: PointerEvent, hue: number) {
    pen = { id: event.pointerId, x: event.clientX, y: event.clientY, hue };
  }

  function end(event: PointerEvent) {
    if (event.pointerId === pen?.id) pen = undefined;
  }

  function clear() {
    pen = undefined;
    points = [];
    canvas.hidden = true;
  }

  function move(event: PointerEvent) {
    if (!pen || event.pointerId !== pen.id) return;
    if (!(event.buttons & 1)) return end(event);
    const dx = event.clientX - pen.x;
    const dy = event.clientY - pen.y;
    const distance = Math.hypot(dx, dy);
    if (distance < 3) return;

    // Change hue with distance, so slow and fast strokes have the same colors.
    const time = performance.now();
    const steps = Math.min(MAX_POINTS, Math.ceil(distance / SPACING));
    for (let i = 1; i <= steps; i++) {
      const t = i / steps;
      points.push({
        x: pen.x + dx * t,
        y: pen.y + dy * t,
        hue: (pen.hue + distance * t) % 360,
        time,
      });
    }
    if (points.length > MAX_POINTS) points.splice(0, points.length - MAX_POINTS);
    pen.x += dx;
    pen.y += dy;
    pen.hue = (pen.hue + distance) % 360;
  }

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
    for (const { x, y, hue, time } of points) {
      const fade = 1 - Math.max(0, now - time) / lifetime;
      const brush = ctx.createRadialGradient(x, y, 0, x, y, RADIUS);
      brush.addColorStop(0, `hsl(${hue} 60% 37%)`);
      brush.addColorStop(1, `hsl(${hue} 60% 37% / 0)`);
      ctx.globalAlpha = 0.72 * fade * fade;
      ctx.fillStyle = brush;
      ctx.fillRect(x - RADIUS, y - RADIUS, RADIUS * 2, RADIUS * 2);
    }
    return true;
  };

  return { begin, move, end, clear, draw };
}
