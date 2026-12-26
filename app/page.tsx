"use client";

import { useDeferredValue, useEffect, useState } from "react";
import GridControls, { defaultGrid } from "./GridControls";
import { palettes, type Palette } from "./palettes";
import MultipleLookup from "../components/MultipleLookup";

const menuItems = [
  {
    label: "Projects",
    href: "https://github.com/betterthanhajin?tab=repositories",
  },
  { label: "About", href: "https://better.md/" },
];

export default function Home() {
  const [palette, setPalette] = useState<Palette>(palettes[0]);
  const [grid, setGrid] = useState(defaultGrid);
  const [showMenu, setShowMenu] = useState(true);
  const columns = useDeferredValue(grid.columns);

  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get("palette");
    setPalette(palettes.find((option) => option.id === id) ?? palettes[0]);
  }, []);

  function selectPalette(next: Palette) {
    setPalette(next);
    const url = new URL(window.location.href);
    url.searchParams.set("palette", next.id);
    window.history.replaceState(window.history.state, "", url);
  }

  return (
    <main className="isolate flex h-full w-full flex-col bg-black supports-[height:100dvh]:h-dvh">
      <MultipleLookup
        colNumber={columns}
        rowNumber="auto"
        imageScale={grid.size / 100}
        rippleColors={palette.colors}
        menuItems={showMenu ? menuItems : undefined}
        controls={
          <GridControls
            value={grid}
            onChange={setGrid}
            palette={palette}
            onPaletteChange={selectPalette}
            showMenu={showMenu}
            onMenuChange={setShowMenu}
          />
        }
      />
    </main>
  );
}
