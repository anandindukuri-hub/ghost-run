// The function screen: the name and file, the code, then the question row. It asks the
// first input, checks the answer through the runner and shows the result.
import { useEffect, useId, useRef, useState, useSyncExternalStore } from "react";
import type { FormEvent } from "react";
import { showInvisible } from "../engine/invisible.ts";
import type { Room } from "../engine/types.ts";
import { FunctionList } from "./FunctionList.tsx";
import type { Outcome, Runner } from "./runner.ts";
import { showValue } from "./showValue.ts";

export type FunctionScreenProps = {
  room: Room; // the run function to show
  rooms: Room[]; // every function in the pack, for the Functions list
  runner: Runner; // the one runner for the page
  onOpen: (room: Room) => void; // called with a function picked from the list
};

// A check that takes longer than this shows Running….
const SLOW_MS = 500;

export function FunctionScreen({ room, rooms, runner, onOpen }: FunctionScreenProps) {
  const [listOpen, setListOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const listId = useId();
  // pack.ts does not check bundle, so a hand edited pack may leave it out or break it.
  const bundle = typeof room.bundle === "string" && room.bundle !== "" ? room.bundle : null;

  // Escape closes the open list and gives focus back to the Functions button.
  useEffect(() => {
    if (!listOpen) return;
    function onKey(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      setListOpen(false);
      button.current?.focus();
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [listOpen]);

  function pick(next: Room) {
    setListOpen(false);
    button.current?.focus();
    onOpen(next);
  }

  return (
    <main className="function-screen">
      <header className="function-screen-header">
        <div className="function-screen-title-row">
          <h1 className="function-screen-name">{room.name}</h1>
          <button
            ref={button}
            type="button"
            className="function-screen-list-button"
            aria-expanded={listOpen}
            aria-controls={listOpen ? listId : undefined}
            onClick={() => setListOpen((open) => !open)}
          >
            Functions
          </button>
        </div>
        <p className="function-screen-file">{room.file}</p>
      </header>
      {listOpen && (
        <div id={listId} className="function-screen-list">
          <FunctionList rooms={rooms} onOpen={pick} currentId={room.id} />
        </div>
      )}
      <CodeBox room={room} />
      {bundle === null ? (
        <p className="function-screen-note">This function has no code to run in this pack.</p>
      ) : room.inputs.length === 0 ? (
        <p className="function-screen-note">This function has no input to ask about yet.</p>
      ) : (
        // The key starts a fresh question, with no answer and no result, for each function.
        <Question
          key={room.id}
          name={room.name}
          bundle={bundle}
          input={room.inputs[0]}
          runner={runner}
        />
      )}
    </main>
  );
}

// One color, line numbers counted from Room.line. The pre keeps lines from wrapping.
function CodeBox({ room }: { room: Room }) {
  const lines = room.code.split(/\r?\n/);
  const width = String(room.line + lines.length - 1).length;
  return (
    <pre className="code-box" tabIndex={0} role="region" aria-label={"Code of " + room.name}>
      {lines.map((text, i) => (
        <span key={i} className="code-row">
          <span className="code-number">{String(room.line + i).padStart(width, " ")}</span>
          <span className="code-text">{text}</span>
          {i < lines.length - 1 ? "\n" : null}
        </span>
      ))}
    </pre>
  );
}

type QuestionProps = { name: string; bundle: string; input: string; runner: Runner };

function Question({ name, bundle, input, runner }: QuestionProps) {
  const ready = useSyncExternalStore(runner.subscribe, runner.isReady, runner.isReady);
  const [answer, setAnswer] = useState("");
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const [checking, setChecking] = useState(false);
  const [slow, setSlow] = useState(false);
  const live = useRef(false);
  const busy = useRef(false);
  const slowTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const askId = useId();

  // A result that arrives after the screen moved on is dropped.
  useEffect(() => {
    live.current = true;
    return () => {
      live.current = false;
      clearTimeout(slowTimer.current);
    };
  }, []);

  async function check() {
    if (!ready || busy.current) return;
    busy.current = true;
    setChecking(true);
    // Cleared first, so the same result twice is announced twice.
    setOutcome(null);
    slowTimer.current = setTimeout(() => setSlow(true), SLOW_MS);
    try {
      const next = await runner.check(bundle, input, answer);
      if (live.current) setOutcome(next);
    } finally {
      clearTimeout(slowTimer.current);
      busy.current = false;
      if (live.current) {
        setChecking(false);
        setSlow(false);
      }
    }
  }

  // Enter in the answer box submits the form, the same as Check.
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void check();
  }

  const label = slow ? "Running…" : ready ? "Check" : "Starting the sandbox…";
  return (
    <section className="question" aria-label="Question">
      <p className="question-ask" id={askId}>
        What does <code className="question-call">{name + "(" + callArgs(input) + ")"}</code>{" "}
        return?
      </p>
      <form className="question-form" onSubmit={submit}>
        <input
          type="text"
          className="answer-box"
          aria-labelledby={askId}
          value={answer}
          onChange={(event) => setAnswer(event.target.value)}
          autoComplete="off"
          autoCapitalize="off"
          autoCorrect="off"
          spellCheck={false}
        />
        <button type="submit" className="check-button" disabled={!ready || checking}>
          {label}
        </button>
      </form>
      <ResultLine outcome={outcome} />
    </section>
  );
}

// The text inside the literal's outer brackets: ["wait..."] gives "wait..." and [] gives "".
function callArgs(input: string): string {
  const text = input.trim();
  const inner = text.startsWith("[") && text.endsWith("]") ? text.slice(1, -1).trim() : text;
  return showInvisible(inner);
}

export type ResultLineProps = { outcome: Outcome | null }; // null before the first result

// The live region stays in place so every new result is announced.
export function ResultLine({ outcome }: ResultLineProps) {
  const tone =
    outcome === null
      ? ""
      : outcome.kind !== "graded"
        ? " result-note"
        : outcome.equal
          ? " result-right"
          : " result-wrong";
  return (
    <p className={"result" + tone} role="status" aria-live="polite">
      {outcome !== null && <ResultWords outcome={outcome} />}
    </p>
  );
}

function ResultWords({ outcome }: { outcome: Outcome }) {
  switch (outcome.kind) {
    case "graded":
      if (outcome.equal) {
        return (
          <>
            <strong className="result-state">
              <span className="result-mark" aria-hidden="true">
                ✓
              </span>{" "}
              Right
            </strong>{" "}
            The code returned <Value value={outcome.result} />.
          </>
        );
      }
      return (
        <>
          <strong className="result-state">
            <span className="result-mark" aria-hidden="true">
              ✗
            </span>{" "}
            Not quite
          </strong>{" "}
          You said <Value value={outcome.answer} />. The code returned{" "}
          <Value value={outcome.result} />. <Where where={outcome.where ?? ""} />
        </>
      );
    case "timeout":
      return <>Stopped after 2 seconds. This input runs too long or forever.</>;
    case "twoAnswers":
      return <>This function gave two different answers. It is not graded.</>;
    case "failed":
      return (
        <>
          Nothing is graded. The code stopped with this error:{" "}
          <code className="result-error">{showInvisible(outcome.message)}</code>
        </>
      );
    case "unreadable":
      return <>{showInvisible(outcome.message)}</>;
    case "answerTimeout":
      return <>Stopped after 3 seconds. Your answer runs too long or forever.</>;
  }
}

function Value({ value }: { value: unknown }) {
  return <code className="result-value">{showValue(value)}</code>;
}

// The grader's where is already marked. Empty means the values differ as a whole.
function Where({ where }: { where: string }) {
  if (where === "") return <span className="result-where">The whole value differs.</span>;
  return (
    <span className="result-where">
      The first difference is at <code className="result-path">{"result" + where}</code>.
    </span>
  );
}
