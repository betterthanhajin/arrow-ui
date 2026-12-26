import { useEffect, useId, useRef, useState } from "react";
import { palettes, swatch, type Palette } from "./palettes";
import MenuCode from "./MenuCode";

export const defaultGrid = { size: 100, columns: 20 };

type Grid = typeof defaultGrid;

export default function GridControls({
  value,
  onChange,
  palette,
  onPaletteChange,
  showMenu,
  onMenuChange,
  followScroll,
  onScrollChange,
}: {
  value: Grid;
  onChange: (next: Grid) => void;
  palette: Palette;
  onPaletteChange: (next: Palette) => void;
  showMenu: boolean;
  onMenuChange: (visible: boolean) => void;
  followScroll: boolean;
  onScrollChange: (enabled: boolean) => void;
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
      if (event.key !== "Escape" || root.current?.querySelector("dialog[open]"))
        return;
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
        title={`화살표 크기, 밀도, 메뉴, 스크롤과 컬러 팔레트 설정 (현재 ${palette.name})`}
        className="relative"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen(!open)}
      >
        Grid
        <span
          aria-hidden="true"
          className="absolute inset-x-0 bottom-0 h-1"
          style={{ background: swatch(palette) }}
        />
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
        <fieldset className="mt-2 min-w-0 pb-2">
          <legend className="mb-2">컬러 팔레트</legend>
          <div className="grid grid-cols-4 gap-1.5">
            {palettes.map((option) => (
              <label key={option.id} className="relative">
                <input
                  className="peer absolute inset-0 h-full w-full cursor-pointer opacity-0"
                  type="radio"
                  name={id + "-palette"}
                  value={option.id}
                  checked={palette.id === option.id}
                  onChange={() => onPaletteChange(option)}
                />
                <span className="flex flex-col items-center gap-1.5 border border-neutral-600 px-1.5 py-2 text-sm peer-checked:border-white peer-checked:bg-white peer-checked:text-black peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-white">
                  <span
                    aria-hidden="true"
                    className="h-3 w-full rounded-full"
                    style={{ background: swatch(option) }}
                  />
                  {option.name}
                </span>
              </label>
            ))}
          </div>
        </fieldset>
        <div className="col-span-full mt-2 flex items-center justify-between border-t border-neutral-700 pt-1">
          <div>
            <label className="flex min-h-11 cursor-pointer items-center gap-2">
              <input
                type="checkbox"
                className="h-5 w-5 cursor-pointer accent-white"
                checked={showMenu}
                onChange={(event) => onMenuChange(event.target.checked)}
              />
              Arrow Menu
            </label>
            <label className="flex min-h-11 cursor-pointer items-center gap-2">
              <input
                type="checkbox"
                className="h-5 w-5 cursor-pointer accent-white"
                checked={followScroll}
                onChange={(event) => onScrollChange(event.target.checked)}
              />
              Arrow Scroll
            </label>
          </div>
          <MenuCode {...value} palette={palette} followScroll={followScroll} />
        </div>
      </div>
    </div>
  );
}
