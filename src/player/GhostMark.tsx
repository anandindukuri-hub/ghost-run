// The ghost mark: Ghost Run's one character, leaning into a run with a three line trail.
// The black eyes and white eye lights are part of the drawing.

export type GhostMarkProps = {
  size: number; // width and height in px
  trail?: boolean; // draws the three line trail behind the ghost
  className?: string;
};

export function GhostMark({ size, trail = false, className }: GhostMarkProps) {
  return (
    <svg
      className={className ? "ghost-mark " + className : "ghost-mark"}
      viewBox="0 0 64 64"
      width={size}
      height={size}
      aria-hidden="true"
      focusable="false"
    >
      {trail && (
        <g stroke="currentColor" strokeWidth="3.2" strokeLinecap="round">
          <path d="M3 27h7" />
          <path d="M1.5 35h8" strokeOpacity=".7" />
          <path d="M4 43h5" strokeOpacity=".45" />
        </g>
      )}
      <g transform="translate(4 0) rotate(12 32 40)">
        <path
          fill="currentColor"
          d="M13 29A19 19 0 0 1 51 29L51 48C51 52.5 48.5 55.5 44.7 55.5C41.5 55.5 39.3 53.5 38.3 50.5C37.3 53.5 35.2 55.5 32 55.5C28.8 55.5 26.7 53.5 25.7 50.5C24.7 53.5 22.5 55.5 19.3 55.5C15.5 55.5 13 52.5 13 48Z"
        />
        <ellipse cx="28.2" cy="31" rx="3.7" ry="5.4" fill="#000" />
        <ellipse cx="40.6" cy="31" rx="3.7" ry="5.4" fill="#000" />
        <circle cx="29.4" cy="28.7" r="1.3" fill="#fff" />
        <circle cx="41.8" cy="28.7" r="1.3" fill="#fff" />
        <path
          d="M31.6 39.4q2.9 2.5 5.8 0"
          stroke="#000"
          strokeWidth="1.9"
          strokeLinecap="round"
          fill="none"
        />
      </g>
    </svg>
  );
}
