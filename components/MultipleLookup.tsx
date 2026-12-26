"use client";

import Image from "next/image";
import { useEffect, useId, useRef, useState, type ChangeEvent } from "react";

interface MultipleLookupProps {
  colNumber: number;
  rowNumber: number | "auto";
  initialImage?: string;
}

const FADE_DISTANCE = 800;

export default function MultipleLookup({
  colNumber,
  rowNumber,
  initialImage,
}: MultipleLookupProps) {
  const fileInputId = useId();
  const [uploadedImage, setUploadedImage] = useState<string>();
  const [uploadFailed, setUploadFailed] = useState(false);
  const image = uploadedImage || initialImage;
  const [autoRows, setAutoRows] = useState(0);
  const auto = rowNumber === "auto";
  const rows = auto ? autoRows : rowNumber;
  const gridRef = useRef<HTMLDivElement>(null);
  const pointer = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => {
    const grid = gridRef.current;
    if (!grid) return;

    const arrows = Array.from(grid.querySelectorAll("img"), (img) => ({
      img,
      x: 0,
      y: 0,
      angle: 0,
    }));
    let frame: number | null = null;
    let previousBounds: DOMRect | undefined;

    const draw = () => {
      frame = null;
      // The grid can move when nearby content loads, even if its size is unchanged.
      const bounds = grid.getBoundingClientRect();
      if (
        bounds.width !== previousBounds?.width ||
        bounds.height !== previousBounds.height
      ) {
        if (auto && bounds.width > 0 && colNumber > 0) {
          // Keep cells close to square, even when the picker or browser bars resize.
          const cellSize = Math.max(12, bounds.width / colNumber);
          const nextRows = Math.max(1, Math.round(bounds.height / cellSize));
          if (nextRows !== rows) {
            setAutoRows(nextRows);
            return;
          }
        }
        // Cache centers relative to the grid, using the unrotated cell wrappers.
        for (const arrow of arrows) {
          const box = arrow.img.parentElement!.getBoundingClientRect();
          arrow.x = box.left - bounds.left + box.width / 2;
          arrow.y = box.top - bounds.top + box.height / 2;
        }
        previousBounds = bounds;
      }

      const x = (pointer.current?.x ?? window.innerWidth / 2) - bounds.left;
      const y = (pointer.current?.y ?? window.innerHeight / 2) - bounds.top;
      for (const arrow of arrows) {
        const dx = x - arrow.x;
        const dy = y - arrow.y;
        const distance = Math.hypot(dx, dy);
        if (distance > 0) {
          const angle = (Math.atan2(dy, dx) * 180) / Math.PI + 90;
          // Use the closest equivalent angle so crossing north takes the short arc.
          arrow.angle = angle + 360 * Math.round((arrow.angle - angle) / 360);
          arrow.img.style.transform = `rotate(${arrow.angle}deg)`;
        }
        arrow.img.style.opacity = String(
          Math.max(0, 1 - distance / FADE_DISTANCE)
        );
      }
    };

    function scheduleDraw() {
      if (frame === null) frame = requestAnimationFrame(draw);
    }

    function track(event: PointerEvent) {
      if (!event.isPrimary) return;
      pointer.current = { x: event.clientX, y: event.clientY };
      scheduleDraw();
    }

    const observer = new ResizeObserver(scheduleDraw);
    observer.observe(grid);
    window.addEventListener("pointerdown", track);
    window.addEventListener("pointermove", track);
    window.addEventListener("resize", scheduleDraw);
    window.addEventListener("scroll", scheduleDraw, true);
    scheduleDraw();

    return () => {
      observer.disconnect();
      window.removeEventListener("pointerdown", track);
      window.removeEventListener("pointermove", track);
      window.removeEventListener("resize", scheduleDraw);
      window.removeEventListener("scroll", scheduleDraw, true);
      if (frame !== null) cancelAnimationFrame(frame);
    };
  }, [auto, colNumber, rows]);

  useEffect(() => {
    return () => {
      if (uploadedImage) URL.revokeObjectURL(uploadedImage);
    };
  }, [uploadedImage]);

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
            value={
              uploadFailed
                ? "이미지를 열 수 없습니다"
                : image
                  ? "파일 선택됨"
                  : ""
            }
          />
          <label htmlFor={fileInputId} className="sm:mt-0 sm:ml-2">
            Custom
          </label>
          <input
            type="file"
            id={fileInputId}
            accept="image/*"
            onChange={handleImageUpload}
          />
        </div>
      </div>
      <section
        className={`w-full touch-pinch-zoom ${auto ? "min-h-0 flex-1 overflow-hidden" : "h-full"}`}
      >
        <div
          ref={gridRef}
          className={`grid w-full ${auto ? "h-full auto-rows-fr" : ""}`}
          style={{
            gridTemplateColumns: `repeat(${colNumber}, minmax(0, 1fr))`,
          }}
        >
          {Array.from({ length: rows * colNumber }, (_, index) => (
            <div
              key={index}
              className="flex min-h-0 items-center justify-center"
            >
              <Image
                className="max-h-full w-full object-contain opacity-0"
                src={image || "/arrow-ui.svg"}
                alt=""
                width={100}
                height={100}
                draggable={false}
                loading="eager"
                style={{ transition: "transform 0.1s ease-out" }}
              />
            </div>
          ))}
        </div>
      </section>
    </>
  );
}
