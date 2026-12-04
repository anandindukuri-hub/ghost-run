// The ghost glyph's shape: rounded top, wavy bottom and two oval eyes.
// glyph.tsx and public/favicon.svg both draw it from these values.

export const GLYPH_VIEW_BOX = "0 0 24 24";
export const GLYPH_COLOR = "#8ab4f8";
export const GLYPH_BODY = "M5 20V11A7 7 0 0 1 19 11V20q-1.75 -2 -3.5 0t-3.5 0t-3.5 0t-3.5 0Z";
export const GLYPH_EYES = [
  { cx: 9.5, cy: 11, rx: 1.25, ry: 1.75 },
  { cx: 14.5, cy: 11, rx: 1.25, ry: 1.75 },
];
