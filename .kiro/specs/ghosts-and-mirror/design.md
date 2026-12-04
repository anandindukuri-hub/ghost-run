# Design Document

## Overview

This design builds the second slice of Ghost Run: the ghost and the mirror. It takes the room pack the first slice (`run-and-grade`) writes with empty `ghosts` lists and unset `outputs` and it fills those fields at analysis time, then reads them in the player to show the student's wrong idea as code beside the real code.

The slice has five parts, built in the order the requirements set:

1. The ghost rules and the rule cards. `tools/ghosts.ts` turns one wrong idea into a single text splice over the TypeScript AST. `src/engine/rules.ts` holds the plain words card for each rule id.
2. The input generator. `tools/inputs.ts` builds candidate inputs, runs the real function and each ghost inside QuickJS, keeps the inputs that prove each ghost and fills `Room.outputs` and `Ghost.outputs`.
3. The fitter. `src/engine/fit.ts` names the student's ghost from their wrong answers and picks the next input that tells the live ideas apart.
4. The mirror and the screens. `src/player` shows the ghost beside the code, the flip, the answers table and the finish banner.
5. The 1978 room. `public/examples/buggy-1978.json` is a hand written pack with `subtract` and its two historical bug ghosts, shown in the 1978 terminal skin.

The data contract in structure.md stays byte for byte the same. This slice only fills fields the first slice already defined on `Room` and `Ghost`. No field is added or removed. Every name the first slice defines is reused unchanged. Where this slice needs something new, the design names it and says which file holds it.

Build order matters for the tasks phase. The rules `sort-numeric` and `or-precedence` come first. The input generator, the fitter, the next input and the mirror are proven on those two rules. Then the 1978 room is wired end to end. Then the answers table is built in its own step. The four extra rules come last in this order: `plus-adds` first because a planted demo function needs it, then `sort-copy`, then `slice-inclusive`, then `or-keeps-zero`. The rule registry in `tools/ghosts.ts` is designed so a rule can be added at its fixed slot without touching the others.

Out of scope for this slice: the brief, the mock defense, the MCP server, local mode, hooks and the failing test that `My ghost's answer` leads to. The `My ghost's answer` screen stops at the handoff line. The next spec writes the test.

### Research findings

- `smart` in `src/components/kit/typo.ts` of the crosscheck-demo repo is a chain of `.replace(...)` calls over string literals and regular expressions. No rule in this slice matches it: it has no `x.sort()`, no `a + b + c || d`, no `v || fallback`, no two argument `slice` or `substring`, no `a + b` with a string side and no `||` operator at all (the `|` characters sit inside regular expression literals, not JavaScript expressions). So `smart` keeps an empty `ghosts` list. This is expected: the slice proves the ghost path on `topScores` and the 1978 room, not on `smart`.
- `topScores` in `src/lib/leaderboard.ts` is the one planted file today. Line 1 is `// ghost-run: planted`, line 2 is `export function topScores(scores: number[]) {` and line 3 is `  return scores.sort().reverse();`. Only `sort-numeric` applies, at the `scores.sort()` call on line 3, so its ghost `line` is 3.
- The planted function that needs `plus-adds` is not in the demo repo yet. `partySize(adults: string, kids: string) { return adults + kids; }` is a test fixture only (Requirement 7.3). The design never invents a demo function for it.
- fast-check 4.11.0 (the version tech.md pins) exposes `sample(generator, params)` where `params` may be `{ numRuns, seed }`. With a fixed `seed` the draw is repeatable. Requirement 13.3 uses `sample` with the seed `20261204` to draw 200 more argument lists. Content was rephrased for compliance with licensing restrictions. Source: [fast-check runners docs](https://fast-check.dev/docs/core-blocks/runners/).
- The first slice already loads QuickJS in Node through `tools/node-sandbox.ts` with the wasmfile variant and runs bundles through `runInSandbox` in `src/engine/sandbox.ts`. This slice reuses both. The first slice deliberately left `outputs` unset and noted that spec 2 would fill it through the same path. This design does exactly that.

## Decisions

These settle the open points the requirements leave to design. Each is consistent with the requirements. Where a default would contradict a requirement, the design says so and does not apply it.

1. **Ghost order in a room.** The Analyzer runs the rules in one fixed order and `Room.ghosts` keeps that order, as Requirement 8.4 requires (the room order is the order the Analyzer adds the ghosts). The fixed order is the user's rule list: `sort-numeric`, `or-precedence`, `sort-copy`, `slice-inclusive`, `or-keeps-zero`, `plus-adds`. This order drives the `Wrong idea 1`, `Wrong idea 2` column headings (Requirement 29.2) and the fairness tie break in Requirement 15.13. The 1978 room is hand written and sets its own ghost order (`buggy-1978` then `buggy-no-decrement`, Requirement 33.1), so the rule order never touches it.

2. **Which functions the rules run on.** Rules run only on functions whose tier is `"run"`, because a ghost's bundle is built the same way as the real function's bundle (Requirement 8.2) and only a run function has a bundle. Requirement 37 drops a ghost whose bundle fails to build (Requirement 37.1) and every ghost of a function that turns `"read"` under Requirement 14 after its real runs all fail (Requirement 37.2), then continues with the other ghosts and functions (Requirement 37.4). Requirement 16.4 names four drop reasons for the count of ghosts dropped: a ghost whose bundle fails to build, a ghost dropped under Requirement 13 after the 200 more argument lists, a ghost dropped under Requirement 15 for fewer than 2 Witnesses among the kept inputs and the ghosts of a function set to `"read"` under Requirement 14. A ghost that meets more than one of these reasons counts once (Requirement 16.6). The count of ghosts proven is the ghosts that remain in a room after the kept inputs are chosen (Requirement 16.5). Proven plus dropped equals the ghosts the rules found: one ghost for each rule that applies to a function under Requirement 8.1, counted before any drop under Requirement 13, Requirement 15 or Requirement 37 (Requirement 16.5).

3. **How a ghost's `null` takes part in comparisons.** A ghost stores `null` in `Ghost.outputs` at a position where its run was a Ghost_Throw (Requirement 15.5). A student's answer is always a real value, because the Answer_Reader returns one value. So a `null` never equals a student's answer and counts as a miss for that ghost (Requirements 20.2, 29.7). A `null` is never a Witness, since a Witness needs the ghost to return (Requirement 13.1). A `null` never counts as the ghost differing from the real function for the Rerun_Test's two Witnesses check (Requirement 17.5). In `nextInput`, every idea whose result on an input is `null` falls into one shared group, because `null` cannot be graded as a value (Requirement 20.3). The real function never contributes a `null`, since kept inputs are only those where the real function returns (Requirement 12.3).

4. **The rerun budget and ghost timeouts.** A ghost stored as `null` after a 200 ms timeout on a generated input could return if it were rerun under the default 2000 ms budget, which would fail Requirement 17.8. So the Rerun_Test runs each input under the same budget the Analyzer used for it: the sandbox default budget for inputs that the pack's `examples/inputs/<repo>.json` lists as prepared and 200 ms for every other input. Remaining risk: a ghost whose real run time sits close to a budget could cross the timeout line between the analysis machine and the rerun machine, which would flip a stored value and a stored `null`; the fixed per input budget narrows this window but does not remove machine to machine timing sensitivity. In this slice the only committed pack with stored outputs and ghosts is `buggy-1978.json`, whose runs finish far under either budget, so the risk is latent here.

5. **The real function's failures for Requirement 14.** A real function whose runs end in `"error"`, `"timeout"` or `"memory"` on every one of its inputs is set to tier `"read"`, with the plain message of the first failure as the `why` reason. The first failure is the failure on the first input in input order, where input order for that function is the prepared inputs in file order followed by the generated candidate argument lists in the order the Input_Generator built them (Requirement 14.2). This does not contradict Requirement 14: Requirement 12.4 already drops any input where the real function "does not return", which covers every failure kind. Requirement 14's user story is about a function that cannot run on any of its inputs. So "throws on every one of its inputs" in Requirement 14.1 is read as "fails to return on every one of its inputs". The Ghost_Throw glossary note that keeps the broad throw meaning to ghosts only does not narrow Requirement 14, because Requirement 14 speaks about the real function, not about a ghost.

6. **Input identity under Requirement 15.12.** To decide whether two argument list literals are the same input, the Input_Generator reads each literal into its argument array the same way the first slice reads a value: it evaluates the literal with the Encoder snippet inside QuickJS through `tools/node-sandbox.ts`, decodes the result and compares the two argument arrays with `grade(expected, answer)`. When `grade` reports them equal, the two inputs count as the same input for Requirements 15.7 and 15.8. The kept input's own runs then decide its Witness status. This evaluates only data literals, never repo code. It still runs inside QuickJS, so the rule that repo code runs only inside QuickJS holds.

Two more settlements the requirements leave open:

7. **The shortest new Witness (Requirement 13.4).** When the 200 draw adds new Witnesses, "shortest" means the fewest characters in the argument list literal text, with ties broken by the order `sample` returned the draws. This is deterministic because the seed is fixed.

8. **fast-check inside a tool.** Requirement 13.3 makes the Input_Generator call `sample`, so `tools/inputs.ts` imports fast-check. tech.md frames fast-check as the test library; this is the one tool that also uses it, at analysis time, as the requirement directs. The engine guard only restricts `src/engine`, so a fast-check import in `tools/` is allowed.

## Architecture

```mermaid
flowchart LR
  subgraph tools["tools/ (Node only)"]
    AN["analyze.ts (from slice 1,\nextended here)"]
    GH["ghosts.ts (new)"]
    IN["inputs.ts (new)"]
    BU["bundle.ts (from slice 1)"]
    NS["node-sandbox.ts (from slice 1)"]
  end
  subgraph engine["src/engine/ (pure)"]
    RU["rules.ts (new)"]
    FI["fit.ts (new)"]
    GR["grade.ts (from slice 1)"]
    EC["encode.ts (from slice 1)"]
    SB["sandbox.ts (from slice 1)"]
    TY["types.ts (from slice 1,\nunchanged)"]
  end
  subgraph player["src/player/ (React + Worker)"]
    FS["FunctionScreen.tsx\n(from slice 1, extended)"]
    MI["Mirror.tsx (new)"]
    AT["AnswersTable.tsx (new)"]
    GL["glyph.tsx (new)"]
    RN["runner.ts (from slice 1)"]
    SV["showValue.ts (from slice 1)"]
  end
  PK1978[("public/examples/\nbuggy-1978.json (new)")]
  RT["tests/rerun.test.ts (new)"]

  AN --> GH
  AN --> IN
  GH --> RU
  AN --> BU
  IN --> NS
  IN --> GR
  NS --> SB
  SB --> EC
  FS --> FI
  FS --> MI
  FS --> AT
  FS --> RN
  FS --> SV
  MI --> RU
  MI --> GL
  AT --> GL
  FI --> GR
  FS --> PK1978
  RT --> NS
  RT --> GR
```

Boundaries that never bend, carried from the first slice:

- `src/engine` uses no DOM, no Node APIs and no network. The new engine files `rules.ts` and `fit.ts` import only relative paths. `rules.ts` imports nothing but its own type. `fit.ts` imports `grade.ts` and `types.ts`. Neither imports fast-check, so the engine guard passes. The property tests for the fitter live in a `.test.ts` file, which the engine guard exempts.
- Repo code runs only inside QuickJS. The Input_Generator and the Rerun_Test both run through `tools/node-sandbox.ts`, which loads the wasmfile variant. No bundle runs in plain Node.
- The Analyzer writes nothing into the analyzed repo. It only reads it and writes the pack to the `--out` path.
- The player fetches only `/examples/*.json` from its own origin.

### Data flow

Analysis time, in `tools/`:

1. `analyze.ts` runs the first slice's walk, parse, import, tier and bundle steps, which give each run function its source and its real bundle.
2. For each run function, `ghosts.ts` returns the splice for every rule that applies, in the fixed rule order. `analyze.ts` adds one `Ghost` per splice with its `rule`, `line`, `before` and `after`. It builds that ghost's bundle with `bundle.ts` from the function source with the one splice applied (Requirement 8).
3. `inputs.ts` builds candidate inputs for each function, runs the real function and each ghost inside QuickJS, keeps the inputs that prove each ghost (two Witnesses), fills `Room.outputs` and each kept `Ghost.outputs`, drops ghosts with fewer than two Witnesses and flips a function to `"read"` when its real runs all fail (Requirements 10 through 15).
4. `pack.ts` writes the `RoomPack`, now with filled ghosts and outputs. `analyze.ts` prints the extended summary line (Requirement 16).

Player time, in the browser:

1. The app loads a pack and opens a function. The Function_Screen shows the room's first input (Requirement 22.1).
2. On each prediction, the first slice's `runner.ts` runs the real bundle twice and grades the typed answer against the decoded result. The Function_Screen records the attempt with each ghost's stored result from `Ghost.outputs` at the input's position (Requirement 18).
3. After each wrong answer, `fit.ts` is asked whether one ghost fits. When one fits, the Mirror shows the real code beside the ghost with the changed line as one band, the split badge, the rule card and the flip (Requirements 19, 24, 25, 26).
4. `nextInput` picks the next input to tell the live ideas apart (Requirement 20). The Answers_Table lists every answered input with a column for each ghost (Requirements 28, 29).
5. The 1978 room is hand written data read by the same screens. The Function_Screen detects it by the `buggy-1978` rule id and shows the 1978 terminal skin and the room card (Requirements 32, 35).

The Rerun_Test reruns every committed pack except `local-*` inside QuickJS and checks the stored outputs and ghost outputs (Requirement 17).

## Components and Interfaces

The components follow the five parts and the build order. Types are shown in TypeScript. Every type from the first slice (`Room`, `Ghost`, `RuleId`, `RunResult`, `GradeResult` and the rest) is imported from `src/engine/types.ts` or its home module and never redefined.

### Part A: the ghost rules and the rule cards

#### tools/ghosts.ts (new)

Each rule is a small function over the TypeScript AST that finds the spots where one wrong idea would change the code and returns a splice for the first spot in source order. A rule returns `null` when the idea does not apply.

```ts
import type ts from "typescript";
import type { RuleId } from "../src/engine/types.ts";

// One changed spot, in file line numbering (the same numbering as Room.line and Room.code).
export type Splice = { line: number; before: string; after: string };

// A rule reads the function node and the source file and returns one splice or null.
export type Rule = (fn: ts.FunctionLikeDeclaration, source: ts.SourceFile) => Splice | null;

// The fixed rule order. Room.ghosts keeps this order (Decision 1).
export const RULES: { id: RuleId; rule: Rule }[];

// Run every rule on one function in RULES order and return the splices that apply.
export function ghostsFor(fn: ts.FunctionLikeDeclaration, source: ts.SourceFile): { id: RuleId; splice: Splice }[];

// Apply one splice to the function source text: replace the single line at splice.line
// (counted from Room.line) with splice.after. Used to build a ghost's bundle source.
export function applySplice(code: string, roomLine: number, splice: Splice): string;
```

- A rule reads the AST with the TypeScript compiler API and does no type checking (Requirement 1.6), the same compiler API the first slice's `tools/parse.ts` uses.
- `line` is the file line of the changed line, counted from 1, in the same numbering as `Room.line` and `Room.code` (Requirement 1.2). `before` is that line as written and `after` is that line after the one change (Requirement 1.1).
- When an idea applies at more than one spot, the rule changes the first spot in source order (Requirements 1.3, 1.4). When it does not apply, the rule returns `null` (Requirement 1.5).
- `applySplice` replaces exactly the one line. The Analyzer feeds the result to `bundle.ts` to build the ghost bundle, so `Ghost.line` comes from the splice and never from the separately built bundle (Requirement 8.5).

The six rules this slice ships, built in the order the build plan sets:

| Rule id | Applies when | The one line becomes |
| --- | --- | --- |
| `sort-numeric` | a call `x.sort()` has no comparator argument (Requirement 2.1) | `x.sort()` becomes `x.sort((a, b) => a - b)` (Requirement 2.2) |
| `or-precedence` | an expression has the form `a + b + c \|\| d` (Requirement 3.1) | the or binds only the last added term, as `a + b + (c \|\| d)` (Requirement 3.2) |
| `sort-copy` | the result of `x.sort(...)` is used as a value and the same `x` is used again later (Requirement 4.1) | `x.sort(...)` becomes `[...x].sort(...)` (Requirement 4.2) |
| `slice-inclusive` | a call `s.slice(a, b)` or `s.substring(a, b)` has two arguments (Requirement 5.1) | the second argument rule below |
| `or-keeps-zero` | an expression `v \|\| fallback` (Requirement 6.1) | `v \|\| fallback` becomes `v ?? fallback` (Requirement 6.2) |
| `plus-adds` | an expression `a + b` where one side is a parameter typed string, a string literal or a template literal (Requirement 7.1) | `a + b` becomes `Number(a) + Number(b)` (Requirement 7.2) |

The `slice-inclusive` second argument rule (Requirements 5.2 through 5.5):

- When the second argument is the literal `-1`, the call is reduced to `s.slice(a)` (Requirement 5.3).
- When the second argument is a negative number literal other than `-1`, it is replaced by that argument plus 1 (Requirement 5.4).
- When the second argument is anything else (a name, an expression or a non negative literal), it is replaced by that argument plus 1, so `s.slice(0, n)` becomes `s.slice(0, n + 1)` (Requirement 5.2).
- When the argument that gets `+ 1` is neither a name nor a number literal, it is wrapped in parentheses first (Requirement 5.5).

`sort-numeric` and `or-precedence` are built first and prove the whole path. The four extra rules are added later at their fixed slots in `RULES`: `plus-adds`, then `sort-copy`, then `slice-inclusive`, then `or-keeps-zero`.

#### src/engine/rules.ts (new)

Holds the plain words card for each rule id and the 1978 room card text. Pure data plus the one lookup `cardFor`, no imports but its own type.

```ts
import type { RuleId } from "./types.ts";

export type RuleCard = { wrong: string; truth: string; fix: string };

// A card for each rule id that has one, keyed by an inline union of those ids.
// During the build the union holds only the ids built so far. It ends at the
// eight rule ids in Requirement 9.1, shown here.
export const RULE_CARDS: Record<
  | "sort-numeric" | "or-precedence" | "sort-copy" | "slice-inclusive"
  | "or-keeps-zero" | "plus-adds" | "buggy-1978" | "buggy-no-decrement",
  RuleCard
>;

// The card for a rule that has one and undefined otherwise.
export function cardFor(rule: RuleId): RuleCard | undefined;

// The 1978 room's own card text (Requirement 35.2, 35.3). Kept here, not in the pack.
export const ROOM_1978_CARD: string;
```

The exact card text for each rule id is fixed by Requirements 9.2 through 9.9 and is listed in Data Models. Every card follows quality.md: no em dash, no en dash and no comma directly before "and" or "or" (Requirement 9.10). `ROOM_1978_CARD` holds the text of Requirement 35.2 so the room card text stays out of the pack and the `RoomPack`, `Room` and `Ghost` types gain no field (Requirements 35.3, 35.4).

`RULE_CARDS` is typed as a record over the rule ids that have a card, not over the full `RuleId`, so a lookup with a full `RuleId` does not index it directly. During the build the task list grows this record rule by rule. Each rule's task adds its id. The record ends at the eight ids above. `cardFor(rule)` takes a full `RuleId` and returns the card when `rule` is one of those ids and `undefined` otherwise. The Mirror gets the card for a ghost through `cardFor(ghost.rule)`.

### Part B: the input generator and the Analyzer changes

#### tools/inputs.ts (new)

Builds candidate inputs, runs the real function and each ghost inside QuickJS, keeps the inputs that prove each ghost and fills the outputs.

```ts
import type { Room, Ghost } from "../src/engine/types.ts";

// A function the Analyzer passes in: its params, its real bundle and the ghosts added for it.
export type RoomDraft = Room & { ghosts: GhostDraft[] };
export type GhostDraft = Ghost & { bundle: string };

// The result of proving and keeping inputs for one function.
export type InputResult = {
  tier: "run" | "read";
  why?: string;                 // set when the real function failed on every input (Decision 5)
  inputs: string[];             // kept argument list literals, in order (Requirement 15.2)
  outputs: string[];            // the real function's encoded result per kept input (Requirement 15.3)
  ghosts: Ghost[];              // the ghosts that stayed, each with Ghost.outputs filled
  proven: number;               // ghosts kept (Requirement 16.5)
  dropped: number;              // ghosts dropped (Requirements 16.4, 16.5)
  runs: number;                 // sandbox runs, for the summary line (Requirement 16.2)
  runSeconds: number;           // total seconds those runs took (Requirement 16.2)
};

// The whole flow for one function. prepared holds the prepared inputs from the inputs file.
export function proveRoom(quickjs: QuickJSWASMModule, draft: RoomDraft, prepared: string[]): InputResult;

// Candidate argument lists from the parameter types (Requirement 10). Null when the function
// does not meet the one to three parameter rule (Requirement 11).
export function candidates(params: { name: string; type: string }[]): string[] | null;

// True when two argument list literals read to equal argument arrays by grade (Decision 6).
export function argsEqual(quickjs: QuickJSWASMModule, a: string, b: string): boolean;
```

- `candidates` builds the generated argument lists from the fixed candidate sets (Requirement 10). It returns `null` for a function that does not meet the one to three parameter rule, so the Analyzer keeps only that function's prepared inputs (Requirement 11).
- `proveRoom` runs the real function and each ghost on every input inside QuickJS through `tools/node-sandbox.ts` with a 200 ms budget for generated inputs (Requirements 12.1, 12.2). It drops any input where the real function does not return (Requirements 12.3, 12.4). It counts Witnesses, draws 200 more argument lists with `sample` when a ghost has fewer than two Witnesses from the generated candidates (Requirements 13.3, 13.4), drops a ghost that still has fewer than two (Requirement 13.5) and skips the draw for a function that does not meet the parameter rule (Requirement 13.6).
- `proveRoom` then chooses up to eight kept inputs in the order prepared, then Witnesses, then inputs where every ghost agrees with the code (Requirements 15.1, 15.2), fills `Room.outputs` and each kept `Ghost.outputs` in input order (Requirements 15.3, 15.4), stores `null` where a ghost's run was a Ghost_Throw (Requirement 15.5) and drops a ghost with fewer than two Witnesses among the kept inputs (Requirement 15.11). The Witness fairness rules in Requirements 15.9, 15.10 and 15.13 shape which Witnesses fill the places. `argsEqual` decides input identity for Requirements 15.7, 15.8 and 15.12 (Decision 6).
- When the real function fails on every input, `proveRoom` returns `tier: "read"` with the first failure's message as `why` (Decision 5, Requirement 14).

#### tools/analyze.ts (extended, name from slice 1)

The first slice's entry gains the ghost and input steps after bundling the run functions. It keeps every first slice step and every count it already prints.

- After a run function is parsed and bundled, call `ghostsFor` to get the splices, add one `Ghost` per splice (Requirements 8.1, 8.4) and build each ghost's bundle from the spliced source with `bundle.ts` (Requirements 8.2, 8.3).
- Load QuickJS once through `tools/node-sandbox.ts` and call `proveRoom` for each run function. Apply the returned tier, inputs, outputs and kept ghosts to the room.
- Extend the summary line with the count of ghosts proven and the count of ghosts dropped, the QuickJS load time, the count of sandbox runs and the total seconds those runs took (Requirements 16.1, 16.2). Keep every first slice count (Requirement 16.3). Count proven as the ghosts that remain after the kept inputs are chosen, so proven plus dropped equals the ghosts the rules found: one per rule that applies to a function under Requirement 8.1, counted before any drop (Requirement 16.5). Count dropped to include the four reasons in Requirement 16.4: a ghost whose bundle fails to build, a ghost dropped after the 200 draw, a ghost dropped for fewer than 2 Witnesses among the kept inputs and every ghost of a function turned `"read"` (Requirements 16.4, 37.3, Decision 2). Count a ghost that meets more than one reason once (Requirement 16.6).

### Part C: the fitter

#### src/engine/fit.ts (new)

Names the student's ghost from their wrong answers and picks the next input. Pure. Imports `grade.ts` and `types.ts` only.

```ts
import type { Room, Ghost } from "./types.ts";
import { grade } from "./grade.ts";

// One answered input, recorded by the Function_Screen (Requirement 18.1).
export type Attempt = {
  index: number;                 // the input's position in Room.inputs
  answer: string;                // the student's answer, encoded like a result
  real: string;                  // Room.outputs[index]; the live real result when the room has no outputs
  ghosts: (string | null)[];     // each ghost's result at that input (Ghost.outputs[index]), null on a throw
};

// An idea still in play: the code or a ghost by its index in Room.ghosts.
export type Idea = "code" | number;

// Requirement 19: exactly one ghost, a split or none.
export function fit(room: Room, attempts: Attempt[]): Ghost | "split" | "none";

// Requirement 20: the next unused input index or null when none is left.
export function nextInput(room: Room, attempts: Attempt[]): number | null;

// The ideas still in play for the function (Requirement 20.1).
export function ideasInPlay(room: Room, attempts: Attempt[]): Idea[];
```

- `Attempt.real` is `Room.outputs[index]` when the room has `outputs`. A room with inputs but no `outputs`, such as the first slice's `smart.json`, has nothing stored there. For such a room the Function_Screen sets `Attempt.real` to the live real result from the first slice's `runner.ts`, skips the stale check `This function gave a different answer here than when it was prepared.` and takes the room's inputs in order. Such a room holds no ghosts (the first slice leaves `ghosts` empty), so the code is the only idea in play, every unused input forms one group of size 1 and scores 0 and `nextInput` returns the earliest unused input without reading `Room.outputs` (Requirements 20.5, 20.6).
- An answer is wrong when `grade` reports it differs from the real result at that input (Requirement 19.5). A ghost matches an answer when `grade` reports the ghost's stored result equals the answer; a `null` ghost result never matches (Decision 3).
- `fit` counts a ghost as fitting when it matches at least two of the student's wrong answers and at most one wrong answer is one the ghost does not explain (Requirement 19.1). It returns the one fitting ghost, `"split"` when two or more fit or `"none"` when none fit (Requirements 19.2, 19.3, 19.4).
- `ideasInPlay` is `"code"` together with every ghost of the function, minus any ghost that missed two of the student's answers, where a miss is a ghost result that differs from the student's answer at that input by `grade` (Requirements 20.1, 20.2). A `null` ghost result is a miss (Decision 3).
- `nextInput` groups the ideas in play by their result on each unused input, read from `Room.outputs` and `Ghost.outputs` and grouped with `grade`, with every `null` result in one shared group (Requirement 20.3, Decision 3). It scores each unused input as the sum over its answer groups of the group size divided by the count of ideas in play, times the base two logarithm of the group size (Requirement 20.4). It returns the unused input with the lowest score and the earlier input in input order on a tie (Requirements 20.5, 20.6). It returns `null` when no unused input is left (Requirement 20.7).

### Part D: the mirror and the screens

The first slice's `src/player/FunctionScreen.tsx` is extended, never renamed. Three new files split the new view so each stays small.

#### src/player/FunctionScreen.tsx (extended, name from slice 1)

Adds the input stepping, the attempt record, the fit call, the mirror, the flip, the beat flow, the finish banner, the planted label and the 1978 skin. The first slice's grade path through `runner.ts`, `grade.ts`, `showValue.ts` and the result line stays.

- Shows the room's first input on open (Requirement 22.1). After an answer, shows a `Next` control (Requirement 22.2) that moves to the input `nextInput` returns (Requirement 22.3). Enter after answering moves to the next input too, unless the flip is open (Requirements 22.4, 26.6).
- Reads each ghost's result for the current input from `Ghost.outputs` at the input's position and records the attempt with the input, the answer, the real result and every ghost's result (Requirement 18). The input's position is the index of the current input within `Room.inputs`.
- Shows `Picked to tell apart the wrong ideas that fit your answers so far.` under the input when `nextInput` picked the current input and two or more ghosts are in play (Requirement 22.5). Shows `That was the last input for this function.` when `nextInput` returns `null` (Requirement 22.6).
- Shows `No inputs for this function yet.` with no answer box when the function has no stored inputs (Requirement 23.1). Shows `This function gave a different answer here than when it was prepared.` and grades nothing when the live real result differs from `Room.outputs` for the current input (Requirement 23.2). A room with inputs but no `outputs` skips this check, grades against the live real result as `Attempt.real` and takes its inputs in order (Part C).
- When `fit` names a ghost, shows the Mirror (Requirement 24.1) and, on a room that is not `codeAnswerOnly`, the flip question `Which one did you mean?` above the two buttons (Requirement 26.1). On a `codeAnswerOnly` room, shows only `The code's answer` with its one line and no question (Requirement 26.4). Hides the `Next` control while the flip buttons show (Requirement 26.5).
- When two or more of the student's answers were wrong and no ghost is left in play, shows `No single wrong idea explains this. Here is what the code does.` with the real result (Requirement 26.7).
- `The code's answer` starts "Beat your ghost" on two inputs where the ghost and the code disagree, inputs the student has not answered first (Requirement 27.1). Two correct answers show the "Ghost beaten" finish banner (Requirement 27.2). `My ghost's answer` opens a screen that shows `Then the code holds your wrong idea too.` with the ghost's changed line (Requirement 27.3); the failing test is left to the next spec (Requirement 27.4).
- Shows `Planted for the demo` next to a function whose room has `planted` true (Requirement 31.1). Uses the word "function" on screen and never "room", except the name "the 1978 room" (Requirement 31.2).
- Detects the 1978 room by a ghost with the rule id `buggy-1978` and shows the 1978 terminal skin for it (Requirements 32.8, 33). While no ghost is named there, shows `ROOM_1978_CARD` in the rule card's place (Requirements 35.1, 35.5).

#### src/player/Mirror.tsx (new)

The side by side view, built on the two foundation rules first and reused by every rule and the 1978 room.

- Shows the real code on the left under the label `The code` (Requirement 24.2) and the ghost code drawn faint on the right under the label `Your ghost` with the ghost glyph (Requirement 24.3). The badge `Split at line N` sits in the ghost panel's label, where N is `Ghost.line` in the file numbering both panels use (Requirement 24.4). For the `sort-numeric` ghost of `topScores` the badge reads `Split at line 3` (Requirement 24.5).
- Shows the changed line as one band across both panels (Requirement 24.6) and numbers both panels' lines from `Room.line` (Requirement 24.7). Shows the input, the real result and the ghost's result (Requirement 24.8).
- Shows the rule card for the named ghost in the form `Your ghost:` then the wrong idea then the truth, as in `Your ghost: sort() compares numbers. JavaScript compares them as text.` (Requirement 24.9), getting the card through `cardFor(ghost.rule)`.
- Shows under the rule card `This idea fits <matched> of your <wrong> wrong answers.` with the real matched count and the real wrong count (Requirement 25.1).
- Follows "The race look" and uses only the tokens in quality.md (Requirement 24.10): the ghost panel is the same code with a dashed border, its text at 55 percent opacity except the changed line at full strength, the band in the accent color at 20 percent opacity and the split badge bright. Above 900 px the mirror is one grid of rows so both sides line up and scroll together; under 900 px the two panels stack.

#### src/player/AnswersTable.tsx (new)

The table titled `Your answers so far`, built in its own step after the 1978 room works.

- Sits in the left half of the row under the code, under the result (Requirement 28.1). Lists every input the student has answered on the function, oldest first and newest last (Requirement 28.2). Shows the columns `Input`, `You` and `The code` (Requirement 28.3), the `Input` column holding the argument values without the outer brackets (Requirement 28.4). Shows the `Right` mark for a right answer and the `Not quite` mark for a wrong one (Requirement 28.5). Adds a row only for an answered input (Requirement 28.6) and shows no result before the student answers it (Requirement 28.7). Draws its cells in the text font (Requirement 28.8).
- Once the student has one wrong answer, adds one column per ghost in the room's order, up to four ghost columns (Requirement 29.1), headed `Wrong idea 1`, `Wrong idea 2` and so on (Requirement 29.2). Shows the muted line `Each wrong idea runs as code on your inputs.` under the table (Requirement 29.3). When `fit` names a ghost, heads that ghost's column `Your ghost` (Requirement 29.4).
- Shows in a ghost cell that ghost's stored result for the row's input (Requirement 29.5). Shows `Error` where the ghost's run was a Ghost_Throw (Requirement 29.6). Shows the ghost glyph plus the screen reader text `matches your answer` where the cell's result equals the student's answer by `grade` (Requirement 29.7). A `null` result never matches, so it never shows the glyph (Decision 3). Keeps a ghost that has left the ideas in play dimmed with `Ruled out` under its name (Requirement 29.8).
- Shows up to five rows and scrolls inside itself with the newest row in view (Requirement 30.1). The Function_Screen fits the Layout windows in quality.md with no page scrolling while the table is open (Requirement 30.2).

#### src/player/glyph.tsx (new)

The one ghost glyph, an inline SVG with a 2 px stroke in the accent color and a faint fill, drawn as quality.md describes. It marks the ghost panel, the split badge, the "Ghost beaten" banner and the favicon. One shape everywhere.

### Part E: the 1978 room

#### public/examples/buggy-1978.json (new)

A hand written pack that matches the `RoomPack` type (Requirement 32.1). One room for `subtract(a, b)` that works column by column with borrowing (Requirement 32.3), written in at most 12 lines of at most 44 characters each (Requirement 32.4), with the whole borrow on one line (Requirement 32.5). The room sets `codeAnswerOnly` true and `startHere` true (Requirement 32.6), `tier` `"run"` (Requirement 32.9) and carries a real bundle for `subtract` that sets `globalThis.__room` the same way as every other bundle (Requirement 32.7). The two ghosts, the inputs and the stored outputs are in Data Models. The 1978 terminal skin and the room card come from `FunctionScreen.tsx` and `ROOM_1978_CARD`, not from a new pack field (Requirements 35.3, 35.4).

### The Rerun_Test

#### tests/rerun.test.ts (new)

Reruns every pack in `public/examples` except the packs whose names start with `local-` (Requirement 17.1), inside QuickJS through `tools/node-sandbox.ts` (Requirement 17.2). It lives in `tests/` because tests for tool side behavior go there. It reads each pack, skips a room with no `outputs` (Requirement 17.3) and reruns the real bundle and every ghost bundle on every stored input (Requirement 17.6). It fails on any mismatch with `Room.outputs` or `Ghost.outputs`, where `null` means a Ghost_Throw (Requirements 17.4, 17.7, 17.8, 17.9) and when a ghost differs from its real function on fewer than two stored inputs (Requirement 17.5). It runs each input under the budget from Decision 4. For `buggy-1978.json` it confirms the four real results `115`, `35`, `399` and `72`, the `buggy-1978` results `125`, `45`, `401` and `88` and the `buggy-no-decrement` results `125`, `45`, `409` and `82`, in input order (Requirement 17.10).

## Data Models

### The rule cards (src/engine/rules.ts)

`RULE_CARDS` holds exactly this text (Requirements 9.2 through 9.9). The strings are data fixed by the requirements and already follow quality.md.

| Rule id | wrong | truth | fix |
| --- | --- | --- | --- |
| `sort-numeric` | `sort() compares numbers.` | `JavaScript compares them as text.` | `Pass a compare function to sort numbers: sort((a, b) => a - b).` |
| `or-precedence` | `the \|\| applies only to the last term.` | `JavaScript does every + first and applies \|\| to the whole sum.` | `Put parentheses around the part \|\| should cover: a + b + (c \|\| d).` |
| `sort-copy` | `sort() returns a sorted copy and leaves x alone.` | `sort() reorders x itself and returns that same array.` | `Sort a copy when you need x unchanged: [...x].sort(...).` |
| `slice-inclusive` | `slice includes the end.` | `slice(a, b) stops before index b and leaves it out.` | `Add 1 to the end to include it: slice(a, b + 1).` |
| `or-keeps-zero` | `\|\| keeps 0 and empty strings.` | `\|\| treats 0 and empty strings as missing and uses the fallback.` | `Use ?? to keep 0 and empty strings: v ?? fallback.` |
| `plus-adds` | `+ adds numbers even when one side is a string.` | `When either side is a string, + joins them as text: "2" + "1" is "21".` | `Turn both sides into numbers first: Number(a) + Number(b).` |
| `buggy-1978` | `take the smaller digit from the bigger one in every column.` | `Real subtraction borrows from the next column when the top digit is smaller.` | `Add 10 to the top digit and take 1 from the next column.` |
| `buggy-no-decrement` | `a borrow only adds 10 to the top digit.` | `The 10 comes from the next column, which then has 1 less.` | `After you add the 10, take 1 from the next column.` |

`ROOM_1978_CARD` holds exactly (Requirement 35.2):

```
In 1978 BUGGY (Brown and Burton) found the rules behind children's subtraction mistakes. One child takes the smaller digit from the bigger one in every column: 400 minus 1 becomes 401. Try it: answer like that child. Ghost Run runs each wrong rule as code and finds yours.
```

### The candidate sets (tools/inputs.ts)

The Input_Generator uses these fixed candidates (Requirements 10.2 through 10.5):

- number: `0`, `1`, `-1`, `2`, `9`, `10`, `0.5`
- string: `""`, `"a"`, `"Ana"`, `"wait..."`, `"7 PM"`
- boolean: `true`, `false`
- array: `[]`, `[1]`, `[10, 9, 2]`, `[100, 25, 3]`, `[5, 40, 300]`, `[1, 10, 2]`, `[3, 1, 2]`, `[0, 5]`

An array parameter draws from the array candidates. A one parameter function builds one argument list per candidate of that parameter's type (Requirement 10.6). A two or three parameter function builds one argument list for every combination of the first four candidates of each parameter's type (Requirement 10.7), capped at 64 argument lists for a function (Requirement 10.8).

When a ghost has fewer than two Witnesses from the generated candidates and the function meets the parameter rule, the generator draws 200 more argument lists with `sample(arb, { numRuns: 200, seed: 20261204 })`, where `arb` is a tuple arbitrary built from the parameter types (Requirement 13.3). It adds the shortest new Witnesses for that ghost, shortest by the character length of the argument list literal with ties broken by `sample` order (Requirement 13.4, Decision 7).

### The kept input order and the Witness fairness

`proveRoom` keeps at most eight inputs for a room (Requirement 15.1) in this order (Requirement 15.2):

1. the prepared inputs, in file order;
2. Witnesses, filled so every ghost gets two Witnesses among the kept inputs before any ghost gets a third (Requirement 15.9), counting Witnesses that already sit among the prepared inputs (Requirement 15.10) and giving the ghosts earlier in the room's order their two Witnesses first when the eight places run out (Requirement 15.13);
3. inputs where every ghost agrees with the code.

Each input is kept at most once (Requirement 15.7). An input that is both a prepared input and a Witness is kept once, in its place among the prepared inputs (Requirement 15.8). Input identity uses `argsEqual` (Requirement 15.12, Decision 6). After the kept inputs are chosen, a ghost with fewer than two Witnesses among them is dropped and stores no `Ghost.outputs` (Requirement 15.11). `Room.outputs` holds the real function's encoded result per kept input and each kept `Ghost.outputs` holds that ghost's encoded result per kept input, in input order, with `null` where the ghost's run was a Ghost_Throw (Requirements 15.3, 15.4, 15.5). Every stored result is encoded the same way the first slice encodes a result (Requirement 15.6).

#### Worked check: topScores

`topScores(scores)` is `return scores.sort().reverse();`. Only `sort-numeric` applies, at the `.sort()` call on line 3, so the ghost `line` is 3 and the ghost is `return scores.sort((a, b) => a - b).reverse();`.

The prepared inputs are `[[10, 9, 2]]` and `[[100, 25, 3]]`. The real function sorts the numbers as text then reverses, so on `[10, 9, 2]` it returns `[9, 2, 10]` and on `[100, 25, 3]` it returns `[3, 25, 100]`. The ghost sorts the numbers by value then reverses, so it returns `[10, 9, 2]` and `[100, 25, 3]`. Both prepared inputs are Witnesses, which gives `sort-numeric` its two Witnesses from the prepared inputs alone. The generated array candidates add more Witnesses (`[5, 40, 300]` and `[1, 10, 2]`) and some agreeing inputs (`[]`, `[1]`, `[3, 1, 2]`, `[0, 5]`). The kept inputs are the two prepared Witnesses first, then the extra Witnesses, then the agreeing inputs, up to eight.

A student who answers `[10, 9, 2]` for the first input then `[100, 25, 3]` for the next gives two wrong answers that `sort-numeric` matches exactly, with none unexplained, so `fit` names `sort-numeric` (two matched, zero unexplained). After the first answer, the ideas in play are the code and `sort-numeric`. Every Witness scores 0 (two groups of size 1) and every agreeing input scores 1 (one group of size 2). The lowest score is 0. Among the tied Witnesses the earliest in input order is the prepared `[100, 25, 3]`, so `nextInput` returns `[100, 25, 3]` second. This keeps Requirements 36.2 through 36.5 true.

### The fit and the next input

`fit` and `nextInput` read `Room.outputs`, `Ghost.outputs` and the attempts. An answer is wrong when it differs from `Attempt.real` by `grade`, which is `Room.outputs[index]` when the room has `outputs` and the live real result when it has none (Part C). A ghost matches an answer when its stored result equals the answer by `grade`; a `null` result never matches (Decision 3).

The score for an unused input is the sum over its answer groups of `(groupSize / ideasInPlay) * log2(groupSize)`. An input that splits every idea into its own group scores 0 and is the most telling. An input where every idea agrees scores `log2(ideasInPlay)` and tells nothing apart. `nextInput` returns the lowest scoring unused input, earliest in input order on a tie.

#### Worked check: the 1978 room

The inputs are `[143, 28]`, `[52, 17]`, `[400, 1]` and `[81, 9]`. The stored results are:

| Input | The code | buggy-1978 | buggy-no-decrement |
| --- | --- | --- | --- |
| `[143, 28]` | `115` | `125` | `125` |
| `[52, 17]` | `35` | `45` | `45` |
| `[400, 1]` | `399` | `401` | `409` |
| `[81, 9]` | `72` | `88` | `82` |

After the student answers `125` for `[143, 28]`, that answer is wrong (the code returns `115`) and both ghosts match it, so all three ideas (the code, `buggy-1978`, `buggy-no-decrement`) stay in play. Among the three unused inputs:

- `[52, 17]`: the code returns `35`, both ghosts return `45`, so the groups are `{code}` and `{buggy-1978, buggy-no-decrement}`, sizes 1 and 2. Score `(1/3)*log2(1) + (2/3)*log2(2) = 0.667`.
- `[400, 1]`: the three results `399`, `401` and `409` are all different, so three groups of size 1. Score `0`.
- `[81, 9]`: the three results `72`, `88` and `82` are all different, so score `0`.

The lowest score is 0, tied between `[400, 1]` and `[81, 9]`. The earlier in input order is `[400, 1]`, so it comes next, which keeps Requirement 36.6 true. After the student then answers `401` for `[400, 1]`, that answer is matched only by `buggy-1978` (`buggy-no-decrement` returns `409`), so `buggy-1978` matches both wrong answers with none unexplained and `buggy-no-decrement` matches only one. Exactly one ghost fits, `buggy-1978`, which keeps Requirements 36.7 and 36.10 true. The room is `codeAnswerOnly`, so the flip offers only `The code's answer`.

### The 1978 pack (public/examples/buggy-1978.json)

The room sets `line` to 1, so both mirror panels number the code from 1 and the borrow line is line 8. `code` is the `subtract` source below, written in 12 lines of at most 44 characters, with the whole borrow on line 8 (Requirements 32.4, 32.5):

```js
function subtract(a, b) {
  const x = ("" + a).split("").map(Number);
  const s = ("" + b).padStart(x.length,"0");
  const y = s.split("").map(Number);
  let out = "";
  for (let i = x.length - 1; i >= 0; i--) {
    let t = x[i];
    if (t < y[i]) { t += 10; x[i-1] -= 1; }
    out = t - y[i] + out;
  }
  return Number(out);
}
```

Line 8 is the borrow line. It adds 10 to the current digit and takes 1 from the next column, both on the one line. The two ghosts each change only line 8 (Requirements 33.4, 33.5), so the mirror shows one band each (Requirement 33.6). The room holds them in this order (Requirement 33.1):

- `buggy-1978`, `line` 8. The borrow line becomes `    if (t < y[i]) { [t, y[i]] = [y[i], t]; }`. Instead of borrowing it swaps the two digits, so the column computes the larger digit minus the smaller digit (Requirement 33.2).
- `buggy-no-decrement`, `line` 8. The borrow line becomes `    if (t < y[i]) { t += 10; }`. It keeps the add 10 and drops the take 1 from the next column (Requirement 33.3).

Each of the three (the real function and the two ghosts) carries a real bundle that sets `globalThis.__room` to its `subtract` the same way as every other bundle (Requirements 32.7, 33.7). Running these bundles on the four inputs reproduces the stored results in the table above, which the design verified by hand and the Rerun_Test checks (Requirement 17.10). `Room.outputs` is `["115", "35", "399", "72"]`, the `buggy-1978` `Ghost.outputs` is `["125", "45", "401", "88"]` and the `buggy-no-decrement` `Ghost.outputs` is `["125", "45", "409", "82"]`, each encoded the same way the first slice encodes a number result (Requirements 34.2 through 34.5). The inputs are `["[143, 28]", "[52, 17]", "[400, 1]", "[81, 9]"]` in that order (Requirement 34.1).

The room pack shape is unchanged from structure.md. The `RoomPack`, `Room` and `Ghost` types gain no field. The 1978 skin and the room card are chosen in the player from the `buggy-1978` rule id, not from any pack field (Requirements 35.4, 35.5).

### Encoding and the data contract

Every stored result and every argument array crosses the QuickJS boundary in the first slice's tagged encoding and is compared with the first slice's `grade`. This slice adds no encoding and changes no type. `Room.outputs`, `Room.ghosts`, `Ghost.line`, `Ghost.outputs`, `Room.planted`, `Room.startHere` and `Room.codeAnswerOnly` are the first slice's fields, filled here.

## Correctness Properties

A property is a characteristic or behavior that should hold true across all valid executions of a system, essentially a formal statement about what the system should do. Properties serve as the bridge between human readable specifications and machine verifiable correctness guarantees.

The properties below cover the pure logic of this slice: the splice that makes a ghost, the candidate counting, the kept input selection, the fit and the next input. These parts take clear inputs and return clear outputs. Their behavior varies with the input, so they earn property based tests. The parts that render the mirror and the table, that run code inside QuickJS and that rerun the committed packs are covered by example and integration tests in the Testing Strategy instead, because they either render UI or test fixed data through the sandbox, where many random iterations add nothing (see the prework classifications).

The prework found several testable criteria that overlap. The reflection folded them so each property below carries unique weight:

- The one line change in Requirements 1.1 and 1.3 is one property over the splice, not one per rule. The per rule matching (Requirements 2 through 7) stays an example per rule, because generating valid TypeScript with the right shape is not useful at random.
- The many kept input rules in Requirement 15 together with the Witness pass through in Requirement 13.2 are one comprehensive property over the kept input chooser, not one property per clause, because they all read the same synthetic output table and one well formed result satisfies all of them.
- The fit outcomes `"split"` and `"none"` for an arbitrary student are left to example tests, because the two required student simulations (Requirements 21.1 and 21.2) already pin the naming and the never named behavior. A `"split"` needs a hand built table to be meaningful.

### Property 1: A ghost changes exactly one line

For any multi line source text and any splice whose `before` equals the chosen line, applying the splice produces text that is identical to the source except that the one line at `splice.line` becomes `splice.after`, so the ghost source differs from the real source on exactly one line.

**Validates: Requirements 1.1, 1.3**

### Property 2: Generated candidates respect the combination rule and the cap

For any list of one to three parameters whose types are each number, string, boolean or an array of one of those, the generated argument lists number one per candidate of the parameter's type when there is one parameter, one per combination of the first four candidates of each parameter's type when there are two or three parameters and never more than 64 in any case.

**Validates: Requirements 10.6, 10.7, 10.8**

### Property 3: Kept input selection is well formed

For any set of prepared inputs and generated inputs with a real result per input and a result or a throw per ghost per input, the chosen kept inputs hold at most eight inputs, hold each input at most once (two inputs that read to equal argument arrays by the Grader counted as one), run in the order prepared then Witnesses then inputs where every ghost agrees with the code, give every ghost two Witnesses among the kept inputs before any ghost gets a third (counting Witnesses already among the prepared inputs and giving earlier ghosts their two first when the eight places run out), keep a ghost only when it has two or more Witnesses among the kept inputs and store no results for a dropped ghost.

**Validates: Requirements 13.2, 15.1, 15.2, 15.7, 15.8, 15.9, 15.10, 15.11, 15.12, 15.13**

### Property 4: Fit names the ghost a mimicking student matches

For any function with a set of inputs and ghosts where one ghost G has a result that separates it from every other idea on at least two inputs, a simulated student who always answers with G's result on each input the screen presents gets G named by `fit` after the two inputs that separate G, with two of the student's wrong answers matched and none left unexplained.

**Validates: Requirements 19.1, 19.2, 21.1**

### Property 5: A correct student is never given a ghost

For any function with a set of inputs and ghosts, a simulated student who always answers with the real result never has a wrong answer, so `fit` never returns a ghost and always returns `"none"`.

**Validates: Requirements 19.5, 21.2**

### Property 6: The next input is always one the student has not answered

For any function and any set of answered inputs, `nextInput` returns an input index the student has not already answered or `null` when none is left.

**Validates: Requirements 21.3**

### Property 7: The next input has the lowest score, earliest on a tie

For any function, any set of ideas in play and any set of answered inputs, the input `nextInput` returns is an unused input whose score, computed as the sum over its answer groups of the group size divided by the count of ideas in play times the base two logarithm of the group size, is less than or equal to the score of every other unused input and is the earliest in input order among the unused inputs that reach that lowest score; when every input is answered `nextInput` returns `null`.

**Validates: Requirements 20.3, 20.4, 20.5, 20.6, 20.7**

## Error Handling

This slice reuses every error path the first slice defines for the grade run (the two second deadline, the memory limit, the fetch block, the two different answers rule and the watchdog). Those are unchanged. The table below lists the paths this slice adds.

| Where | Condition | Behavior |
| --- | --- | --- |
| Analyzer, ghost build | a ghost's bundle fails to build | drop that ghost and add no Ghost to the Room for it, count it dropped once and continue with the other ghosts and functions (Requirements 37.1, 37.3, 37.4, 16.6, Decision 2) |
| Input generator | the real function does not return on an input | drop that input (Requirements 12.3, 12.4) |
| Input generator | the real function does not return on every one of its inputs | set the function to tier `"read"` with the first failure's plain message as `why`, drop every ghost of that function and count each of those ghosts dropped once (Decision 5, Requirements 14, 37.2, 37.3, 16.6) |
| Input generator | a ghost's run on a kept input is a Ghost_Throw | store `null` at that input's position in the ghost's `Ghost.outputs` (Requirement 15.5) |
| Input generator | a ghost still has fewer than two Witnesses after the 200 draw | drop that ghost (Requirement 13.5) |
| Input generator | a ghost has fewer than two Witnesses among the kept inputs | drop that ghost and store no `Ghost.outputs` for it (Requirement 15.11) |
| Function screen | the function has no stored inputs | show `No inputs for this function yet.` with no answer box (Requirement 23.1) |
| Function screen | the live real result differs from `Room.outputs` for the current input | show `This function gave a different answer here than when it was prepared.` and grade nothing (Requirement 23.2). A room with inputs but no stored `outputs`, such as `smart.json`, skips this check, grades against the live real result and takes its inputs in order (Part C) |
| Function screen | two or more answers were wrong and no ghost is left in play | show `No single wrong idea explains this. Here is what the code does.` with the real result (Requirement 26.7) |
| Function screen | `nextInput` returns `null` | show `That was the last input for this function.` (Requirement 22.6) |
| Answers table | a ghost's stored result for a row is `null` | show `Error` in that ghost cell (Requirement 29.6) |
| Rerun test | a reran result differs from the stored output; a ghost differs from the real function on fewer than two stored inputs; or a stored `null` and a returning rerun disagree | fail (Requirements 17.4, 17.5, 17.7, 17.8, 17.9) |

Every message on screen uses plain words and no absolute path, no user name and no email, as the first slice and quality.md require. Results stay announced to a screen reader through the first slice's `aria-live` region. The mirror and the table use a shape and a word for each state, blue for a right result and orange for a wrong one, never red and green. They play no motion under reduced motion.

## Testing Strategy

The slice uses property tests for the pure logic, example and edge tests for the rules and the screens, integration tests for the analyzer path and the rerun, then a short list of manual acceptance checks. Property tests use fast-check and run at least 100 iterations each. Each property test carries a tag comment in the format `Feature: ghosts-and-mirror, Property {number}: {property text}`. The runner is vitest, as tech.md sets.

This slice adds no new dependency. fast-check, vitest, the two QuickJS variants and esbuild are already added in the first slice. Per Decision 8, `tools/inputs.ts` imports fast-check for the seeded draw, which is a new use of an already installed package, not a new install.

### Property tests (fast-check, 100 or more iterations)

- Property 1 in `tests/ghosts.test.ts`. Generate random multi line text and a splice whose `before` is a chosen line; assert `applySplice` changes only that line.
- Property 2 in `tests/inputs.test.ts`. Generate random parameter type lists of length one to three from the allowed types; assert the generated count matches the rule and never exceeds 64.
- Property 3 in `tests/inputs.test.ts`. A shared synthetic table arbitrary in `tests/room-arb.ts` builds prepared inputs, generated inputs, a real result per input and a result or a throw per ghost; assert every kept input invariant in the property. The arbitrary lives in `tests/` because the engine guard blocks a fast-check import in a non test engine file, the same way the first slice keeps `tests/value-arb.ts` out of `src/engine`.
- Property 4, Property 5, Property 6 and Property 7 in `src/engine/fit.test.ts`, over the synthetic table arbitrary in `tests/room-arb.ts`. Properties 4 and 5 simulate a student answering input by input, driven by `nextInput`. Property 7 recomputes the score for every unused input and asserts the returned input reaches the minimum, earliest on a tie.

### Unit, example and edge tests

- Ghost rules in `tests/ghosts.test.ts`: one fixture per rule for the match and the rewrite (Requirements 2 through 7), the `slice-inclusive` branches for a name, an expression, the literal `-1`, another negative literal and a non name non literal that gets wrapped (Requirements 5.2 through 5.5), a two match fixture that shows the first spot is changed (Requirement 1.4), a no match fixture that returns `null` (Requirement 1.5) and the required `partySize` fixture that gets a `plus-adds` ghost (Requirement 7.3).
- Rule cards in `src/engine/rules.test.ts`: assert each card equals the required `wrong`, `truth` and `fix` text (Requirements 9.2 through 9.9), assert `ROOM_1978_CARD` equals the required text (Requirement 35.2) and iterate every card and the room card to assert no em dash, no en dash and no comma directly before "and" or "or" (Requirement 9.10).
- Input generator in `tests/inputs.test.ts`: assert the candidate sets equal the required values (Requirements 10.2 through 10.5), a function that fails the parameter rule keeps only its prepared inputs (Requirement 11), a function whose real runs all fail becomes `"read"` with the first failure message (Requirement 14) and the seeded 200 draw adds the shortest new Witnesses for a chosen fixture (Requirements 13.3, 13.4).
- Fit in `src/engine/fit.test.ts`: example tables where two ghosts fit return `"split"` (Requirement 19.3) and where none fit return `"none"` (Requirement 19.4), plus the topScores and 1978 worked checks as fixed tables.
- Mirror in `src/player/Mirror.test.tsx`, rendered with `renderToStaticMarkup` the way the first slice renders screens: the topScores `sort-numeric` ghost shows the labels `The code` and `Your ghost`, the badge `Split at line 3`, the band on the changed line, the rule card line `Your ghost: sort() compares numbers. JavaScript compares them as text.` and the `This idea fits <matched> of your <wrong> wrong answers.` line (Requirements 24, 25).
- Flip and screen flow in `src/player/FunctionScreen.test.tsx`: the normal flip shows `Which one did you mean?` with the two buttons and their one lines and hides `Next`; a `codeAnswerOnly` room shows only `The code's answer` with no question; the picked line, the last input line, the no inputs line and the stale result line show in their states; a planted room shows `Planted for the demo`; no screen output says "room" except the name "the 1978 room" (Requirements 22, 23, 26, 27, 31).
- Answers table in `src/player/AnswersTable.test.tsx`: the columns `Input`, `You` and `The code`, the `Right` and `Not quite` marks, one row per answered input, a ghost column per ghost once a wrong answer exists headed `Wrong idea 1` and so on, the `Your ghost` heading once a ghost is named, `Error` for a `null` ghost result, the ghost glyph with the screen reader text `matches your answer` on a match, `Ruled out` under a ghost out of play and at most five rows that scroll (Requirements 28, 29, 30).
- The 1978 pack in `tests/pack-1978.test.ts`: assert `subtract` is at most 12 lines of at most 44 characters, the borrow is on one line, each ghost's `before` and `after` differ on only the borrow line, `codeAnswerOnly` and `startHere` are true, `tier` is `"run"`, the ghost order is `buggy-1978` then `buggy-no-decrement`, the stored inputs and outputs equal the required arrays and the pack holds no room card field (Requirements 32, 33, 34, 35.4).

### Integration tests (the analyzer path and the rerun, QuickJS through tools/node-sandbox.ts)

- Analyzer ghost assembly in `tests/analyze-ghosts.test.ts`: on a fixture copy and on the crosscheck repo, assert one ghost per applicable rule with the right `rule`, `line`, `before` and `after`, the ghost order, that `topScores` gets a `sort-numeric` ghost with `line` 3 and at least two Witnesses, that each ghost bundle runs in QuickJS and sets `globalThis.__room` and that the summary line reports the ghosts proven and the ghosts dropped with proven plus dropped equal to the ghosts the rules found, one per rule that applies to a function under Requirement 8.1, counted before any drop (Requirements 8, 16, 36.1, 36.2).
- Input generation in the same path: a fixture with a function that throws on some inputs drops those inputs and runs through QuickJS. The real and ghost outputs are stored encoded the first slice's way (Requirements 12, 15.3 through 15.6).
- The Rerun_Test in `tests/rerun.test.ts`: rerun every committed pack except `local-*` inside QuickJS, skip a room with no `outputs`, fail on any mismatch with `Room.outputs` or `Ghost.outputs` where `null` means a throw, fail when a ghost differs from the real function on fewer than two stored inputs. For `buggy-1978.json` confirm the real results `115`, `35`, `399` and `72`, the `buggy-1978` results `125`, `45`, `401` and `88` and the `buggy-no-decrement` results `125`, `45`, `409` and `82` in input order (Requirement 17). Each input runs under the budget from Decision 4.

### Manual acceptance checks

Run by hand per Requirement 36, against the real demo repo and the dev server the user starts:

1. Reanalyze the crosscheck repo to `public/examples/local-crosscheck.json`; the summary line reports the ghosts proven and the ghosts dropped and `topScores` gets a `sort-numeric` ghost with at least two Witnesses (Requirements 36.1, 36.2).
2. On `topScores`, answer `[10, 9, 2]` then `[100, 25, 3]`; the Mirror opens with the sort line lit and the badge `Split at line 3`, the flip shows `Which one did you mean?` with the two buttons and the `Next` control stays hidden until a button is picked. Picking `The code's answer` then answering both "Beat your ghost" inputs correctly shows the "Ghost beaten" banner (Requirements 36.3, 36.4, 36.5).
3. On the 1978 room, answer `125` for `143 - 28`; `400 - 1` comes next with the line `Picked to tell apart the wrong ideas that fit your answers so far.`, then answering `401` shows the `buggy-1978` ghost and offers only `The code's answer` (Requirements 36.6, 36.7).
4. The Answers_Table shows both topScores rows with the ghost glyph in the `Your ghost` column. It shows `Wrong idea 1` and `Wrong idea 2` both matching `125` in the 1978 room. After `401` it shows only `Wrong idea 1` matching `401` headed `Your ghost` (Requirements 36.8, 36.9, 36.10).
5. `npm test`, `npx --no-install tsc -b` and `npm run lint` pass. The shipped code holds no `TODO` (Requirements 36.11, 36.12).
