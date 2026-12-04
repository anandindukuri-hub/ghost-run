// The Brief_Screen: one 16 by 9 card with the brief's lines. Each line or each name in it
// links to the run that proves it.
import { useId } from "react";
import type { MouseEvent, ReactNode } from "react";
import { lineText } from "../engine/brief.ts";
import type { BriefLine, LinkTarget } from "../engine/brief.ts";
import { showInvisible } from "../engine/invisible.ts";
import type { RoomPack } from "../engine/types.ts";
import { GhostMark } from "./GhostMark.tsx";

export type BriefScreenProps = {
  lines: BriefLine[];
  pack: RoomPack;
  onLink: (target: LinkTarget) => void;
  onBack: () => void; // the Functions button
};

export function BriefScreen({ lines, onLink, onBack }: BriefScreenProps) {
  const titleId = useId();
  return (
    <main className="brief-screen">
      <button type="button" className="back-button" onClick={onBack}>
        Functions
      </button>
      <section className="brief-card" aria-labelledby={titleId}>
        <h1 className="brief-title" id={titleId}>
          <GhostMark size={48} trail />
          Brief
        </h1>
        <ul className="brief-lines">
          {lines.map((line) => (
            <li key={line.id} className="brief-line">
              <LineBody line={line} onLink={onLink} />
            </li>
          ))}
        </ul>
      </section>
    </main>
  );
}

type LineBodyProps = { line: BriefLine; onLink: (target: LinkTarget) => void };

// A line with its own link is one link. Otherwise each linked part is its own link.
function LineBody({ line, onLink }: LineBodyProps) {
  if (line.link) {
    return <BriefLink target={line.link} onLink={onLink}>{showInvisible(lineText(line))}</BriefLink>;
  }
  return (
    <>
      {line.parts.map((part, i) =>
        part.link ? (
          <BriefLink key={i} target={part.link} onLink={onLink}>
            {showInvisible(part.text)}
          </BriefLink>
        ) : (
          <span key={i}>{showInvisible(part.text)}</span>
        ),
      )}
    </>
  );
}

type BriefLinkProps = { target: LinkTarget; onLink: (target: LinkTarget) => void; children: ReactNode };

function BriefLink({ target, onLink, children }: BriefLinkProps) {
  function click(event: MouseEvent<HTMLAnchorElement>) {
    event.preventDefault();
    onLink(target);
  }
  return (
    <a className="brief-link" href="#" onClick={click}>
      {children}
    </a>
  );
}
