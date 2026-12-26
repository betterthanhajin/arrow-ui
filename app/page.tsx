"use client";

import { useDeferredValue, useEffect, useRef, useState } from "react";
import GridControls, { defaultGrid } from "./GridControls";
import { usage } from "./MenuCode";
import { palettes, type Palette } from "./palettes";
import MultipleLookup from "../components/MultipleLookup";

const menuItems = [
  {
    label: "Projects",
    href: "https://github.com/betterthanhajin?tab=repositories",
  },
  { label: "About", href: "https://better.md/" },
];

function visit(target: HTMLElement | null, block: "start" | "end") {
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  target?.focus({ preventScroll: true });
  target?.scrollIntoView({ block, behavior: reduced ? "instant" : "smooth" });
}

export default function Home() {
  const [palette, setPalette] = useState<Palette>(palettes[0]);
  const [grid, setGrid] = useState(defaultGrid);
  const [showMenu, setShowMenu] = useState(true);
  const [followScroll, setFollowScroll] = useState(false);
  const jump = useRef<HTMLButtonElement>(null);
  const example = useRef<HTMLElement>(null);
  const columns = useDeferredValue(grid.columns);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    setFollowScroll(params.get("scroll") === "1");
    const id = params.get("palette");
    setPalette(palettes.find((option) => option.id === id) ?? palettes[0]);
  }, []);

  function selectScroll(enabled: boolean) {
    setFollowScroll(enabled);
    const url = new URL(window.location.href);
    if (enabled) url.searchParams.set("scroll", "1");
    else url.searchParams.delete("scroll");
    window.history.replaceState(window.history.state, "", url);
  }

  function selectPalette(next: Palette) {
    setPalette(next);
    const url = new URL(window.location.href);
    url.searchParams.set("palette", next.id);
    window.history.replaceState(window.history.state, "", url);
  }

  return (
    <main
      data-arrow-scroll={followScroll || undefined}
      className="isolate bg-black"
    >
      <div className="flex h-screen w-full flex-col supports-[height:100dvh]:h-dvh">
        <MultipleLookup
          colNumber={columns}
          rowNumber="auto"
          imageScale={grid.size / 100}
          rippleColors={palette.colors}
          followScroll={followScroll}
          menuItems={showMenu ? menuItems : undefined}
          controls={
            <GridControls
              value={grid}
              onChange={setGrid}
              palette={palette}
              onPaletteChange={selectPalette}
              showMenu={showMenu}
              onMenuChange={setShowMenu}
              followScroll={followScroll}
              onScrollChange={selectScroll}
            />
          }
        />
        {followScroll && (
          <button
            type="button"
            ref={jump}
            lang="ko"
            className="h-12 shrink-0 text-white"
            onClick={() => visit(example.current, "start")}
          >
            사용 예시 보기 <span aria-hidden="true">↓</span>
          </button>
        )}
      </div>
      {followScroll && (
        <section
          ref={example}
          tabIndex={-1}
          lang="ko"
          aria-label="React 사용 예시"
          className="mx-auto max-w-2xl border-t border-neutral-700 p-4 text-white"
        >
          <div className="mb-3 flex items-center justify-between">
            <h2 className="font-semibold">Example.tsx</h2>
            <button
              type="button"
              className="h-11 underline underline-offset-4"
              onClick={() => visit(jump.current, "end")}
            >
              맨 위로 <span aria-hidden="true">↑</span>
            </button>
          </div>
          <pre
            className="overflow-x-auto border border-neutral-600 bg-neutral-950 p-3 text-sm leading-relaxed"
            tabIndex={0}
          >
            <code>{usage({ ...grid, palette, followScroll })}</code>
          </pre>
        </section>
      )}
    </main>
  );
}
