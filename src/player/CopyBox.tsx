// A box of code text with a Copy button. When the clipboard is not there or refuses,
// the box selects its text so the student can copy it with the keyboard.
import { useId, useRef } from "react";
import { copyOrSelect } from "./copyText.ts";

export type CopyBoxProps = { label?: string; text: string };

export function CopyBox({ label, text }: CopyBoxProps) {
  const box = useRef<HTMLPreElement>(null);
  const labelId = useId();

  function selectText() {
    const pre = box.current;
    if (pre === null) return;
    pre.focus();
    window.getSelection()?.selectAllChildren(pre);
  }

  function copy() {
    void copyOrSelect(navigator.clipboard, text, selectText);
  }

  // A region needs a name, so the box is a region only when it has a label.
  const access =
    label === undefined ? {} : { role: "region", "aria-labelledby": labelId };

  return (
    <div className="copy-box">
      <div className="copy-box-row">
        {label !== undefined && (
          <p id={labelId} className="copy-box-label">
            {label}
          </p>
        )}
        <button type="button" className="next-button copy-box-button" onClick={copy}>
          Copy
        </button>
      </div>
      <pre ref={box} className="copy-box-text" tabIndex={0} {...access}>
        {text}
      </pre>
    </div>
  );
}
