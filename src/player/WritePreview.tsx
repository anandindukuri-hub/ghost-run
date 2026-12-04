// The Write_Preview and what a write leaves on screen, in local mode.
import { useEffect, useRef } from "react";
import type { ReactNode } from "react";
import type { FlipReply } from "../engine/flip.ts";
import { CopyBox } from "./CopyBox.tsx";
import { ALREADY_THERE, COULD_NOT_WRITE, NO_VITEST, canWrite, nextStepLine, wroteHandoff } from "./flipView.ts";

export type WritePreviewProps = {
  reply: FlipReply;
  writing: boolean; // the write request is out
  slow: boolean; // the write request has taken longer than half a second
  onWrite: () => void;
  onCancel: () => void;
};

// What the write would do: the message, each file with its text, or the install line.
// Opening it moves focus to its first line so a screen reader starts at the top.
export function WritePreview({ reply, writing, slow, onWrite, onCancel }: WritePreviewProps) {
  const box = useRef<HTMLElement>(null);

  useEffect(() => {
    box.current?.querySelector<HTMLElement>("[data-first]")?.focus();
  }, []);

  const lines = [
    reply.message !== undefined && <p key="message">{reply.message}</p>,
    ...reply.files.map((file) => (
      <div key={file.path} className="write-preview-file">
        <h3 className="write-preview-path">{file.path}</h3>
        {file.exists && <p>{ALREADY_THERE}</p>}
        <CopyBox text={file.text} />
      </div>
    )),
    reply.install !== undefined && (
      <div key="install" className="write-preview-file">
        <p>{NO_VITEST}</p>
        <CopyBox text={reply.install} />
      </div>
    ),
  ].filter((line) => line !== false);

  return (
    <section ref={box} className="write-preview" aria-label="Write the failing test">
      {lines.map((line, i) => (i === 0 ? <FirstLine key={line.key}>{line}</FirstLine> : line))}
      <div className="ghost-answer-actions">
        {canWrite(reply) && (
          <button type="button" className="check-button" disabled={writing} onClick={onWrite}>
            {writing && slow ? "Running…" : "Write the files"}
          </button>
        )}
        <button type="button" className="next-button" disabled={writing} onClick={onCancel}>
          Cancel
        </button>
      </div>
    </section>
  );
}

// The first line takes the focus when the preview opens.
function FirstLine({ children }: { children: ReactNode }) {
  return (
    <div data-first="" tabIndex={-1} className="write-preview-first">
      {children}
    </div>
  );
}

export type WriteResultProps = { name: string; written: string[]; failed: boolean; message?: string };

// After a write: each path written, the next step when the handoff was written,
// or the failure line with any path the server did write.
export function WriteResult({ name, written, failed, message }: WriteResultProps) {
  return (
    <div className="write-result">
      {failed && <p>{COULD_NOT_WRITE}</p>}
      {message !== undefined && <p>{message}</p>}
      {written.length > 0 && (
        <ul className="write-result-list">
          {written.map((path) => (
            <li key={path}>
              <code>{path}</code>
            </li>
          ))}
        </ul>
      )}
      {!failed && wroteHandoff(written, name) && <CopyBox text={nextStepLine(name)} />}
    </div>
  );
}
