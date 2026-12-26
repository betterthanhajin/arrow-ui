"use client";

import Image from "next/image";
import {
  memo,
  useEffect,
  useId,
  useRef,
  useState,
  type ChangeEvent,
  type CSSProperties,
  type ReactNode,
} from "react";
import { createDragTrail, type Palette } from "./dragTrail";
import { ArrowMenu, menuTarget, type ArrowMenuItem } from "./ArrowMenu";

export type RippleColors = Palette | "rainbow";

interface MultipleLookupProps {
  colNumber: number;
  rowNumber: number | "auto";
  initialImage?: string;
  imageScale?: number;
  controls?: ReactNode;
  menuItems?: readonly ArrowMenuItem[];
  rippleColors?: RippleColors;
}

const FADE_DISTANCE = 800;
const PULSE_MS = 280;
const TRAIL_MS = 500;
const MAX_RIPPLES = 3;
const REDUCED_MOTION = "(prefers-reduced-motion: reduce)";

interface Arrow {
  img: HTMLImageElement;
  x: number;
  y: number;
  angle: number;
  opacity: number;
  pulsing: boolean;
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

function resetPulse(arrow: Arrow) {
  if (!arrow.pulsing) return;
  const style = arrow.img.style;
  style.translate = "";
  style.scale = "";
  style.opacity = String(arrow.opacity);
  arrow.pulsing = false;
}

function drawRipples(arrows: Arrow[], ripples: Ripple[], now: number) {
  for (let i = 0; i < arrows.length; i++) {
    const arrow = arrows[i];
    let strength = 0;
    let x = 0;
    let y = 0;
    for (const ripple of ripples) {
      const cell = ripple.cells[i];
      const t = (now - cell.arrival) / PULSE_MS;
      if (t <= 0 || t >= 1) continue;
      const pulse = Math.sin(t * Math.PI * 2) * (1 - t);
      strength += pulse;
      x += pulse * cell.dx;
      y += pulse * cell.dy;
    }

    if (strength === 0) {
      resetPulse(arrow);
      continue;
    }
    const style = arrow.img.style;
    arrow.pulsing = true;
    const limit = Math.max(1, Math.abs(strength));
    const intensity = strength / limit;
    style.translate = `${x / limit}px ${y / limit}px`;
    style.scale = String(1 + intensity * 0.5);
    style.opacity = String(
      Math.min(1, Math.max(0, arrow.opacity + intensity * 0.65)),
    );
  }
}

// Changing the scale only updates a CSS variable on the grid.
const Cells = memo(function Cells({
  count,
  src,
}: {
  count: number;
  src: string;
}) {
  return Array.from({ length: count }, (_, index) => (
    <div key={index} className="flex min-h-0 items-center justify-center">
      <Image
        className="max-h-full w-full object-contain opacity-0"
        src={src}
        alt=""
        width={100}
        height={100}
        draggable={false}
        loading="eager"
        style={{ transition: "transform 0.1s ease-out" }}
      />
    </div>
  ));
});

export default function MultipleLookup({
  colNumber,
  rowNumber,
  initialImage,
  imageScale = 1,
  controls,
  menuItems,
  rippleColors,
}: MultipleLookupProps) {
  const fileInputId = useId();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [uploadedImage, setUploadedImage] = useState<string>();
  const [uploadFailed, setUploadFailed] = useState(false);
  const image = uploadedImage || initialImage;
  const [area, setArea] = useState({ width: 0, height: 0 });
  const auto = rowNumber === "auto";
  // Reuse the last measurement when the density changes.
  const cellSize = Math.max(12, area.width / colNumber);
  const autoRows = area.width
    ? Math.max(1, Math.round(area.height / cellSize))
    : 0;
  const rows = auto ? autoRows : rowNumber;
  const gridRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLElement>(null);
  const colorRef = useRef<HTMLDivElement>(null);
  const trailRef = useRef<HTMLCanvasElement>(null);
  const hue = useRef(0);
  const pointer = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => {
    const grid = gridRef.current;
    if (!grid) return;
    const menu = menuRef.current;
    const colorLayer = colorRef.current;
    const trail =
      trailRef.current && rippleColors
        ? createDragTrail(trailRef.current, TRAIL_MS, rippleColors)
        : undefined;

    const arrows = Array.from(grid.querySelectorAll("img"), (img) => ({
      img,
      x: 0,
      y: 0,
      angle: 0,
      opacity: 0,
      pulsing: false,
    }));
    const reducedMotion = window.matchMedia(REDUCED_MOTION);
    let ripples: Ripple[] = [];
    let trackingChanged = true;
    let frame: number | null = null;
    let previousBounds: DOMRect | undefined;

    function cancelEffects() {
      trail?.clear();
      if (!ripples.length) return;
      ripples = [];
      colorLayer?.style.removeProperty("--waves");
      arrows.forEach(resetPulse);
    }

    const updateTracking = () => {
      // The grid can move when nearby content loads, even if its size is unchanged.
      const bounds = grid.getBoundingClientRect();
      if (
        bounds.width !== previousBounds?.width ||
        bounds.height !== previousBounds.height
      ) {
        if (previousBounds) cancelEffects();
        if (
          auto &&
          (area.width !== bounds.width || area.height !== bounds.height)
        ) {
          setArea({ width: bounds.width, height: bounds.height });
          return;
        }
        // Cache centers relative to the grid, using the unrotated cell wrappers.
        for (const arrow of arrows) {
          const box = arrow.img.parentElement!.getBoundingClientRect();
          arrow.x = box.left - bounds.left + box.width / 2;
          arrow.y = box.top - bounds.top + box.height / 2;
        }
      }
      previousBounds = bounds;

      const x = (pointer.current?.x ?? window.innerWidth / 2) - bounds.left;
      const y = (pointer.current?.y ?? window.innerHeight / 2) - bounds.top;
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
        if (distance > 0) {
          const angle = (Math.atan2(dy, dx) * 180) / Math.PI + 90;
          // Use the closest equivalent angle so crossing north takes the short arc.
          arrow.angle = angle + 360 * Math.round((arrow.angle - angle) / 360);
        }
        arrow.img.style.transform = `rotate(${arrow.angle}deg) scale(var(--arrow-scale))`;
        arrow.opacity = Math.max(0, 1 - distance / FADE_DISTANCE);
        arrow.img.style.opacity = String(arrow.opacity);
      }
    };

    function draw(now: number) {
      frame = null;
      if (trackingChanged) {
        trackingChanged = false;
        updateTracking();
      }
      if (ripples.length) {
        ripples = ripples.filter((wave) => wave.end > now);
        drawRipples(arrows, ripples, now);
        if (colorLayer) {
          const gradients = ripples.map((wave) => colorWave(wave, now));
          colorLayer.style.setProperty("--waves", gradients.join(","));
        }
      }
      const painting = previousBounds && trail?.draw(now, previousBounds);
      if (ripples.length || painting) frame = requestAnimationFrame(draw);
    }

    function scheduleDraw() {
      trackingChanged = true;
      if (frame === null) frame = requestAnimationFrame(draw);
    }

    function track(event: PointerEvent) {
      if (!event.isPrimary) return;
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
        pointer.current = null;
        scheduleDraw();
      }
    }

    const startRipple = (event: PointerEvent) => {
      if (!event.isPrimary || event.button !== 0) return;
      // WebKit can update an existing MediaQueryList after the next pointer event.
      if (window.matchMedia(REDUCED_MOTION).matches) return;
      const bounds = grid.getBoundingClientRect();
      const x = event.clientX - bounds.left;
      const y = event.clientY - bounds.top;
      let colors = rippleColors;
      trail?.begin(event, colors === "rainbow" ? hue.current : 0);
      if (colors === "rainbow") {
        const color = (offset: number) =>
          `hsl(${hue.current + offset} 100% 65%)`;
        colors = [color(0), color(45), color(90)];
        hue.current = (hue.current + 60) % 360;
      }
      if (ripples.length >= MAX_RIPPLES) ripples.shift();
      ripples.push(createRipple(arrows, x, y, bounds, colNumber, colors));
      scheduleDraw();
    };

    const observer = new ResizeObserver(scheduleDraw);
    observer.observe(grid);
    if (menu) {
      observer.observe(menu);
      menu.addEventListener("focusin", focusMenu);
      menu.addEventListener("focusout", scheduleDraw);
    }
    reducedMotion.addEventListener("change", cancelEffects);
    grid.addEventListener("pointerdown", startRipple);
    window.addEventListener("pointerdown", track);
    window.addEventListener("pointermove", track);
    if (trail) {
      window.addEventListener("pointerup", trail.end);
      window.addEventListener("pointercancel", trail.end);
      window.addEventListener("blur", trail.clear);
    }
    window.addEventListener("resize", scheduleDraw);
    window.addEventListener("scroll", scheduleDraw, true);
    scheduleDraw();

    return () => {
      observer.disconnect();
      menu?.removeEventListener("focusin", focusMenu);
      menu?.removeEventListener("focusout", scheduleDraw);
      grid.removeEventListener("pointerdown", startRipple);
      reducedMotion.removeEventListener("change", cancelEffects);
      cancelEffects();
      window.removeEventListener("pointerdown", track);
      window.removeEventListener("pointermove", track);
      if (trail) {
        window.removeEventListener("pointerup", trail.end);
        window.removeEventListener("pointercancel", trail.end);
        window.removeEventListener("blur", trail.clear);
      }
      window.removeEventListener("resize", scheduleDraw);
      window.removeEventListener("scroll", scheduleDraw, true);
      if (frame !== null) cancelAnimationFrame(frame);
    };
  }, [auto, area, colNumber, rows, rippleColors, menuItems]);

  useEffect(() => {
    return () => {
      if (uploadedImage) URL.revokeObjectURL(uploadedImage);
    };
  }, [uploadedImage]);

  function resetImage() {
    const input = fileInputRef.current;
    if (input) {
      // Clear the pending selection too, so a late decode cannot undo Reset.
      input.value = "";
      input.focus({ preventScroll: true });
    }
    setUploadedImage(undefined);
    setUploadFailed(false);
  }

  async function handleImageUpload(event: ChangeEvent<HTMLInputElement>) {
    const input = event.currentTarget;
    const file = input.files?.[0];
    if (!file) return;

    // Verify one local URL before sharing it across all the cells.
    const url = URL.createObjectURL(file);
    const preview = new window.Image();
    preview.src = url;
    const isCurrent = () => input.isConnected && input.files?.[0] === file;
    try {
      await preview.decode();
    } catch {
      URL.revokeObjectURL(url);
      if (isCurrent()) {
        input.value = "";
        setUploadFailed(true);
      }
      return;
    }
    if (!isCurrent()) {
      URL.revokeObjectURL(url);
      return;
    }
    setUploadedImage(url);
    setUploadFailed(false);
  }

  return (
    <>
      <div className="image-interaction w-full shrink-0 p-4 sm:p-12">
        <div className="filebox flex justify-center items-center">
          <input
            className="upload-name w-full sm:w-auto"
            placeholder="이미지 파일 업로드"
            readOnly
            aria-label="이미지 선택 상태"
            value={uploadFailed ? "열 수 없어요" : image ? "파일 선택됨" : ""}
          />
          <label htmlFor={fileInputId} className="sm:mt-0 sm:ml-2">
            Custom
          </label>
          <input
            ref={fileInputRef}
            type="file"
            id={fileInputId}
            accept="image/*"
            onChange={handleImageUpload}
          />
          {uploadedImage && (
            <button
              type="button"
              onClick={resetImage}
              title="처음 이미지로 되돌리기"
            >
              Reset
            </button>
          )}
          {controls}
        </div>
      </div>
      <section
        className={`relative w-full select-none touch-pinch-zoom ${auto ? "min-h-0 flex-1 overflow-hidden" : "h-full"}`}
      >
        <div
          ref={gridRef}
          className={`relative grid w-full ${auto ? "h-full auto-rows-fr" : ""}`}
          style={
            {
              gridTemplateColumns: `repeat(${colNumber}, minmax(0, 1fr))`,
              "--arrow-scale": imageScale,
            } as CSSProperties
          }
        >
          <Cells count={rows * colNumber} src={image || "/arrow-ui.svg"} />
          {rippleColors && (
            <>
              <div ref={colorRef} aria-hidden="true" className="ripple-color" />
              <canvas
                ref={trailRef}
                hidden
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 h-full w-full mix-blend-hard-light"
              />
            </>
          )}
        </div>
        {!!menuItems?.length && <ArrowMenu ref={menuRef} items={menuItems} />}
      </section>
    </>
  );
}
