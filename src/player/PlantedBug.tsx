// The Planted_Bug_Screen: a copy of one function with one hidden change. The student types
// an argument list. The copy and the code both run in the sandbox and the Expose_Check says
// whether the input tells them apart. Once it does, the band lights the changed line.
import { useEffect, useId, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import type { FormEvent } from "react";
import { changedLines, changeParts, exposeParts } from "../engine/expose.ts";
import type { ExposeResult, Part } from "../engine/expose.ts";
import { showInvisible } from "../engine/invisible.ts";
import { CodeBox } from "./CodeBox.tsx";
import { runExpose } from "./exposeFlow.ts";
import type { ExposeOutcome } from "./exposeFlow.ts";
import type { UsableBug } from "./pack.ts";
import { ResultWords } from "./ResultLine.tsx";
import type { Runner } from "./runner.ts";
import { showValue } from "./showValue.ts";

export type PlantedBugProps = {
  usable: UsableBug;
  runner: Runner;
  initialText: string; // "" or the Exposing_Input text
  onExposed: (text: string) => void;
  onBack: () => void; // the Functions button
};

// A check that takes longer than this shows Running….
const SLOW_MS = 500;

export function PlantedBug({ usable, runner, initialText, onExposed, onBack }: PlantedBugProps) {
  const { bug, room } = usable;
  const ready = useSyncExternalStore(runner.subscribe, runner.isReady, runner.isReady);
  const [text, setText] = useState(initialText);
  const [outcome, setOutcome] = useState<ExposeOutcome | null>(null);
  const [checking, setChecking] = useState(false);
  const [slow, setSlow] = useState(false);
  const live = useRef(false);
  const busy = useRef(false);
  const slowTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const codeWrap = useRef<HTMLDivElement>(null);
  const box = useRef<HTMLInputElement>(null);
  const askId = useId();

  const exposed = outcome !== null && outcome.kind === "checked" && outcome.result.exposed;
  const name = showInvisible(room.name);

  // A result that arrives after the student left is dropped.
  useEffect(() => {
    live.current = true;
    return () => {
      live.current = false;
      clearTimeout(slowTimer.current);
    };
  }, []);

  // When the band lights, scroll the code box so the band row is in view.
  useLayoutEffect(() => {
    if (!exposed) return;
    const pre = codeWrap.current?.querySelector<HTMLElement>(".code-box");
    const row = pre?.querySelector<HTMLElement>(".code-band");
    if (!pre || !row) return;
    const outer = pre.getBoundingClientRect();
    const inner = row.getBoundingClientRect();
    if (inner.top < outer.top) pre.scrollTop -= outer.top - inner.top;
    else if (inner.bottom > outer.bottom) pre.scrollTop += inner.bottom - outer.bottom;
  }, [exposed]);

  async function check() {
    if (!ready || busy.current || exposed) return;
    const typed = text;
    busy.current = true;
    setChecking(true);
    // Cleared first, so the same result twice is announced twice.
    setOutcome(null);
    slowTimer.current = setTimeout(() => setSlow(true), SLOW_MS);
    try {
      const result = await runExpose(runner, bug.bundle, room.bundle ?? "", typed);
      if (!live.current) return;
      setOutcome(result);
      if (result.kind === "checked" && result.result.exposed) {
        onExposed(typed);
        // Check goes away, so the focus stays on the box.
        box.current?.focus();
      }
    } finally {
      clearTimeout(slowTimer.current);
      busy.current = false;
      if (live.current) {
        setChecking(false);
        setSlow(false);
      }
    }
  }

  // A pressed Check turns disabled while it runs, so the box takes the focus.
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    box.current?.focus();
    void check();
  }

  const label = slow ? "Running…" : ready ? "Check" : "Starting the sandbox…";
  return (
    <main className="planted-screen">
      <header className="planted-header">
        <h1 className="planted-title">
          {"This copy of " + name + " from " + showInvisible(room.file) + " has one hidden change."}
        </h1>
        <button type="button" className="back-button" onClick={onBack}>
          Functions
        </button>
      </header>
      <p className="planted-ask" id={askId}>
        Find an input where the copy and the code give different results.
      </p>
      <div className="planted-code" ref={codeWrap}>
        <CodeBox
          label={"Copy of " + name}
          line={room.line}
          code={bug.code}
          band={exposed ? bug.line : undefined}
        />
      </div>
      <section className="question" aria-label="Question">
        <form className="question-form" onSubmit={submit}>
          <code className="question-call">{name + "("}</code>
          <input
            ref={box}
            type="text"
            className="answer-box"
            name="input"
            aria-labelledby={askId}
            value={text}
            readOnly={exposed}
            onChange={(event) => setText(event.target.value)}
            autoComplete="off"
            autoCapitalize="off"
            autoCorrect="off"
            spellCheck={false}
          />
          <code className="question-call">)</code>
          {!exposed && (
            <button type="submit" className="check-button" disabled={!ready || checking}>
              {label}
            </button>
          )}
        </form>
        <PlantedResult outcome={outcome} usable={usable} />
      </section>
    </main>
  );
}

type PlantedResultProps = { outcome: ExposeOutcome | null; usable: UsableBug };

// The live region stays in place so every new result is announced.
function PlantedResult({ outcome, usable }: PlantedResultProps) {
  const tone =
    outcome === null
      ? ""
      : outcome.kind !== "checked"
        ? " result-note"
        : outcome.result.exposed
          ? " result-right"
          : " result-wrong";
  return (
    <p className={"result" + tone} role="status" aria-live="polite">
      {outcome !== null &&
        (outcome.kind === "checked" ? (
          <Checked result={outcome.result} usable={usable} />
        ) : (
          <ResultWords outcome={outcome} />
        ))}
    </p>
  );
}

function Checked({ result, usable }: { result: ExposeResult; usable: UsableBug }) {
  const { bug, room } = usable;
  const change = result.exposed
    ? changeParts(bug.line, changedLines(room.code, bug.code, room.line, bug.line))
    : [];
  return (
    <>
      <strong className="result-state">
        <span className="result-mark" aria-hidden="true">
          {result.exposed ? "✓" : "✗"}
        </span>{" "}
        {result.exposed ? "Right" : "Not quite"}
      </strong>{" "}
      <Parts parts={exposeParts(result)} />
      {result.exposed && (
        <>
          {" "}
          <Parts parts={change} />
        </>
      )}
    </>
  );
}

function Parts({ parts }: { parts: Part[] }) {
  return (
    <>
      {parts.map((part, i) =>
        "value" in part ? (
          <code key={i} className="result-value">
            {showValue(part.value)}
          </code>
        ) : "code" in part ? (
          <code key={i} className="expose-code">
            {showInvisible(part.code)}
          </code>
        ) : (
          <span key={i}>{part.text}</span>
        ),
      )}
    </>
  );
}
