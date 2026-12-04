// Visible markers for invisible characters. The grader's where and the screen share this table.
const NAMED = new Map<string, string>([
  ["\u00A0", "<NBSP>"],
  ["\t", "<TAB>"],
  ["\n", "<LF>"],
  ["\r", "<CR>"],
  ["\u200B", "<ZWSP>"],
  ["\u200C", "<ZWNJ>"],
  ["\u200D", "<ZWJ>"],
  ["\uFEFF", "<BOM>"],
]);

// Unicode spaces and separators, control and format characters, but not the ordinary space.
// The u flag matches whole code points, so a character past U+FFFF gets one marker.
const INVISIBLE = /(?! )[\p{Z}\p{Cc}\p{Cf}]/gu;

// The same expression for one whole character, with no g flag so no lastIndex is kept.
const ONE_INVISIBLE = new RegExp(`^${INVISIBLE.source}$`, "u");

export function isInvisible(ch: string): boolean {
  return ONE_INVISIBLE.test(ch);
}

function marker(ch: string): string {
  const hex = ch.codePointAt(0)!.toString(16).toUpperCase().padStart(4, "0");
  return NAMED.get(ch) ?? `<U+${hex}>`;
}

export function showInvisible(text: string): string {
  return text.replace(INVISIBLE, (ch) => marker(ch));
}
