// What Show the failing test leaves on screen on the website: the line that says
// nothing is saved, then the two texts each in a Copy_Box labeled with its path.
import { useEffect, useRef } from "react";
import { handoffPath, testPath } from "../engine/flip.ts";
import type { FlipTexts } from "../engine/flip.ts";
import { CopyBox } from "./CopyBox.tsx";
import { WEBSITE_CANNOT_SAVE } from "./flipView.ts";

export type WebsiteFilesProps = { name: string; texts: FlipTexts };

// Opening it moves focus to the line, so a screen reader reads it and any message.
export function WebsiteFiles({ name, texts }: WebsiteFilesProps) {
  const first = useRef<HTMLDivElement>(null);

  useEffect(() => {
    first.current?.focus();
  }, []);

  return (
    <section className="write-preview" aria-label="Show the failing test">
      <div ref={first} data-first="" tabIndex={-1} className="write-preview-first">
        <p>{WEBSITE_CANNOT_SAVE}</p>
        {!texts.ok && <p>{texts.message}</p>}
      </div>
      {texts.ok && (
        <>
          <CopyBox label={testPath(name)} text={texts.test} />
          <CopyBox label={handoffPath(name)} text={texts.handoff} />
        </>
      )}
    </section>
  );
}
