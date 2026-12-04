// The result line under the answer row. It words each way a check can end.
import { showInvisible } from "../engine/invisible.ts";
import type { Outcome } from "./runner.ts";
import { showValue } from "./showValue.ts";

// A check ends with the runner's outcome, or stale when the live real result differs
// from the prepared one and nothing is graded.
export type ScreenOutcome = Outcome | { kind: "stale" };

export type ResultLineProps = { outcome: ScreenOutcome | null }; // null before the first result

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

export function ResultWords({ outcome }: { outcome: ScreenOutcome }) {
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
    case "stale":
      return <>This function gave a different answer here than when it was prepared.</>;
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
