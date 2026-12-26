import { forwardRef } from "react";

export type ArrowMenuItem = { label: string; href: string };
type Point = { x: number; y: number };
const REACH = 88;
const FULL_STRENGTH = 40;

export const ArrowMenu = forwardRef<
  HTMLElement,
  { items: readonly ArrowMenuItem[] }
>(function ArrowMenu({ items }, ref) {
  return (
    <nav ref={ref} aria-label="Arrow Menu" className="arrow-menu">
      {items.map(({ label, href }) => (
        <a
          key={href}
          href={href}
          tabIndex={0}
          target="_blank"
          rel="noopener noreferrer"
        >
          {label}
          <span className="sr-only"> (opens in a new tab)</span>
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
export function menuTarget(menu: HTMLElement, pointer: Point | null) {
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
