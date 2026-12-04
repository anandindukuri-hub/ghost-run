// "Beat your ghost": the step line while it runs and the "Ghost beaten" banner after
// the right answers, with the student's answers beside the ghost's wrong ones.
import { decode } from "../engine/encode.ts";
import { callArgs } from "./callText.ts";
import { Glyph } from "./glyph.tsx";
import { showValue } from "./showValue.ts";

export type BeatStepProps = {
  step: number; // the current input's place in the beat, from 0
  total: number; // how many inputs the beat asks
};

export function BeatStep({ step, total }: BeatStepProps) {
  const need = total === 1 ? "One right answer beats your ghost." : "Two right answers beat your ghost.";
  return (
    <div className="beat-step">
      <p className="beat-title">
        <Glyph />
        Beat your ghost
      </p>
      <p>{"Input " + (step + 1) + " of " + total + ". " + need}</p>
    </div>
  );
}

export type BeatenRow = {
  input: string; // the argument list literal
  answer: string; // the student's right answer, encoded
  ghost: string | null; // the ghost's result there, encoded, or null when it threw
};

export function GhostBeaten({ rows }: { rows: BeatenRow[] }) {
  return (
    <section className="ghost-beaten" aria-label="Ghost beaten">
      <h2 className="ghost-beaten-title">
        <Glyph size={32} trail />
        Ghost beaten
      </h2>
      <table className="ghost-beaten-table">
        <thead>
          <tr>
            <th scope="col">Input</th>
            <th scope="col">
              You{" "}
              <span className="beaten-right">
                <span aria-hidden="true">✓</span> Right
              </span>
            </th>
            <th scope="col">
              Your ghost{" "}
              <span className="beaten-wrong">
                <span aria-hidden="true">✗</span> Not quite
              </span>
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row, i) => (
            <tr key={i}>
              <td>
                <code className="result-value">{callArgs(row.input)}</code>
              </td>
              <td>
                <code className="result-value">{showValue(decode(row.answer))}</code>
              </td>
              <td>
                {row.ghost === null ? (
                  "Error"
                ) : (
                  <code className="result-value">{showValue(decode(row.ghost))}</code>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
