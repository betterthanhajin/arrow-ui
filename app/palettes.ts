export const palettes = [
  { id: "rainbow", name: "무지개", colors: "rainbow" },
  { id: "dusk", name: "오로라", colors: ["#ff68bf", "#b16aff", "#51dfff"] },
  { id: "sunset", name: "노을", colors: ["#fff066", "#ff962e", "#ff5367"] },
  { id: "ocean", name: "바다", colors: ["#32ffeb", "#387aff", "#a451ff"] },
] as const;

export type Palette = (typeof palettes)[number];

export function swatch({ colors }: Palette) {
  const stops =
    colors === "rainbow"
      ? "#ff4d4d, #ffff4d, #4dff4d, #4dffff, #4d4dff, #ff4dff"
      : colors.join(", ");
  return `linear-gradient(to right, ${stops})`;
}
