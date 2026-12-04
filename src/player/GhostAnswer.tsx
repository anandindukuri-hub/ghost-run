// The screen after "My ghost's answer": the code holds the student's wrong idea too,
// shown with the ghost's changed line. Pick again goes back to the flip.
import { useEffect, useId, useRef } from "react";
import type { Ghost } from "../engine/types.ts";
import { Glyph } from "./glyph.tsx";

export type GhostAnswerProps = {
  ghost: Ghost; // the named ghost
  onBack: () => void; // reopens the flip
};

export function GhostAnswer({ ghost, onBack }: GhostAnswerProps) {
  const heading = useRef<HTMLHeadingElement>(null);
  const headingId = useId();

  // Focus moves to the heading so a screen reader reads the new screen.
  useEffect(() => {
    heading.current?.focus();
  }, []);

  return (
    <section className="ghost-answer" aria-labelledby={headingId}>
      <h2 ref={heading} id={headingId} className="ghost-answer-title" tabIndex={-1}>
        Then the code holds your wrong idea too.
      </h2>
      <div className="ghost-answer-row">
        <p className="ghost-answer-label">
          <Glyph />
          {"Your ghost changed line " + ghost.line}
        </p>
        <button type="button" className="next-button" onClick={onBack}>
          Pick again
        </button>
      </div>
      <pre
        className="ghost-answer-line"
        tabIndex={0}
        role="region"
        aria-label={"Line " + ghost.line + " of your ghost"}
      >
        <span className="code-number">{ghost.line}</span>
        <span className="code-text">{ghost.after}</span>
      </pre>
    </section>
  );
}
