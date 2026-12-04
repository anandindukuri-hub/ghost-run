// The fast-check arbitrary for the Flip_Writer properties: a Room with one Ghost, the
// student's decoded answers and the decoded argument arrays for every input.
import fc from "fast-check";
import { decode, encode } from "../src/engine/encode.ts";
import { printValue } from "../src/engine/literal.ts";
import type { Ghost, Room, RuleId } from "../src/engine/types.ts";
import { valueArb } from "./value-arb.ts";

export type FlipCase = {
  room: Room;
  ghost: Ghost;
  answers: Map<number, unknown>; // decoded, by input index, only for answered inputs
  args: Map<number, unknown[]>; // decoded argument arrays, for every input index
};

export type FlipArbOptions = {
  results?: fc.Arbitrary<unknown>; // real results, ghost results and other answers
  code?: fc.Arbitrary<string>; // Ghost.before and Ghost.after
};

const RULES: RuleId[] = [
  "sort-numeric",
  "sort-copy",
  "assign-copy",
  "or-keeps-zero",
  "plus-adds",
  "slice-inclusive",
  "loop-bound",
  "div-floor",
  "map-parseint",
  "or-precedence",
];

export const identifierArb: fc.Arbitrary<string> = fc.oneof(
  fc.constantFrom("topScores", "subtract", "smart", "_x", "$y"),
  fc.stringMatching(/^[A-Za-z_$][A-Za-z0-9_$]{0,7}$/),
);

const part = fc.stringMatching(/^[a-z][a-z0-9-]{0,5}$/);
const fileArb: fc.Arbitrary<string> = fc
  .tuple(fc.array(part, { maxLength: 2 }), part, fc.constantFrom(".ts", ".tsx", ".js"))
  .map(([dirs, base, ext]) => ["src", ...dirs, base + ext].join("/"));

// One line of code. Some lines hold runs of backticks, for the fence property.
export const codeLineArb: fc.Arbitrary<string> = fc
  .array(
    fc.oneof(
      fc.constantFrom("  return ", "scores", ".sort()", "(a, b) => a - b", ";", " ", "${x}"),
      fc.integer({ min: 1, max: 7 }).map((n) => "`".repeat(n)),
    ),
    { maxLength: 8 },
  )
  .map((pieces) => pieces.join(""));

type GhostKind = "throw" | "same" | "differ";
type AnswerKind = "none" | "ghost" | "real" | "other";

type InputDraw = {
  args: unknown[];
  real: unknown;
  ghostKind: GhostKind;
  ghostOther: unknown;
  answerKind: AnswerKind;
  answerOther: unknown;
};

// The ghost agrees with the code ("same"), differs or throws. The answer copies the ghost,
// copies the code, is another value or is missing.
function inputArb(results: fc.Arbitrary<unknown>): fc.Arbitrary<InputDraw> {
  return fc.record({
    args: fc.array(valueArb, { minLength: 1, maxLength: 2 }),
    real: results,
    ghostKind: fc.constantFrom<GhostKind>("same", "differ", "throw"),
    ghostOther: results,
    answerKind: fc.constantFrom<AnswerKind>("ghost", "real", "other", "none"),
    answerOther: results,
  });
}

type Shell = {
  name: string;
  file: string;
  line: number;
  rule: RuleId;
  before: string;
  after: string;
  usedBy: number;
};

function buildCase(shell: Shell, draws: InputDraw[]): FlipCase {
  const inputs: string[] = [];
  const outputs: string[] = [];
  const ghostOutputs: (string | null)[] = [];
  const answers = new Map<number, unknown>();
  const args = new Map<number, unknown[]>();
  draws.forEach((draw, i) => {
    // The decoded forms are what the page and the server hold after a read.
    const decodedArgs = decode(encode(draw.args)) as unknown[];
    args.set(i, decodedArgs);
    inputs.push(printValue(decodedArgs));
    const realText = encode(draw.real);
    outputs.push(realText);
    const ghostText =
      draw.ghostKind === "throw" ? null : draw.ghostKind === "same" ? realText : encode(draw.ghostOther);
    ghostOutputs.push(ghostText);
    if (draw.answerKind === "ghost" && ghostText !== null) answers.set(i, decode(ghostText));
    else if (draw.answerKind === "real") answers.set(i, decode(realText));
    else if (draw.answerKind !== "none") answers.set(i, decode(encode(draw.answerOther)));
  });
  const arity = Math.max(...draws.map((draw) => draw.args.length));
  const params = Array.from({ length: arity }, (_, i) => ({ name: "p" + i, type: "unknown" }));
  const head = "export function " + shell.name + "(" + params.map((p) => p.name).join(", ") + ") {";
  const ghost: Ghost = {
    rule: shell.rule,
    line: shell.line + 1,
    before: shell.before,
    after: shell.after,
    bundle: "globalThis.__room = function () {};",
    outputs: ghostOutputs,
  };
  const room: Room = {
    id: shell.file + "#" + shell.name,
    file: shell.file,
    name: shell.name,
    line: shell.line,
    code: [head, shell.before, "}"].join("\n"),
    tier: "run",
    usedBy: shell.usedBy,
    params,
    returns: "unknown",
    bundle: "globalThis.__room = function () {};",
    inputs,
    outputs,
    ghosts: [ghost],
  };
  return { room, ghost, answers, args };
}

export function makeFlipArb(options: FlipArbOptions = {}): fc.Arbitrary<FlipCase> {
  const results = options.results ?? valueArb;
  const code = options.code ?? codeLineArb;
  const shell = fc.record({
    name: identifierArb,
    file: fileArb,
    line: fc.integer({ min: 1, max: 200 }),
    rule: fc.constantFrom(...RULES),
    before: code,
    after: code,
    usedBy: fc.nat({ max: 9 }),
  });
  return fc
    .tuple(shell, fc.array(inputArb(results), { minLength: 1, maxLength: 6 }))
    .map(([s, draws]) => buildCase(s, draws));
}

export const flipArb: fc.Arbitrary<FlipCase> = makeFlipArb();
