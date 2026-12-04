// The flip: "Which one did you mean?" above the two buttons. A codeAnswerOnly function
// gets only "The code's answer" and no question.
import { useId } from "react";

// What the student picked: the code's answer or their ghost's answer.
export type FlipChoice = "code" | "ghost";

export type FlipProps = {
  codeAnswerOnly: boolean;
  onPick: (choice: FlipChoice) => void;
};

export function Flip({ codeAnswerOnly, onPick }: FlipProps) {
  const questionId = useId();
  const code = (
    <FlipButton
      label="The code's answer"
      line="The code is right. Beat my ghost on two more inputs."
      onPick={() => onPick("code")}
    />
  );
  if (codeAnswerOnly) return <div className="flip">{code}</div>;
  return (
    <div className="flip" role="group" aria-labelledby={questionId}>
      <p className="flip-question" id={questionId}>
        Which one did you mean?
      </p>
      <div className="flip-buttons">
        {code}
        <FlipButton
          label="My ghost's answer"
          line="The code has the bug. Get the failing test."
          onPick={() => onPick("ghost")}
        />
      </div>
    </div>
  );
}

type FlipButtonProps = { label: string; line: string; onPick: () => void };

// The label names the button and its one line under it describes it.
function FlipButton({ label, line, onPick }: FlipButtonProps) {
  const labelId = useId();
  const lineId = useId();
  return (
    <button
      type="button"
      className="flip-button"
      aria-labelledby={labelId}
      aria-describedby={lineId}
      onClick={onPick}
    >
      <span className="flip-label" id={labelId}>
        {label}
      </span>
      <span className="flip-line" id={lineId}>
        {line}
      </span>
    </button>
  );
}
