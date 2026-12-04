// The ghost glyph as an inline SVG. It marks the ghost panel, the split badge,
// "Ghost beaten" and the answers table.
import { GLYPH_BODY, GLYPH_COLOR, GLYPH_EYES, GLYPH_VIEW_BOX } from "./glyphShape.ts";

export type GlyphProps = {
  label?: string; // read to screen readers; without it the glyph is hidden from them
  size?: number; // width and height in px
};

export function Glyph({ label, size = 20 }: GlyphProps) {
  const access = label
    ? { role: "img", "aria-label": label }
    : { "aria-hidden": true, focusable: false };
  return (
    <svg
      className="glyph"
      xmlns="http://www.w3.org/2000/svg"
      viewBox={GLYPH_VIEW_BOX}
      width={size}
      height={size}
      {...access}
    >
      {label && <title>{label}</title>}
      <path
        d={GLYPH_BODY}
        fill={GLYPH_COLOR}
        fillOpacity={0.15}
        stroke={GLYPH_COLOR}
        strokeWidth={2}
        strokeLinejoin="round"
        vectorEffect="non-scaling-stroke"
      />
      {GLYPH_EYES.map((eye) => (
        <ellipse key={eye.cx} {...eye} fill={GLYPH_COLOR} />
      ))}
    </svg>
  );
}
