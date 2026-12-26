"use client";

import { useDeferredValue, useEffect, useState } from "react";
import GridControls, { defaultGrid } from "./GridControls";
import MultipleLookup, {
  type RippleColors,
} from "../components/MultipleLookup";

const palettes = new Map<string, RippleColors>([
  ["ocean", ["#32ffeb", "#387aff", "#a451ff"]],
  ["dusk", ["#ff68bf", "#b16aff", "#51dfff"]],
  ["sunset", ["#fff066", "#ff962e", "#ff5367"]],
  ["rainbow", "rainbow"],
]);

export default function Home() {
  const [colors, setColors] = useState<RippleColors>("rainbow");
  const [grid, setGrid] = useState(defaultGrid);
  const columns = useDeferredValue(grid.columns);

  useEffect(() => {
    const name = new URLSearchParams(window.location.search).get("palette");
    const palette = name && palettes.get(name);
    if (palette) setColors(palette);
  }, []);

  return (
    <main className="isolate flex h-full w-full flex-col bg-black supports-[height:100dvh]:h-dvh">
      <MultipleLookup
        colNumber={columns}
        rowNumber="auto"
        imageScale={grid.size / 100}
        rippleColors={colors}
        controls={<GridControls value={grid} onChange={setGrid} />}
      />
    </main>
  );
}
