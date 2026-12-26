import { useEffect, useId, useRef, useState } from "react";

export const defaultGrid = { size: 100, columns: 20 };

type Grid = typeof defaultGrid;

export default function GridControls({
  value,
  onChange,
}: {
  value: Grid;
  onChange: (next: Grid) => void;
}) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);
  const id = useId();

  useEffect(() => {
    if (!open) return;
    function dismiss(event: Event) {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    }
    function escape(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      setOpen(false);
      toggle.current?.focus({ preventScroll: true });
    }
    document.addEventListener("pointerdown", dismiss);
    document.addEventListener("focusin", dismiss);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", dismiss);
      document.removeEventListener("focusin", dismiss);
      document.removeEventListener("keydown", escape);
    };
  }, [open]);

  return (
    <div
      ref={root}
      className="grid-controls relative"
      onPointerDown={(e) => e.stopPropagation()}
      onPointerMove={(e) => e.stopPropagation()}
    >
      <button
        ref={toggle}
        type="button"
        title="화살표 크기와 밀도 조절"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen(!open)}
      >
        Grid
      </button>
      <div id={id} className="grid-panel" hidden={!open} lang="ko">
        <div className="flex items-center justify-between">
          <strong>그리드 설정</strong>
          <button
            type="button"
            className="h-10 px-2 underline underline-offset-4"
            onClick={() => onChange(defaultGrid)}
          >
            기본값
          </button>
        </div>
        <label htmlFor={id + "-size"}>크기</label>
        <output htmlFor={id + "-size"}>{value.size}%</output>
        <input
          id={id + "-size"}
          type="range"
          min={40}
          max={140}
          step={5}
          value={value.size}
          aria-valuetext={value.size + "%"}
          onChange={(e) => onChange({ ...value, size: e.target.valueAsNumber })}
        />
        <label htmlFor={id + "-density"}>밀도</label>
        <output htmlFor={id + "-density"}>{value.columns}열</output>
        <input
          id={id + "-density"}
          type="range"
          min={8}
          max={32}
          step={2}
          value={value.columns}
          aria-valuetext={value.columns + "열"}
          onChange={(e) =>
            onChange({ ...value, columns: e.target.valueAsNumber })
          }
        />
      </div>
    </div>
  );
}
