// The About panel over the home page: how Ghost Run works, what is real, the rules and
// where the idea comes from. A modal dialog that Escape or Close shuts.
import { useEffect, useId, useRef } from "react";
import { RULE_CARDS } from "../engine/rules.ts";
import { REPO_URL } from "./copy.ts";

export type AboutProps = { onClose: () => void };

const STEPS = [
  "Pick a function. Ghost Run asks what it returns for one input.",
  "Give your answer. Ghost Run runs the real code in a sandbox in your browser and grades it.",
  "Make the same mistake twice and your ghost appears: your wrong idea as code beside the real code.",
  "Say which one you meant. If it was the code's answer, beat your ghost. If it was yours, Ghost Run writes the failing test for the bug.",
];

const REAL = [
  "Every grade comes from running the code in a sandbox. No AI model grades anything.",
  'Functions marked "Planted for the demo" hold a bug put there on purpose.',
];

const INSPIRED =
  "Inspired by BUGGY (Brown and Burton, 1978). Borrow without decrement is from Brown and VanLehn (1980).";

export function About({ onClose }: AboutProps) {
  const titleId = useId();
  const panel = useRef<HTMLDivElement>(null);

  // On open, focus moves to the panel's first control.
  useEffect(() => {
    panel.current?.querySelector<HTMLElement>("button, a[href]")?.focus();
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.preventDefault();
      onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div className="about-backdrop">
      <div ref={panel} className="about-panel" role="dialog" aria-modal="true" aria-labelledby={titleId}>
        <div className="about-head">
          <h2 id={titleId} className="about-title">
            About
          </h2>
          <button type="button" className="about-close" onClick={onClose}>
            Close
          </button>
        </div>

        <ol className="about-group">
          {STEPS.map((step, i) => (
            <li key={step} className="about-row about-step">
              <span className="about-step-number" aria-hidden="true">
                {String(i + 1)}
              </span>
              <span>{step}</span>
            </li>
          ))}
        </ol>

        <div className="about-lines">
          {REAL.map((line) => (
            <p key={line}>{line}</p>
          ))}
        </div>

        <ul className="about-group">
          {Object.entries(RULE_CARDS).map(([id, card]) => (
            <li key={id} className="about-row about-rule">
              <span className="about-rule-wrong">{"Your ghost: " + card.wrong}</span>
              <span className="about-rule-truth">{card.truth}</span>
            </li>
          ))}
        </ul>

        <p className="about-source">{INSPIRED}</p>
        <p>
          <a className="about-link" href={REPO_URL}>
            See the code
          </a>
        </p>
      </div>
    </div>
  );
}
