import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { GhostMark } from "./GhostMark.tsx";

// Copied from requirements.md 22.11, not from GhostMark.tsx.
const SPEC_SVG = `<svg viewBox="0 0 64 64" aria-hidden="true" focusable="false">
  <g stroke="currentColor" stroke-width="3.2" stroke-linecap="round"><path d="M3 27h7"/><path d="M1.5 35h8" stroke-opacity=".7"/><path d="M4 43h5" stroke-opacity=".45"/></g>
  <g transform="translate(4 0) rotate(12 32 40)">
    <path fill="currentColor" d="M13 29A19 19 0 0 1 51 29L51 48C51 52.5 48.5 55.5 44.7 55.5C41.5 55.5 39.3 53.5 38.3 50.5C37.3 53.5 35.2 55.5 32 55.5C28.8 55.5 26.7 53.5 25.7 50.5C24.7 53.5 22.5 55.5 19.3 55.5C15.5 55.5 13 52.5 13 48Z"/>
    <ellipse cx="28.2" cy="31" rx="3.7" ry="5.4" fill="#000"/><ellipse cx="40.6" cy="31" rx="3.7" ry="5.4" fill="#000"/>
    <circle cx="29.4" cy="28.7" r="1.3" fill="#fff"/><circle cx="41.8" cy="28.7" r="1.3" fill="#fff"/>
    <path d="M31.6 39.4q2.9 2.5 5.8 0" stroke="#000" stroke-width="1.9" stroke-linecap="round" fill="none"/>
  </g>
</svg>`;

const TRAIL_PATHS = ['d="M3 27h7"', 'd="M1.5 35h8"', 'd="M4 43h5"'];
const BODY_PATH =
  'd="M13 29A19 19 0 0 1 51 29L51 48C51 52.5 48.5 55.5 44.7 55.5C41.5 55.5 39.3 53.5 38.3 50.5C37.3 53.5 35.2 55.5 32 55.5C28.8 55.5 26.7 53.5 25.7 50.5C24.7 53.5 22.5 55.5 19.3 55.5C15.5 55.5 13 52.5 13 48Z"';
const SMILE_PATH = 'd="M31.6 39.4q2.9 2.5 5.8 0"';

type Tag = { name: string; attrs: Record<string, string> };

// Every opening or self closing tag in order, with its attributes.
function tags(svg: string): Tag[] {
  const out: Tag[] = [];
  for (const m of svg.matchAll(/<([a-z]+)([^>]*?)\/?>/g)) {
    const attrs: Record<string, string> = {};
    for (const a of m[2].matchAll(/([a-zA-Z-]+)="([^"]*)"/g)) attrs[a[1]] = a[2];
    out.push({ name: m[1], attrs });
  }
  return out;
}

function mark(props: { size?: number; trail?: boolean; className?: string } = {}): string {
  return renderToStaticMarkup(
    <GhostMark size={props.size ?? 64} trail={props.trail} className={props.className} />,
  );
}

describe("GhostMark", () => {
  it("draws exactly the shapes in Requirement 22.11 when the trail is on", () => {
    const [specSvg, ...specShapes] = tags(SPEC_SVG);
    const [svg, ...shapes] = tags(mark({ trail: true }));
    expect(svg.name).toBe("svg");
    for (const [key, value] of Object.entries(specSvg.attrs)) expect(svg.attrs[key]).toBe(value);
    expect(shapes).toEqual(specShapes);
  });

  it("draws every path, the eyes and the eye lights", () => {
    const html = mark({ trail: true });
    for (const d of [...TRAIL_PATHS, BODY_PATH, SMILE_PATH]) expect(html).toContain(d);
    expect(html).toContain('<ellipse cx="28.2" cy="31" rx="3.7" ry="5.4" fill="#000">');
    expect(html).toContain('<ellipse cx="40.6" cy="31" rx="3.7" ry="5.4" fill="#000">');
    expect(html).toContain('<circle cx="29.4" cy="28.7" r="1.3" fill="#fff">');
    expect(html).toContain('<circle cx="41.8" cy="28.7" r="1.3" fill="#fff">');
  });

  it("renders the trail only when trail is true", () => {
    const withTrail = mark({ trail: true });
    for (const d of TRAIL_PATHS) expect(withTrail).toContain(d);
    for (const html of [mark({ trail: false }), mark()]) {
      for (const d of TRAIL_PATHS) expect(html).not.toContain(d);
      expect(html).toContain(BODY_PATH);
    }
  });

  it("leaves out only the first g when trail is false", () => {
    const specShapes = tags(SPEC_SVG).slice(1);
    const withoutTrail = specShapes.slice(4); // the trail g and its three paths
    expect(tags(mark({ trail: false })).slice(1)).toEqual(withoutTrail);
  });

  it("is hidden from screen readers and from the tab order", () => {
    for (const html of [mark(), mark({ trail: true })]) {
      const svg = tags(html)[0];
      expect(svg.attrs["aria-hidden"]).toBe("true");
      expect(svg.attrs.focusable).toBe("false");
    }
  });

  it("takes its width and height from size", () => {
    for (const size of [14, 22, 32, 48]) {
      const svg = tags(mark({ size }))[0];
      expect(svg.attrs.width).toBe(String(size));
      expect(svg.attrs.height).toBe(String(size));
    }
  });

  it("keeps the ghost-mark class and adds a given class", () => {
    expect(tags(mark())[0].attrs.class).toBe("ghost-mark");
    expect(tags(mark({ className: "beat-mark" }))[0].attrs.class).toBe("ghost-mark beat-mark");
  });
});
