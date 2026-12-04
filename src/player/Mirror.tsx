// The mirror: the real code beside the student's ghost, with the changed line as one band.
// Mirror draws the code. MirrorResults and RuleCardView draw the parts that sit beside it.
import { useEffect, useRef } from "react";
import { decode } from "../engine/encode.ts";
import { cardFor } from "../engine/rules.ts";
import type { Ghost, Room } from "../engine/types.ts";
import { callArgs } from "./callText.ts";
import { Glyph } from "./glyph.tsx";
import { showValue } from "./showValue.ts";

export type MirrorProps = {
  room: Room; // the function, numbered from Room.line
  ghost: Ghost; // the named ghost
};

// Above 900 px one grid of rows (line number, real line, ghost line) that scrolls as one.
// Under 900 px the grid hides and the two panels stack, each with its own line numbers.
export function Mirror({ room, ghost }: MirrorProps) {
  const real = room.code.split(/\r?\n/);
  const changed = ghost.line - room.line;
  const ghostCode = withGhostLine(real, changed, ghost);
  const grid = useRef<HTMLDivElement>(null);
  const head = useRef<HTMLDivElement>(null);
  const gridBand = useRef<HTMLSpanElement>(null);
  const realBox = useRef<HTMLPreElement>(null);
  const realBand = useRef<HTMLSpanElement>(null);
  const ghostBox = useRef<HTMLPreElement>(null);
  const ghostBand = useRef<HTMLSpanElement>(null);

  // Keep the changed line in the middle of what shows, also after the window changes size.
  useEffect(() => {
    function center() {
      centerOn(grid.current, gridBand.current, head.current?.offsetHeight ?? 0);
      centerOn(realBox.current, realBand.current, 0);
      centerOn(ghostBox.current, ghostBand.current, 0);
    }
    center();
    window.addEventListener("resize", center);
    return () => window.removeEventListener("resize", center);
  }, [room.id, ghost.line]);

  const width = Math.max(50, ...real.map(columns), ...ghostCode.map(columns));
  const numberWidth = String(room.line + real.length - 1).length;
  const number = (i: number) => String(room.line + i).padStart(numberWidth, " ");
  const columnsStyle = {
    gridTemplateColumns: `auto minmax(calc(${width}ch + 16px), 1fr) minmax(calc(${width}ch + 18px), 1fr)`,
  };

  return (
    <div className="mirror">
      <div
        ref={grid}
        className="mirror-grid"
        style={columnsStyle}
        tabIndex={0}
        role="region"
        aria-label={"The code and your ghost of " + room.name}
      >
        <div ref={head} className="mirror-head mirror-head-number" />
        <div className="mirror-head mirror-head-real">The code</div>
        <div className="mirror-head mirror-head-ghost">
          <GhostLabel line={ghost.line} />
        </div>
        {real.map((text, i) => {
          const band = i === changed ? " mirror-band" : "";
          const last = i === real.length - 1 ? " mirror-last" : "";
          return (
            <div key={i} className="mirror-row">
              <span ref={band ? gridBand : undefined} className={"mirror-number" + band + last}>
                {number(i)}
              </span>
              <span className={"mirror-real" + band + last}>{text}</span>
              <span className={"mirror-ghost" + band + last}>{ghostCode[i]}</span>
            </div>
          );
        })}
      </div>
      <div className="mirror-stack">
        <section className="mirror-panel" aria-label={"The code of " + room.name}>
          <p className="mirror-label">The code</p>
          <pre ref={realBox} className="code-box mirror-box" tabIndex={0}>
            {real.map((text, i) => (
              <span
                key={i}
                ref={i === changed ? realBand : undefined}
                className={"mirror-line" + (i === changed ? " mirror-band" : "")}
              >
                <span className="code-number">{number(i)}</span>
                <span className="code-text">{text}</span>
              </span>
            ))}
          </pre>
        </section>
        <section className="mirror-panel" aria-label={"Your ghost of " + room.name}>
          <p className="mirror-label">
            <GhostLabel line={ghost.line} />
          </p>
          <pre ref={ghostBox} className="code-box mirror-box mirror-ghost-box" tabIndex={0}>
            {ghostCode.map((text, i) => (
              <span
                key={i}
                ref={i === changed ? ghostBand : undefined}
                className={"mirror-line" + (i === changed ? " mirror-band" : "")}
              >
                <span className="code-number">{number(i)}</span>
                <span className="code-text">{text}</span>
              </span>
            ))}
          </pre>
        </section>
      </div>
    </div>
  );
}

function GhostLabel({ line }: { line: number }) {
  return (
    <span className="mirror-ghost-label">
      <Glyph trail />
      Your ghost
      <span className="mirror-badge">
        <Glyph size={16} />
        {"Split at line " + line}
      </span>
    </span>
  );
}

// The real lines with the changed line swapped for Ghost.after. When the function starts
// partway into its first line, Ghost.before holds the whole file line, so the same leading
// text is cut from Ghost.after (as applySplice in tools/ghosts.ts does).
function withGhostLine(lines: string[], index: number, ghost: Ghost): string[] {
  if (index < 0 || index >= lines.length) return lines;
  const current = lines[index];
  const cut = ghost.before.length - current.length;
  const after = cut > 0 && ghost.before.endsWith(current) ? ghost.after.slice(cut) : ghost.after;
  return lines.map((text, i) => (i === index ? after : text));
}

// How many character columns a line takes, with a tab drawn 8 wide.
function columns(text: string): number {
  return text.length + 7 * (text.split("\t").length - 1);
}

// Scrolls a box so a row sits in the middle of the part below its sticky header.
function centerOn(box: HTMLElement | null, row: HTMLElement | null, header: number) {
  if (box === null || row === null || box.clientHeight === 0) return;
  const room = box.clientHeight - header - row.offsetHeight;
  box.scrollTop = Math.max(0, row.offsetTop - header - room / 2);
}

export type MirrorResultsProps = {
  name: string; // the function's name, for the call
  input: string; // the argument list literal
  real: string; // the code's result, encoded
  ghost: string | null; // your ghost's result, encoded, or null when it threw
};

export function MirrorResults({ name, input, real, ghost }: MirrorResultsProps) {
  return (
    <div className="mirror-results">
      <p>
        Input: <code className="result-value">{name + "(" + callArgs(input) + ")"}</code>
      </p>
      <p>
        The code returned <code className="result-value">{showValue(decode(real))}</code>.
      </p>
      <p className="mirror-results-ghost">
        <Glyph />
        {ghost === null ? (
          <span>Your ghost threw an error.</span>
        ) : (
          <span>
            Your ghost returned <code className="result-value">{showValue(decode(ghost))}</code>.
          </span>
        )}
      </p>
    </div>
  );
}

export type RuleCardViewProps = {
  ghost: Ghost; // the named ghost
  matched: number; // wrong answers the ghost matched
  wrong: number; // wrong answers on the function
};

export function RuleCardView({ ghost, matched, wrong }: RuleCardViewProps) {
  const card = cardFor(ghost.rule);
  return (
    <section className="rule-card" aria-label="Your ghost's idea">
      {card !== undefined && (
        <p className="rule-card-idea">{"Your ghost: " + card.wrong + " " + card.truth}</p>
      )}
      <p className="rule-card-fits">
        {"This idea fits " + matched + " of your " + wrong + " wrong answers."}
      </p>
    </section>
  );
}
