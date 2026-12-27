import { RAINBOW_COLORS } from "../components/ArrowMenu";

export const palettes = [
  { id: "rainbow", name: "무지개", colors: "rainbow" },
  { id: "dusk", name: "오로라", colors: ["#ff68bf", "#b16aff", "#51dfff"] },
  { id: "sunset", name: "노을", colors: ["#fff066", "#ff962e", "#ff5367"] },
  { id: "ocean", name: "바다", colors: ["#32ffeb", "#387aff", "#a451ff"] },
] as const;

export type Palette = (typeof palettes)[number];

export function swatch({ colors }: Palette) {
  const stops = colors === "rainbow" ? RAINBOW_COLORS : colors;
  return `linear-gradient(to right, ${stops.join(", ")})`;
}
