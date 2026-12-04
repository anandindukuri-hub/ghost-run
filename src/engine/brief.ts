import type { RoomPack } from "./types.ts";

export type Prediction = { roomId: string; index: number; right: boolean };

export type BriefFacts = {
  predictions: Prediction[]; // in answer order
  planted: { roomId: string; found: boolean } | null; // null when the pack has no usable defense bug
  filed: { roomId: string; test: boolean }[]; // one per function, in first filed order
};

export type LinkTarget = { kind: "function"; roomId: string; index: number } | { kind: "planted" };

export type BriefPart = { text: string; link?: LinkTarget };

export type BriefLine = {
  id: "predictions" | "planted" | "filed" | "review";
  parts: BriefPart[];
  link?: LinkTarget; // set when the whole line is one link
};

export const REVIEW_LIMIT = 3;

export function lineText(line: BriefLine): string {
  return line.parts.map((part) => part.text).join("");
}

export function joinNames(names: string[]): string {
  if (names.length <= 1) return names.join("");
  return `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
}

export function buildBrief(facts: BriefFacts, pack: RoomPack): BriefLine[] {
  const names = new Map(pack.rooms.map((room) => [room.id, room.name]));
  const lines: BriefLine[] = [predictionsLine(facts.predictions)];
  if (facts.planted !== null) {
    const text = facts.planted.found ? "1 planted bug found." : "0 planted bugs found.";
    lines.push({ id: "planted", parts: [{ text }], link: { kind: "planted" } });
  }
  const filed = filedLine(facts, names);
  if (filed !== null) lines.push(filed);
  const review = reviewLine(facts.predictions, names);
  if (review !== null) lines.push(review);
  return lines;
}

function predictionsLine(predictions: Prediction[]): BriefLine {
  if (predictions.length === 0) return { id: "predictions", parts: [{ text: "No predictions yet." }] };
  const right = predictions.filter((p) => p.right).length;
  const total = predictions.length;
  const word = total === 1 ? "prediction" : "predictions";
  const target = predictions.find((p) => !p.right) ?? predictions[0];
  return {
    id: "predictions",
    parts: [{ text: `${right} of ${total} ${word} right.` }],
    link: { kind: "function", roomId: target.roomId, index: target.index },
  };
}

// A name links to its function's first wrong Prediction, else to its first input.
function nameLink(roomId: string, predictions: Prediction[]): LinkTarget {
  const wrong = predictions.find((p) => p.roomId === roomId && !p.right);
  return { kind: "function", roomId, index: wrong ? wrong.index : 0 };
}

function filedLine(facts: BriefFacts, names: Map<string, string>): BriefLine | null {
  const kept = facts.filed.filter((f) => names.has(f.roomId));
  if (kept.length === 0) return null;
  const one = kept.length === 1;
  const parts: BriefPart[] = [
    { text: one ? "1 bug filed from your answer (" : `${kept.length} bugs filed from your answers (` },
  ];
  kept.forEach((f, i) => {
    if (i > 0) parts.push({ text: "; " });
    parts.push({ text: names.get(f.roomId) ?? "", link: nameLink(f.roomId, facts.predictions) });
    if (f.test) parts.push({ text: ", test added" });
  });
  parts.push({ text: ")." });
  return { id: "filed", parts };
}

function reviewLine(predictions: Prediction[], names: Map<string, string>): BriefLine | null {
  const weak = new Map<string, { id: string; wrong: number; first: number }>();
  predictions.forEach((p, place) => {
    if (p.right || !names.has(p.roomId)) return;
    const seen = weak.get(p.roomId);
    if (seen) seen.wrong += 1;
    else weak.set(p.roomId, { id: p.roomId, wrong: 1, first: place });
  });
  if (weak.size === 0) return null;
  const ids = [...weak.values()]
    .sort((a, b) => b.wrong - a.wrong || a.first - b.first)
    .slice(0, REVIEW_LIMIT)
    .map((w) => w.id);
  const parts: BriefPart[] = [{ text: "Review tonight: " }];
  ids.forEach((id, i) => {
    if (i > 0) parts.push({ text: i === ids.length - 1 ? " and " : ", " });
    parts.push({ text: names.get(id) ?? "", link: nameLink(id, predictions) });
  });
  parts.push({ text: "." });
  return { id: "review", parts };
}
