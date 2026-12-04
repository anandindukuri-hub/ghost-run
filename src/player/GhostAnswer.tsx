// The screen after "My ghost's answer": the code holds the student's wrong idea too.
// It shows the ghost's changed line, the inputs where the student's answer matched the
// ghost and not the code, and the button that leads to the failing test.
// Pick again goes back to the flip.
import { useEffect, useId, useRef, useState } from "react";
import type { Attempt } from "../engine/fit.ts";
import type { FlipRequest, FlipTexts } from "../engine/flip.ts";
import type { Ghost, Room } from "../engine/types.ts";
import { filedTest, flipRequest } from "./flipView.ts";
import type { FlipView } from "./flipView.ts";
import { Glyph } from "./glyph.tsx";
import { postFlip } from "./local.ts";
import type { FlipResult, Mode } from "./local.ts";
import { readMatchedRows } from "./matchedRows.ts";
import type { MatchedRow } from "./matchedRows.ts";
import type { Runner } from "./runner.ts";
import { showValue } from "./showValue.ts";
import { websiteTexts } from "./websiteFlip.ts";
import { WebsiteFiles } from "./WebsiteFiles.tsx";
import { WritePreview, WriteResult } from "./WritePreview.tsx";

export type FlipPoster = (body: FlipRequest) => Promise<FlipResult>;

export type GhostAnswerProps = {
  room: Room;
  ghost: Ghost; // the named ghost
  attempts: Attempt[]; // every answer recorded on the function
  runner: Runner; // reads each input's arguments inside QuickJS
  mode: Mode;
  onBack: () => void; // reopens the flip
  onFiled?: (roomId: string, test: boolean) => void; // the handoff was written, local mode only
  postFlipFn?: FlipPoster; // a test passes a stub
};

// A request that takes longer than this shows Running….
const SLOW_MS = 500;

const postToServer: FlipPoster = (body) => postFlip(body, (url, init) => fetch(url, init));

export function GhostAnswer({
  room,
  ghost,
  attempts,
  runner,
  mode,
  onBack,
  onFiled,
  postFlipFn = postToServer,
}: GhostAnswerProps) {
  const heading = useRef<HTMLHeadingElement>(null);
  const headingId = useId();
  const [rows, setRows] = useState<MatchedRow[] | null>(null);
  const [view, setView] = useState<FlipView>({ kind: "idle" });
  const [slow, setSlow] = useState(false);
  const busy = useRef(false);
  const live = useRef(true);
  const slowTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const writeButton = useRef<HTMLButtonElement>(null);
  const refocus = useRef(false); // give focus back to Write the failing test after this render

  // Focus moves to the heading so a screen reader reads the new screen.
  useEffect(() => {
    heading.current?.focus();
  }, []);

  useEffect(() => {
    live.current = true;
    return () => {
      live.current = false;
      clearTimeout(slowTimer.current);
    };
  }, []);

  useEffect(() => {
    if (!refocus.current) return;
    refocus.current = false;
    writeButton.current?.focus();
  }, [view]);

  // One request at a time. A preview opens the Write_Preview. A write closes it.
  async function send(write: boolean) {
    if (busy.current) return;
    busy.current = true;
    if (write && view.kind === "preview") setView({ kind: "writing", reply: view.reply });
    if (!write) setView({ kind: "asking" });
    slowTimer.current = setTimeout(() => setSlow(true), SLOW_MS);
    let result: FlipResult;
    try {
      result = await postFlipFn(flipRequest(room.id, ghost.rule, attempts, write));
    } catch {
      result = { ok: false, written: [] };
    } finally {
      clearTimeout(slowTimer.current);
      busy.current = false;
    }
    // The files are on disk even if the screen moved on, so the filing counts.
    if (result.ok && write && mode === "local") {
      const test = filedTest(result.reply.written, room.name);
      if (test !== null) onFiled?.(room.id, test);
    }
    if (!live.current) return;
    setSlow(false);
    if (result.ok && !write) {
      setView({ kind: "preview", reply: result.reply });
      return;
    }
    refocus.current = true;
    setView(
      result.ok
        ? { kind: "written", written: result.reply.written, message: result.reply.message }
        : { kind: "failed", written: result.written },
    );
  }

  // The website builds both texts here and sends no request. A read that fails leaves
  // the button as it was, so the student can press it again.
  async function show() {
    if (busy.current) return;
    busy.current = true;
    setView({ kind: "asking" });
    slowTimer.current = setTimeout(() => setSlow(true), SLOW_MS);
    let texts: FlipTexts | null;
    try {
      texts = await websiteTexts(room, ghost, attempts, (text) => runner.read(text));
    } finally {
      clearTimeout(slowTimer.current);
      busy.current = false;
    }
    if (!live.current) return;
    setSlow(false);
    if (texts === null) {
      refocus.current = true;
      setView({ kind: "idle" });
      return;
    }
    setView({ kind: "website", texts });
  }

  function cancel() {
    if (busy.current) return;
    refocus.current = true;
    setView({ kind: "idle" });
  }

  const previewOpen = view.kind === "preview" || view.kind === "writing";

  // A reply that arrives after the props changed is dropped.
  useEffect(() => {
    let cancelled = false;
    void readMatchedRows(room, ghost, attempts, (text) => runner.read(text)).then((found) => {
      if (!cancelled) setRows(found);
    });
    return () => {
      cancelled = true;
    };
  }, [room, ghost, attempts, runner]);

  return (
    <section className="ghost-answer" aria-labelledby={headingId}>
      <h2 ref={heading} id={headingId} className="ghost-answer-title" tabIndex={-1}>
        You meant your ghost's answer.
      </h2>
      <p>Then the code holds your wrong idea too. Ghost Run will write a test from your answers.</p>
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
      <div className="ghost-answer-news" role="status" aria-live="polite">
        {rows !== null && rows.length > 0 && <MatchedTable rows={rows} />}
      </div>
      {!previewOpen && view.kind !== "website" && (
        <div className="ghost-answer-actions">
          {mode === "local" ? (
            <button
              ref={writeButton}
              type="button"
              className="check-button"
              disabled={view.kind === "asking"}
              onClick={() => void send(false)}
            >
              {view.kind === "asking" && slow ? "Running…" : "Write the failing test"}
            </button>
          ) : (
            <button
              ref={writeButton}
              type="button"
              className="check-button"
              disabled={view.kind === "asking"}
              onClick={() => void show()}
            >
              {view.kind === "asking" && slow ? "Running…" : "Show the failing test"}
            </button>
          )}
        </div>
      )}
      {view.kind === "website" && <WebsiteFiles name={room.name} texts={view.texts} />}
      {previewOpen && (
        <WritePreview
          reply={view.reply}
          writing={view.kind === "writing"}
          slow={slow}
          onWrite={() => void send(true)}
          onCancel={cancel}
        />
      )}
      <div className="ghost-answer-result" role="status" aria-live="polite">
        {(view.kind === "written" || view.kind === "failed") && (
          <WriteResult
            name={room.name}
            written={view.written}
            failed={view.kind === "failed"}
            message={view.kind === "written" ? view.message : undefined}
          />
        )}
      </div>
    </section>
  );
}

// Each Matched_Input: the arguments, the student's answer and the code's result.
export function MatchedTable({ rows }: { rows: MatchedRow[] }) {
  return (
    <table className="ghost-answer-table">
      <thead>
        <tr>
          <th scope="col">Input</th>
          <th scope="col">You</th>
          <th scope="col">The code</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <tr key={row.index}>
            <td>
              <code className="result-value">{row.args.map(showValue).join(", ")}</code>
            </td>
            <td>
              <code className="result-value">{showValue(row.answer)}</code>
            </td>
            <td>
              <code className="result-value">{showValue(row.real)}</code>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
