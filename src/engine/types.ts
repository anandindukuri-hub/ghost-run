// The data contract from structure.md. Types only.

export type RuleId =
  | "sort-numeric"
  | "sort-copy"
  | "assign-copy"
  | "or-keeps-zero"
  | "plus-adds"
  | "slice-inclusive"
  | "loop-bound"
  | "div-floor"
  | "map-parseint"
  | "or-precedence"
  | "compare-flip" // planted defense bugs only
  | "buggy-1978" // the 1978 room
  | "buggy-no-decrement"; // the 1978 room

export type RoomPack = {
  repo: string; // the analyzed repo's folder name, never a path
  commit?: string;
  generatedAt: string;
  rooms: Room[];
  defenseBugs?: DefenseBug[];
};

export type Room = {
  id: string; // "<repo relative file>#<function name>"
  file: string; // repo relative path
  name: string;
  line: number;
  code: string; // the function's source text
  tier: "run" | "read";
  why?: string; // plain words, only when tier is "read"
  usedBy: number; // how many functions call it
  changedByKiro?: string; // ISO time from the ledger, when known
  params: { name: string; type: string }[];
  returns: string; // declared return type text or "unknown"
  bundle?: string; // JavaScript that sets globalThis.__room to the function (tier "run" only)
  inputs: string[]; // argument list literals
  outputs?: string[]; // the real function's encoded result for each input
  ghosts: Ghost[];
  planted?: boolean; // a function planted for the demo
  startHere?: boolean; // shown in the example's "Start here" list
  codeAnswerOnly?: boolean; // the flip offers only "The code's answer" (the 1978 room)
};

export type Ghost = {
  rule: RuleId;
  line: number; // the changed line, in file numbering
  before: string;
  after: string;
  bundle: string;
  outputs?: (string | null)[]; // the ghost's encoded result for each input, null where it throws
};

export type DefenseBug = {
  roomId: string;
  rule: RuleId;
  line: number;
  code: string;
  bundle: string;
};
