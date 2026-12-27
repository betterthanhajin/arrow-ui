"use client";

import { forwardRef, useEffect, useRef, type CSSProperties } from "react";

export type ArrowMenuItem = { label: string; href: string };
export type RippleColors = Palette | "rainbow";

export interface ArrowMenuProps {
  items?: readonly ArrowMenuItem[];
  label?: string;
  newTab?: boolean;
  columns?: number;
  rows?: number | "auto";
  image?: string;
  /** Keep native image playback for animation instead of caching one frame. */
  animatedImage?: boolean;
  imageScale?: number;
  rippleColors?: RippleColors | null;
  /** Track the entire window when using the menu as a full-page background. */
  trackWindow?: boolean;
  /** Follow vertical page or ancestor scrolling, allowing native touch panning. */
  followScroll?: boolean;
  className?: string;
  style?: CSSProperties;
}

const DEFAULT_ARROW =
  "data:image/svg+xml," +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="M12 19V5M6 11l6-6 6 6" fill="none" stroke="white" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  );

export function ArrowMenu({
  items: menuItems,
  label = "Arrow Menu",
  newTab = false,
  columns = 20,
  rows: rowNumber = "auto",
  image = DEFAULT_ARROW,
  animatedImage = /^(?:data:image\/(?:gif|apng)[;,])|\.(?:gif|apng)(?:[?#]|$)/i.test(
    image,
  ),
  imageScale = 1,
  rippleColors = "rainbow",
  trackWindow = false,
  followScroll = false,
  className,
  style,
}: ArrowMenuProps) {
  const colNumber = Math.max(1, Math.floor(columns));
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const liveRef = useRef<HTMLDivElement>(null);
  const sourceRef = useRef<HTMLImageElement>(null);
  const gridRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLElement>(null);
  const colorRef = useRef<HTMLDivElement>(null);
  const trailRef = useRef<HTMLCanvasElement>(null);
  const hue = useRef(0);
  const pointer = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => {
    const grid = gridRef.current;
    const canvas = canvasRef.current;
    const source = sourceRef.current;
    const live = liveRef.current;
    if (!grid || !canvas || !source) return;
    const surface = grid.parentElement!;
    const pointerTarget = trackWindow ? window : surface;
    const menu = menuRef.current;
    const colorLayer = colorRef.current;
    const trail =
      trailRef.current && rippleColors
        ? createDragTrail(trailRef.current, TRAIL_MS, rippleColors)
        : undefined;

    let field: Field | undefined;
    let started = 0;
    let lastPaint = 0;
    let lastDirection = 0;
    let turning = false;
    const duration = followScroll ? 160 : 100;
    const reducedMotion = window.matchMedia(REDUCED_MOTION);
    let ripples: Ripple[] = [];
    let trackingChanged = true;
    let frame: number | null = null;
    let previousBounds: DOMRect | undefined;
    let direction = 0;
    let scrollWave: ScrollWave | undefined;
    let speed = 0;
    let lastScroll = 0;
    let settleTimer: number | undefined;
    let restoreTimer: number | undefined;

    // A code viewer or an adjacent panel should never steer this menu.
    const offsets = new Map<Element, number>();
    if (followScroll) {
      for (let el = surface.parentElement; el; el = el.parentElement) {
        offsets.set(el, scrollPosition(el));
      }
    }

    function settleSpeed() {
      window.clearTimeout(settleTimer);
      speed = 0;
      scheduleDraw();
    }

    function updateSpeed(delta: number, time: number) {
      // Smooth pixels per millisecond over 60 ms, independent of event rate.
      // A new gesture has no preceding timestamp, so use one 60 Hz frame.
      const continuing = Math.sign(delta) === direction && speed > 0;
      const elapsed = continuing ? Math.max(1, time - lastScroll) : 1000 / 60;
      lastScroll = time;
      const blend = 1 - Math.exp(-elapsed / 60);
      const sample = Math.abs(delta) / elapsed / FULL_SCROLL_SPEED;
      speed = Math.min(
        1,
        (continuing ? speed : 0) * (1 - blend) + sample * blend,
      );

      window.clearTimeout(settleTimer);
      settleTimer = window.setTimeout(settleSpeed, 180);
    }

    function clearScrollWave() {
      if (!scrollWave) return;
      scrollWave = undefined;
      colorLayer?.style.removeProperty("--waves");
    }

    function restoreTracking() {
      window.clearTimeout(restoreTimer);
      if (!direction) return;
      settleSpeed();
      clearScrollWave();
      direction = 0;
      scheduleDraw();
    }

    function handleScroll(event: Event) {
      const target =
        event.target === document ? document.scrollingElement : event.target;
      if (!(target instanceof Element) || !target.contains(surface)) return;
      if (followScroll) {
        const position = scrollPosition(target);
        const delta = position - (offsets.get(target) ?? position);
        offsets.set(target, position);
        // In WebKit the cached media query may still have the previous value.
        if (
          delta &&
          (direction || !window.matchMedia(REDUCED_MOTION).matches)
        ) {
          window.clearTimeout(restoreTimer);
          restoreTimer = window.setTimeout(restoreTracking, SCROLL_MS);
          const next = Math.sign(delta);
          const continuing = next === direction;
          if (!direction) {
            cancelEffects();
            menu?.querySelector("a[data-near]")?.removeAttribute("data-near");
          }
          if (colorLayer && rippleColors) {
            // Move the wave with the visible rows without restarting on every tick.
            const start = continuing ? scrollWave?.start : undefined;
            scrollWave = visibleWave(colorLayer, target, start);
          }
          updateSpeed(delta, event.timeStamp);
          direction = next;
        }
      }
      scheduleDraw();
    }

    function motionChanged(event: MediaQueryListEvent) {
      if (!event.matches) return;
      cancelEffects();
      restoreTracking();
      scheduleDraw();
    }

    function cancelEffects() {
      clearScrollWave();
      trail?.clear();
      if (!ripples.length) return;
      ripples = [];
      colorLayer?.style.removeProperty("--waves");
    }

    const updateTracking = (now: number) => {
      const bounds = grid.getBoundingClientRect();
      const resized =
        !field ||
        field.dpr !== window.devicePixelRatio ||
        bounds.width !== previousBounds?.width ||
        bounds.height !== previousBounds.height;
      if (resized) {
        if (previousBounds) cancelEffects();
        field = createField(
          canvas,
          source,
          bounds,
          colNumber,
          rowNumber,
          imageScale,
          live,
        );
      }
      previousBounds = bounds;
      if (!field) return;
      // A speed change alone does not retarget every arrow or restart the turn.
      if (!resized && direction && lastDirection === direction) return;
      lastDirection = direction;
      // Sample the last visible orientation before retargeting. Interpolate
      // the shortest arc, including across the -π / π boundary.
      const animate = !resized && !reducedMotion.matches;
      const elapsed = Math.min(32, Math.max(0, now - lastPaint));
      started = now - (animate ? elapsed : duration);
      const { arrows } = field;
      const x = pointer.current
        ? pointer.current.x - bounds.left
        : trackWindow
          ? window.innerWidth / 2 - bounds.left
          : bounds.width / 2;
      const y = pointer.current
        ? pointer.current.y - bounds.top
        : trackWindow
          ? window.innerHeight / 2 - bounds.top
          : bounds.height / 2;
      if (direction) {
        for (const arrow of arrows) {
          const ratio = arrow.y / (bounds.height || 1);
          const leading = direction > 0 ? ratio : 1 - ratio;
          pointArrow(arrow, direction > 0 ? Math.PI : 0, 0.35 + 0.65 * leading);
        }
        return;
      }

      const target = menu && menuTarget(menu, pointer.current);
      const tx = target ? target.center.x - bounds.left : x;
      const ty = target ? target.center.y - bounds.top : y;
      for (const arrow of arrows) {
        // Fully aim nearby arrows at the link. Blend back to pointer tracking
        // across the outer ring so there is no hard edge in the field.
        const reach = target
          ? Math.max(
              0,
              Math.min(1, (200 - Math.hypot(tx - arrow.x, ty - arrow.y)) / 80),
            )
          : 0;
        const weight = reach * (target?.strength ?? 0);
        const dx = x + (tx - x) * weight - arrow.x;
        const dy = y + (ty - y) * weight - arrow.y;
        const distance = Math.hypot(dx, dy);
        const angle =
          distance > 0 ? Math.atan2(dy, dx) + Math.PI / 2 : arrow.angle;
        pointArrow(arrow, angle, Math.max(0, 1 - distance / FADE_DISTANCE));
      }
    };

    function draw(now: number) {
      frame = null;
      const repaint = trackingChanged || turning || ripples.length > 0;
      if (trackingChanged) {
        trackingChanged = false;
        updateTracking(now);
      }
      if (ripples.length) {
        ripples = ripples.filter((wave) => wave.end > now);
        if (colorLayer) {
          const gradients = ripples.map((wave) => colorWave(wave, now));
          colorLayer.style.setProperty("--waves", gradients.join(","));
        }
      }
      if (repaint) {
        const progress = Math.min(1, Math.max(0, now - started) / duration);
        turning = !!field && progress < 1;
        if (field) paintField(field, progress, direction, speed, ripples, now);
        lastPaint = now;
      }
      if (scrollWave && colorLayer && rippleColors) {
        const progress = Math.max(0, now - scrollWave.start) / SCROLL_MS;
        if (progress >= 1 || scrollWave.height <= 0) {
          clearScrollWave();
        } else {
          colorLayer.style.setProperty(
            "--waves",
            scrollGradient(scrollWave, direction, progress, rippleColors),
          );
        }
      }
      const painting = previousBounds && trail?.draw(now, previousBounds);
      if (turning || ripples.length || painting || scrollWave)
        frame = requestAnimationFrame(draw);
    }

    function scheduleDraw() {
      trackingChanged = true;
      if (frame === null) frame = requestAnimationFrame(draw);
    }

    function track(event: Event) {
      if (!(event instanceof PointerEvent) || !event.isPrimary) return;
      if (event.type === "pointerdown") restoreTracking();
      pointer.current = { x: event.clientX, y: event.clientY };
      if (event.type === "pointermove") trail?.move(event);
      scheduleDraw();
    }

    function focusMenu(event: FocusEvent) {
      if (
        event.target instanceof Element &&
        event.target.matches(":focus-visible")
      ) {
        // The next pointer move takes over without stealing keyboard focus.
        restoreTracking();
        pointer.current = null;
        scheduleDraw();
      }
    }

    const startRipple = (event: PointerEvent) => {
      if (!field || !event.isPrimary || event.button !== 0) return;
      // WebKit can update an existing MediaQueryList after the next pointer event.
      if (window.matchMedia(REDUCED_MOTION).matches) return;
      const bounds = grid.getBoundingClientRect();
      const x = event.clientX - bounds.left;
      const y = event.clientY - bounds.top;
      let colors = rippleColors ?? undefined;
      trail?.begin(event, colors === "rainbow" ? hue.current : 0);
      if (colors === "rainbow") {
        const color = (offset: number) =>
          `hsl(${hue.current + offset} 100% 65%)`;
        colors = [color(0), color(45), color(90)];
        hue.current = (hue.current + 60) % 360;
      }
      if (ripples.length >= MAX_RIPPLES) ripples.shift();
      ripples.push(createRipple(field.arrows, x, y, bounds, colNumber, colors));
      scheduleDraw();
    };

    const observer = new ResizeObserver(scheduleDraw);
    observer.observe(grid);
    function reload() {
      field = undefined;
      scheduleDraw();
    }
    source.addEventListener("load", reload);
    canvas.addEventListener("contextrestored", reload);
    if (menu) {
      observer.observe(menu);
      menu.addEventListener("focusin", focusMenu);
      menu.addEventListener("focusout", scheduleDraw);
    }
    reducedMotion.addEventListener("change", motionChanged);
    grid.addEventListener("pointerdown", startRipple);
    pointerTarget.addEventListener("pointerdown", track);
    pointerTarget.addEventListener("pointermove", track);
    if (trail) {
      window.addEventListener("pointerup", trail.end);
      window.addEventListener("pointercancel", trail.end);
      window.addEventListener("blur", trail.clear);
    }
    window.addEventListener("resize", scheduleDraw);
    window.addEventListener("scroll", handleScroll, true);
    scheduleDraw();

    return () => {
      observer.disconnect();
      window.clearTimeout(restoreTimer);
      window.clearTimeout(settleTimer);
      source.removeEventListener("load", reload);
      canvas.removeEventListener("contextrestored", reload);
      live?.replaceChildren();
      menu?.removeEventListener("focusin", focusMenu);
      menu?.removeEventListener("focusout", scheduleDraw);
      grid.removeEventListener("pointerdown", startRipple);
      reducedMotion.removeEventListener("change", motionChanged);
      cancelEffects();
      pointerTarget.removeEventListener("pointerdown", track);
      pointerTarget.removeEventListener("pointermove", track);
      if (trail) {
        window.removeEventListener("pointerup", trail.end);
        window.removeEventListener("pointercancel", trail.end);
        window.removeEventListener("blur", trail.clear);
      }
      window.removeEventListener("resize", scheduleDraw);
      window.removeEventListener("scroll", handleScroll, true);
      if (frame !== null) cancelAnimationFrame(frame);
    };
  }, [
    colNumber,
    rowNumber,
    image,
    animatedImage,
    imageScale,
    rippleColors,
    menuItems,
    trackWindow,
    followScroll,
  ]);

  return (
    <section
      data-arrow-menu=""
      data-follow-scroll={followScroll || undefined}
      className={className}
      style={style}
    >
      {/* Preserve the literal CSS in server HTML. Never interpolate props here. */}
      <style dangerouslySetInnerHTML={{ __html: styles }} />
      <div ref={gridRef} className="arrow-field">
        <img ref={sourceRef} src={image} alt="" hidden draggable={false} />
        <canvas
          ref={canvasRef}
          className="arrow-renderer"
          aria-hidden="true"
          width={0}
          height={0}
        />
        {animatedImage && <div ref={liveRef} aria-hidden="true" />}
        {rippleColors && (
          <>
            <div ref={colorRef} aria-hidden="true" className="ripple-color" />
            <canvas
              ref={trailRef}
              hidden
              aria-hidden="true"
              className="arrow-trail"
            />
          </>
        )}
      </div>
      {!!menuItems?.length && (
        <Links ref={menuRef} label={label} newTab={newTab} items={menuItems} />
      )}
    </section>
  );
}

export default ArrowMenu;

const REACH = 88;
const FULL_STRENGTH = 40;

const Links = forwardRef<
  HTMLElement,
  { items: readonly ArrowMenuItem[]; newTab: boolean; label: string }
>(function Links({ items, newTab, label }, ref) {
  return (
    <nav ref={ref} aria-label={label} className="arrow-menu">
      {items.map(({ label, href }) => (
        <a
          key={href}
          href={href}
          tabIndex={0}
          target={newTab ? "_blank" : "_self"}
          rel={newTab ? "noopener noreferrer" : undefined}
        >
          {label}
          {newTab && (
            <span className="arrow-menu-hint"> (opens in a new tab)</span>
          )}
          <svg
            width="20"
            height="20"
            viewBox="0 0 20 20"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            aria-hidden="true"
          >
            <path d="M4 16 16 4M5 4h11v11" />
          </svg>
        </a>
      ))}
    </nav>
  );
});

// Measure only the links, once per tracking frame. Measuring from their edges
// gives the same reach to a short label and a long one.
function menuTarget(menu: HTMLElement, pointer: Point | null) {
  const links = menu.querySelectorAll("a");
  const focused = pointer ? null : menu.querySelector("a:focus-visible");
  let nearest: HTMLAnchorElement | undefined;
  let center: Point | undefined;
  let distance = REACH;

  links.forEach((link) => {
    if (!pointer && link !== focused) return;
    const box = link.getBoundingClientRect();
    const gap = pointer
      ? Math.hypot(
          Math.max(box.left - pointer.x, 0, pointer.x - box.right),
          Math.max(box.top - pointer.y, 0, pointer.y - box.bottom),
        )
      : 0;
    if (gap >= distance) return;
    nearest = link;
    distance = gap;
    center = { x: box.left + box.width / 2, y: box.top + box.height / 2 };
  });

  links.forEach((link) => link.toggleAttribute("data-near", link === nearest));
  if (!center) return;
  return {
    center,
    strength: Math.min(1, (REACH - distance) / (REACH - FULL_STRENGTH)),
  };
}

const SCROLL_MS = 480;
const FULL_SCROLL_SPEED = 1.2; // CSS pixels per millisecond
const FADE_DISTANCE = 800;
const PULSE_MS = 280;
const TRAIL_MS = 500;
const MAX_RIPPLES = 3;
const REDUCED_MOTION = "(prefers-reduced-motion: reduce)";

// Ignore rubber-band overscroll at either edge on touch devices.
function scrollPosition(el: Element) {
  return Math.max(0, Math.min(el.scrollTop, el.scrollHeight - el.clientHeight));
}

// Only the visible part of an embedded or partially scrolled menu should
// determine the wave's travel. Read geometry on scroll, not every frame.
function visibleWave(
  layer: HTMLElement,
  target: Element,
  start = performance.now(),
) {
  const bounds = layer.getBoundingClientRect();
  const clip =
    target === document.scrollingElement
      ? null
      : target.getBoundingClientRect();
  const top = Math.max(0, clip?.top ?? 0, bounds.top);
  const bottom = Math.min(
    window.innerHeight,
    clip?.bottom ?? Infinity,
    bounds.bottom,
  );
  return { start, top: top - bounds.top, height: bottom - top };
}

type ScrollWave = ReturnType<typeof visibleWave>;

export const RAINBOW_COLORS = [
  "#ff4d4d",
  "#ffff4d",
  "#4dff4d",
  "#4dffff",
  "#4d4dff",
  "#ff4dff",
] as const;

function scrollGradient(
  { top, height }: ScrollWave,
  direction: number,
  progress: number,
  colors: RippleColors,
) {
  // Center the ellipse beyond the entry edge so only a single arc crosses
  // the field. The first palette color leads, followed by a softer tail.
  const origin = top + (direction > 0 ? -0.8 : 1.8) * height;
  // In percent of the visible height: start 80% from the center, then
  // cross 100%, letting the 64% tail and curved edges clear the far side.
  const front = 80 + (100 + 64 + 8) * progress;
  const palette = colors === "rainbow" ? RAINBOW_COLORS : colors;
  const stops = palette
    .map(
      (color, i) => `${color} ${front - 10 - (i * 36) / (palette.length - 1)}%`,
    )
    .reverse();
  return `radial-gradient(ellipse 110% ${height}px at 50% ${origin}px,
    transparent ${front - 64}%, ${stops.join(", ")}, transparent ${front}%)`;
}

function createField(
  canvas: HTMLCanvasElement,
  source: HTMLImageElement,
  bounds: DOMRect,
  columns: number,
  rowNumber: number | "auto",
  imageScale: number,
  live: HTMLDivElement | null,
) {
  const ctx = canvas.getContext("2d", { alpha: false });
  if (
    !ctx ||
    !source.naturalWidth ||
    !source.naturalHeight ||
    !bounds.width ||
    !bounds.height
  )
    return;

  const cellWidth = bounds.width / columns;
  const rows = Math.max(
    1,
    rowNumber === "auto"
      ? Math.round(bounds.height / Math.max(12, cellWidth))
      : Math.floor(rowNumber),
  );
  const cellHeight = bounds.height / rows;
  const fit = Math.min(
    cellWidth / source.naturalWidth,
    cellHeight / source.naturalHeight,
  );
  const width = source.naturalWidth * fit;
  const height = source.naturalHeight * fit;
  const dpr = window.devicePixelRatio || 1;
  // Bound the backing store on large high-DPI displays.
  const ratio = Math.min(
    dpr,
    Math.sqrt(4_000_000 / (bounds.width * bounds.height)),
  );
  canvas.width = Math.max(1, Math.round(bounds.width * ratio));
  canvas.height = Math.max(1, Math.round(bounds.height * ratio));
  const sx = canvas.width / bounds.width;
  const sy = canvas.height / bounds.height;

  // Decode and resize once. Every cell reuses the same small bitmap, even
  // when the original is a large photo or a vector image.
  const sprite = document.createElement("canvas");
  const resolution = ratio * Math.max(1, imageScale) * 1.5;
  sprite.width = Math.max(1, Math.ceil(width * resolution));
  sprite.height = Math.max(1, Math.ceil(height * resolution));
  const paint = sprite.getContext("2d");
  if (!paint) return;
  paint.imageSmoothingQuality = "high";
  if (!live) paint.drawImage(source, 0, 0, sprite.width, sprite.height);

  const arrows = Array.from({ length: rows * columns }, (_, i) => ({
    x: ((i % columns) + 0.5) * cellWidth,
    y: (Math.floor(i / columns) + 0.5) * cellHeight,
    angle: 0,
    from: 0,
    target: 0,
    opacity: 0,
    fadeFrom: 0,
    fadeTo: 0,
  }));
  // A bitmap freezes animated files. Only these use native image playback.
  const images =
    live &&
    arrows.map(({ x, y }) => {
      const img = source.cloneNode(false) as HTMLImageElement;
      img.hidden = false;
      img.style.cssText = `position:absolute;pointer-events:none;left:${x - width / 2}px;top:${y - height / 2}px;width:${width}px;height:${height}px`;
      return img;
    });
  if (images) live.replaceChildren(...images);
  return {
    ctx,
    sprite,
    arrows,
    images,
    sx,
    sy,
    width,
    height,
    imageScale,
    dpr,
  };
}

type Field = NonNullable<ReturnType<typeof createField>>;
type Arrow = Field["arrows"][number];

function pointArrow(arrow: Arrow, angle: number, opacity: number) {
  const turn = Math.PI * 2;
  arrow.from = arrow.angle;
  arrow.target = angle + turn * Math.round((arrow.angle - angle) / turn);
  arrow.fadeFrom = arrow.opacity;
  arrow.fadeTo = opacity;
}

// A single clock drives all turns, scroll offsets and overlapping ripples.
function paintField(
  field: Field,
  progress: number,
  scroll: number,
  speed: number,
  ripples: Ripple[],
  now: number,
) {
  const { ctx, sprite, arrows, sx, sy, width, height, imageScale } = field;
  const easing = 1 - (1 - progress) ** 2;
  const shift = scroll * (0.06 + 0.3 * speed) * height;
  const baseScale = imageScale * (1 + 0.36 * speed);
  if (!field.images) {
    ctx.resetTransform();
    ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  }
  for (let i = 0; i < arrows.length; i++) {
    const arrow = arrows[i];
    arrow.angle = arrow.from + (arrow.target - arrow.from) * easing;
    arrow.opacity = arrow.fadeFrom + (arrow.fadeTo - arrow.fadeFrom) * easing;
    let strength = 0,
      x = 0,
      y = 0;
    for (const ripple of ripples) {
      const cell = ripple.cells[i];
      const t = (now - cell.arrival) / PULSE_MS;
      if (t <= 0 || t >= 1) continue;
      const pulse = Math.sin(t * Math.PI * 2) * (1 - t);
      strength += pulse;
      x += pulse * cell.dx;
      y += pulse * cell.dy;
    }
    const limit = Math.max(1, Math.abs(strength));
    const intensity = strength / limit;
    const opacity = Math.min(1, Math.max(0, arrow.opacity + intensity * 0.65));
    const scale = baseScale * (1 + intensity * 0.5);
    if (field.images) {
      const style = field.images[i].style;
      style.opacity = String(opacity);
      style.transform = `translate(${x / limit}px, ${shift + y / limit}px) rotate(${arrow.angle}rad) scale(${scale})`;
      continue;
    }
    if (!opacity) continue;
    const cos = Math.cos(arrow.angle) * scale;
    const sin = Math.sin(arrow.angle) * scale;
    ctx.globalAlpha = opacity;
    ctx.setTransform(
      sx * cos,
      sy * sin,
      -sx * sin,
      sy * cos,
      sx * (arrow.x + x / limit),
      sy * (arrow.y + shift + y / limit),
    );
    ctx.drawImage(sprite, -width / 2, -height / 2, width, height);
  }
}

// Each cell gets one outward push and a smaller rebound. Rotation stays independent.
function createRipple(
  arrows: Arrow[],
  x: number,
  y: number,
  bounds: DOMRect,
  columns: number,
  colors?: Palette,
) {
  const start = performance.now();
  const speed = Math.max(0.7, Math.hypot(bounds.width, bounds.height) / 1150);
  const push = Math.min(18, (bounds.width / columns) * 0.42);
  let end = start;
  const cells = arrows.map((arrow) => {
    const dx = arrow.x - x;
    const dy = arrow.y - y;
    const distance = Math.hypot(dx, dy);
    const arrival = start + distance / speed;
    end = Math.max(end, arrival + (colors ? TRAIL_MS : PULSE_MS));
    const offset = push / Math.max(distance, 1);
    return { arrival, dx: dx * offset, dy: dy * offset };
  });
  return { end, cells, start, speed, x, y, colors };
}

type Ripple = ReturnType<typeof createRipple>;

function colorWave(wave: Ripple, now: number) {
  if (!wave.colors) return "none";
  const [crest, middle, tail] = wave.colors;
  // Reuse the propagation speed so the tint reaches each cell with the pulse.
  const radius = (age: number) => (now - wave.start - age) * wave.speed;
  return `radial-gradient(circle at ${wave.x}px ${wave.y}px,
    transparent ${radius(TRAIL_MS)}px,
    ${tail} ${radius(260)}px,
    ${middle} ${radius(140)}px,
    ${crest} ${radius(56)}px,
    transparent ${radius(0)}px)`;
}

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

function createDragTrail(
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

const styles = `
[data-arrow-menu] {
  position: relative;
  isolation: isolate;
  width: 100%;
  height: 400px;
  min-height: 0;
  overflow: hidden;
  background: #000;
  line-height: 1.5;
  -webkit-user-select: none;
  user-select: none;
  touch-action: pinch-zoom;
  container-type: inline-size;
}
[data-arrow-menu][data-follow-scroll] {
  touch-action: pan-y pinch-zoom;
}
[data-arrow-menu],
[data-arrow-menu] * {
  box-sizing: border-box;
}
[data-arrow-menu] .arrow-field {
  height: 100%;
  position: relative;
  width: 100%;
}

[data-arrow-menu] .arrow-field > img[hidden] {
  display: none;
}
[data-arrow-menu] .arrow-renderer {
  display: block;
  width: 100%;
  height: 100%;
}

[data-arrow-menu] .arrow-trail {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  pointer-events: none;
  mix-blend-mode: hard-light;
}
[data-arrow-menu] .arrow-menu-hint {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
}
[data-arrow-menu] .arrow-menu {
  position: absolute;
  inset-inline: 12px;
  top: 73%;
  transform: translateY(-50%);
  display: flex;
  justify-content: center;
  flex-wrap: wrap;
  gap: 12px clamp(16px, 10cqw, 128px);
  pointer-events: none;
}

[data-arrow-menu] .arrow-menu a {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  min-width: clamp(116px, 34cqw, 176px);
  min-height: clamp(50px, 7cqw, 64px);
  padding: 8px clamp(12px, 4cqw, 22px);
  background: #000;
  color: #fff;
  border: 1px solid;
  box-shadow: 0 0 0 4px #000;
  font-weight: 600;
  font-size: clamp(16px, 2cqw, 20px);
  pointer-events: auto;
  text-decoration: none;
  -webkit-user-drag: none;
}

[data-arrow-menu] .arrow-menu a[data-near] {
  color: #000;
  background: #fff;
  border-color: #fff;
}

[data-arrow-menu] .arrow-menu a:focus-visible {
  outline: 2px solid white;
  outline-offset: 3px;
}

/* Tint the arrows and leave a softer wash of light between cells. */
[data-arrow-menu] .ripple-color,
[data-arrow-menu] .ripple-color::before,
[data-arrow-menu] .ripple-color::after {
  position: absolute;
  inset: 0;
  pointer-events: none;
}

[data-arrow-menu] .ripple-color::before,
[data-arrow-menu] .ripple-color::after {
  content: "";
  background-image: var(--waves, none);
  background-blend-mode: screen;
}

[data-arrow-menu] .ripple-color::before {
  mix-blend-mode: multiply;
}

[data-arrow-menu] .ripple-color::after {
  mix-blend-mode: screen;
  opacity: 0.17;
}
`;
