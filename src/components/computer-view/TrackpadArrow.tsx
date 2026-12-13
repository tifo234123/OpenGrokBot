import type { DesktopPoint, Rect } from "@/lib/computer-view";

/** The person's own pointer in trackpad mode: an ordinary arrow whose tip is where a click lands. */
export function TrackpadArrow({ pointer, frame }: { pointer: DesktopPoint; frame: Rect }) {
  return (
    <svg
      data-computer-trackpad-arrow
      aria-hidden="true"
      className="computer-trackpad-arrow"
      width="14"
      height="20"
      viewBox="0 0 14 20"
      style={{ transform: `translate(${frame.left + pointer.x}px, ${frame.top + pointer.y}px)` }}
    >
      <path d="M1 1 L1 16.5 L4.8 12.9 L7.6 19 L10.2 17.8 L7.5 11.9 L12.6 11.9 Z" fill="#000" stroke="#fff" strokeWidth="1.2" strokeLinejoin="round" />
    </svg>
  );
}
