// The code in one color with line numbers counted from line. The pre keeps lines from
// wrapping. An optional band, in file numbering, lights one row.
export type CodeBoxProps = { label: string; line: number; code: string; band?: number };

export function CodeBox({ label, line, code, band }: CodeBoxProps) {
  const lines = code.split(/\r?\n/);
  const width = String(line + lines.length - 1).length;
  const banded = band === undefined ? -1 : band - line;
  return (
    <pre className="code-box" tabIndex={0} role="region" aria-label={label}>
      {lines.map((text, i) => (
        <span key={i} className={i === banded ? "code-row code-band" : "code-row"}>
          <span className="code-number">{String(line + i).padStart(width, " ")}</span>
          <span className="code-text">{text}</span>
          {i < lines.length - 1 ? "\n" : null}
        </span>
      ))}
    </pre>
  );
}
