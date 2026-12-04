// The ghost glyph: the ghost mark with optional words for screen readers. It marks the
// ghost panel, the split badge, "Ghost beaten" and the answers table.
import { GhostMark } from "./GhostMark.tsx";

export type GlyphProps = {
  label?: string; // read to screen readers; without it the glyph says nothing
  size?: number; // width and height in px
  trail?: boolean; // draws the mark's trail
};

export function Glyph({ label, size = 20, trail }: GlyphProps) {
  return (
    <span className="glyph">
      <GhostMark size={size} trail={trail === true} />
      {label && <span className="visually-hidden">{label}</span>}
    </span>
  );
}
