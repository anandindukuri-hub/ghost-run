# Design Document

## Overview

This design builds the fourth slice of Ghost Run: one planted bug per pack, the brief, `POST /api/defense` and the launch look on every screen built so far.

It builds on the first slice `run-and-grade`, the second slice `ghosts-and-mirror` and the third slice `local-mode-and-flip`. Every file, type and name they define stays as it is. The room pack contract in structure.md does not change. This slice fills `RoomPack.defenseBugs`, which the contract already defines. No field is added to or removed from `RoomPack`, `Room`, `Ghost` or `DefenseBug`.

The slice has two parts:

- **Part A, the planted bug and the brief.** The Defense_Planter `tools/defense.ts` puts at most 1 DefenseBug in every pack the Analyzer builds. The Expose_Check `src/engine/expose.ts` decides whether an input exposes it and gives the result words. The Planted_Bug_Screen `src/player/PlantedBug.tsx` runs the Copy and the code. The Brief_Builder `src/engine/brief.ts` turns the Session_Record into lines with links. The Brief_Screen `src/player/Brief.tsx` shows them. `tools/brief-file.ts` checks and writes `.ghost-run/brief.json` for `POST /api/defense`.
- **Part B, the launch look.** The Token_Block in `src/index.css` with `tests/colors.test.ts`, the Ghost_Mark `src/player/GhostMark.tsx`, the favicon and the title, the Large_Title and the Top_Bar, the restyled screens, motion and focus and their tests. Part B changes looks only.

### Build order

The tasks phase follows the order in requirements.md. This design is written so each step stands on the one before it.

1. **The tokens task** (Requirement 21) with `tests/colors.test.ts`. It swaps every raw color, shadow, radius and font in the CSS for a custom property. Screens keep their class names, markup, words and behavior.
2. **Part A** (Requirements 1 to 20) in requirement order. The new screens use the tokens and the old `Glyph`. They show no Top_Bar. Each has its own `Functions` button back to the list.
3. **Part B** (Requirements 22 to 30), each item its own required task in its own wave, in this order: the Ghost_Mark (22), the favicon and the title (23), the frame (24 and 25), the screens (26 and 27), motion and focus (28), the Ghost_Mark and Glyph tests (29). Requirement 30 binds each of them.

Out of scope for this slice: the website pages, the MCP server, hooks, the ledger, reading `state.json` or `brief.json` back into the page, mock defense questions beyond the one planted bug and any change to the function under test.

### Research findings

- **The real rule list.** `RULES` in `tools/ghosts.ts` holds six rules in this order: `sort-numeric`, `or-precedence`, `sort-copy`, `slice-inclusive`, `or-keeps-zero`, `plus-adds`. Each is a `Rule = (fn, source) => Splice | null` built on the private helper `firstSplice`, which sorts every edit by its place in source order and returns the first one that sits on one line. A comparison operator token always sits on one line, so `firstSplice` already gives "the first comparison in source order" (Requirement 2.1). This slice exports `firstSplice` and its `Edit` type and changes nothing else in how they work.
- **`compare-flip` is already a RuleId.** `src/engine/types.ts` lists `"compare-flip" // planted defense bugs only`. No type changes.
- **`applySplice` keeps lines today, with one gap.** It replaces exactly one entry of `code.split("\n")` and joins with `"\n"`, so the line count holds unless `splice.after` itself holds a line break. The rules never make such a splice, because `spliceOf` refuses an edit that spans two lines. Requirement 3.6 asks the line count to hold for every splice. So `applySplice` now throws when `splice.after` holds `\n`, `\r`, U+2028 or U+2029. TypeScript's `getLineStarts` counts all four as line breaks, so this also keeps the file numbering. A throw is a failed build, which the Analyzer and the planter already skip.
- **The first fixture's comparisons never differ.** `tests/fixtures/ghost-run-fixture/src/math.ts` has `if (value < low) return low;` and `if (value > high) return high;`. Flipping either one returns the same bound at the edge, so the Copy never differs from the original there. Requirement 19.7 needs a fixture where a flip does differ. This slice adds `tests/fixtures/defense-fixture/` (see Testing Strategy).
- **The demo's `topScores` is planted.** `../crosscheck-demo/src/lib/leaderboard.ts` starts with `// ghost-run: planted`, which `tools/parse.ts` reads as `planted: true`. The Defense_Planter skips it (Requirement 1.12), so the crosscheck-demo pack's planted bug lands on another run function.
- **Where the planter gets what it needs.** `draftPack` builds the `BundleContext` and the `ParsedFile` list but returns only the pack and counts. Proving happens after, in `proveRooms`. The planter needs the proven `Room.inputs` and the parsed function nodes and the bundle context. So `Draft` gains `files` and `ctx`, and `analyze` calls the planter after `proveRooms`.
- **The run budget.** `GENERATED_BUDGET_MS = 200` in `tools/inputs.ts` is the budget for a generated input. `runBundle(opts)` in `tools/node-sandbox.ts` takes `timeoutMs`. A host failure makes `runBundle` throw and drop its cached QuickJS, so the next call loads a fresh one.
- **Tests render without a DOM.** Every player test uses `renderToStaticMarkup` from `react-dom/server`. No test uses jsdom. So each screen keeps its logic in pure helpers that tests call with a stub runner, as `src/player/inputFlow.ts` does for the Function_Screen.
- **A test matches the glyph class.** `src/player/Beat.test.tsx` checks `class="glyph"`. The new `Glyph` keeps that class on its outer element (Requirement 30.3).
- **Reduced motion today.** `src/index.css` turns every animation and transition off with `!important` under `prefers-reduced-motion: reduce`. An element then shows its resting style. So every animated part in Part B rests in its end state and its keyframes animate from the start state. Turning the animation off then shows the end state at once (Requirement 28.10).
- **View transition types.** TypeScript's DOM library has typed `document.startViewTransition` and `ViewTransition` since 5.6, so TypeScript 6.0.3 has them (Requirement 28.8). The type says the method is always there. A plain `if (document.startViewTransition)` then reads as always true to the checker, so the page tests `"startViewTransition" in document` instead. `flushSync` comes from `react-dom`, which `package.json` already lists.
- **Inline link hit areas.** Vertical padding on an inline element grows its hit area and its background but not the line box. So a link inside a brief line can reach a 44 px target without moving the lines.
- **Container query units.** `cqi` is 1 percent of the query container's inline size. `max(16px, 3.2cqi)` gives the 16 px floor in Requirement 16.7 with no script.
- **The color scan.** The CSS under `src/` has no id selectors, so a `#` followed by 3 to 8 hex digits outside the Token_Block is always a color.

## Decisions

These settle points the requirements leave to design. Each fits the requirements. Every word on screen comes from requirements.md or from the earlier slices.

1. **Compare_Flip lives in `tools/defense.ts`.** It is a `Rule` built on the exported `firstSplice`. It is not in `RULES`, so it never becomes a Ghost. Its edit replaces only the operator token: `>` with `>=`, `>=` with `>`, `<` with `<=` and `<=` with `<`. It matches only a `BinaryExpression` whose `operatorToken.kind` is `GreaterThanToken`, `GreaterThanEqualsToken`, `LessThanToken` or `LessThanEqualsToken`. Shifts such as `>>`, arrows and generic brackets are other tokens or other nodes, so they never match.
2. **The planter's steps can be swapped.** `plantDefense(rooms, steps)` takes its three steps (list the changes, build a Copy, run a bundle) as a `PlantSteps` object. The Analyzer passes the real steps from `planterSteps(ctx, files)`. A property test passes fakes, so the choice logic is tested over many cases with no QuickJS.
3. **The original runs once per input.** For each Room the planter runs the original on every stored input the first time a Copy of that Room builds, then reuses those results for that Room's other candidates. It runs nothing for a Room until a Copy builds.
4. **A host failure counts as no result.** When `runBundle` throws, the step returns `null`. A `null` original result or a `null` Copy result never counts as a difference. `runBundle` has already dropped its QuickJS, so the next run gets a fresh one.
5. **The Analyzer's summary line stays the same.** The planter's runs are not added to `Counts`. Tests that match the summary line keep passing. The Analyzer always writes `defenseBugs`, as `[]` when no change differs (Requirement 1.9).
6. **The Usable_Defense_Bug check.** `usableDefenseBug(pack)` in `src/player/pack.ts` walks `pack.defenseBugs` when it is an array. It returns the first entry that is an object with string `roomId` and `rule`, an integer `line`, a string `code` and a non empty string `bundle`, whose `roomId` names a Room with tier `"run"` and a non empty string `bundle`, and whose `line` is at least `Room.line` and below `Room.line` plus the line count of `Room.code` and of `DefenseBug.code`. Checking that `code` is a string and holds that line is part of checking the DefenseBug fields (Requirement 5.5), since the screen must draw it. `isRoomPack` is unchanged.
7. **Reading the arguments.** `argsLiteral(text)` gives `"[]"` for an empty box and `"[" + text + "\n]"` otherwise (Requirements 7.2, 7.3). The page reads that text with the third slice's `runner.read`, which runs the first slice's Answer_Reader in the Worker. Only when it reads as one value does the page pass the same text as `args` to the runs. A text that breaks out of the brackets reads as more than one value or as a syntax error and is never run.
8. **Run order.** The Copy runs twice, then the original runs twice. A timeout in any run stops the check and grades nothing. Two runs of one side that disagree stop the check and grade nothing. This matches the first slice's `check`.
9. **After the bug is exposed.** The input box turns read only and Check goes away, so the band and the result stay until the student leaves (Requirement 10.6). The `Functions` button stays. Leaving unmounts the screen, so a later visit starts with no band and no result (Requirement 10.8).
10. **The result words come from the engine.** `exposeParts(result)` and `changeParts(line, span)` in `src/engine/expose.ts` return the words as parts: plain text, a value and a code span. The screen draws a value with `showValue` in `<code className="result-value">` and a code span with `showInvisible` in `<code className="expose-code">`. The engine keeps the words. The player keeps the drawing.
11. **The Changed_Span rule.** Take the longest common start `p` of the two lines and the longest common end `s`, with `s` at most the shorter length minus `p`. Widen the start left to just after the nearest space or to the line start. Widen each end right to the nearest space or to the line end. Trim both. If either side is then empty, widen both by one more space separated word on each side: past the spaces next to the span, then past the word beyond them. Repeat that step while a side is still empty and the span can still grow. `if (a > b) {` and `if (a >= b) {` give `>` and `>=`. A cut never splits a surrogate pair: when `p` or `s` would land inside one, it steps back one code unit.
12. **Brief links are anchors.** Each link is `<a className="brief-link" href="#">` with a click handler that calls `preventDefault` and opens its target. Anchors are links to a screen reader, take Enter from the keyboard and are not buttons, so the pill rule in Requirement 26.3 does not apply. The Top_Bar's link works the same way, with `href` set to the page's own path and search so a new tab opens the same pack.
13. **Saving the brief.** The page sends `POST /api/defense` from the click handler that opens the Brief_Screen, never from an effect. StrictMode runs effects twice in development, which would send the post twice. A click sends it once (Requirement 17.3).
14. **Filed_Bug order.** The filed line lists functions in the order they were first filed. A second filing of one function replaces its note in place (Requirement 11.4).
15. **Unknown rooms in the facts.** The Brief_Builder counts every Prediction. A name it cannot find in the pack is left out of the filed line and the `Review tonight` line. The page builds the facts from its own pack and the server checks them first, so this is a guard.
16. **The server keeps one Filed_Bug per function.** When the posted `filed` list names a function twice, `validFacts` keeps the last entry in the place of the first, the same rule the page uses. Requirement 18.5 lists every case that gets 400. This one is not among them.
17. **The brief card's size.** `.brief-card` is the container, with `aspect-ratio: 16 / 9` and `width: min(100%, calc((100dvh - 156px) * 16 / 9))`. The 156 px holds the screen's 24 px top and bottom padding, the 44 px `Functions` row with its 16 px gap and the 48 px Top_Bar Part B adds. Lines use `font-size: max(16px, 3.2cqi)` and the heading `max(16px, 4.5cqi)`. At 1152 by 720 the card is about 1002 by 564 px with 32 px lines. With up to 3 Filed_Bugs of 20 character names every line fits. The card never hides overflow: beyond that it grows taller and the page may scroll, as quality.md allows on a screen that cannot fit.
18. **The Planted_Bug_Screen and the Brief_Screen in Part A.** Each is a `<main>` with its own header row and a `Functions` button (class `back-button`) that returns to the function list. Part B keeps that button and adds the Top_Bar above.
19. **Rows on the function list.** The rows of the function list are full width row buttons inside the grouped panel (Requirement 24.3). They stay rows. Every other button is a Pill (Requirement 26.3).
20. **The 1978 skin's reach.** In the tokens task the skin still covers the whole Function_Screen of the 1978 room, as today, now by pointing the usual tokens at the green tokens inside `.skin-1978`. In the screens task of Part B the same re-pointing moves to the room's code and its card only (Requirement 27.1). The page around them keeps the usual tokens (Requirement 27.6). The class `skin-1978` stays on the `<main>`.

## Architecture

```mermaid
flowchart LR
  subgraph tools["tools/ (Node only)"]
    AN["analyze.ts (extended)\ncalls the planter"]
    DE["defense.ts (new)\nDefense_Planter, Compare_Flip"]
    GH["ghosts.ts (extended)\nexports firstSplice, applySplice guard"]
    BU["bundle.ts (slice 1)\nbundleFunction"]
    NS["node-sandbox.ts (slice 1)\nrunBundle"]
    LO["local.ts (slice 3, extended)\nroute /api/defense"]
    BF["brief-file.ts (new)\nvalidFacts, briefFileText"]
    SW["safe-write.ts (slice 3)\nplanWrites, writePlanned"]
    PK["pack.ts (slice 1)\nassertNoPrivatePaths"]
  end
  subgraph engine["src/engine/ (pure)"]
    EX["expose.ts (new)\nExpose_Check, Changed_Span, words"]
    BR["brief.ts (new)\nBrief_Builder"]
    GR["grade.ts (slice 1)"]
    TY["types.ts (unchanged)"]
  end
  subgraph player["src/player/ (React + Worker)"]
    APP["App.tsx (extended)\nscreens, Session_Record"]
    SE["session.ts (new)"]
    PP["pack.ts (extended)\nusableDefenseBug"]
    FL["FunctionList.tsx (extended)\nHomeScreen buttons"]
    FS["FunctionScreen.tsx (extended)\nstartAt, onPrediction"]
    CB["CodeBox.tsx (new, moved)"]
    PB["PlantedBug.tsx (new)"]
    EF["exposeFlow.ts (new)"]
    BS["Brief.tsx (new)"]
    GA["GhostAnswer.tsx (slice 3, extended)\nonFiled"]
    LM["local.ts (slice 3, extended)\npostDefense"]
    RN["runner.ts (extended)\nrunTwice"]
    GM["GhostMark.tsx (Part B)"]
    TB["TopBar.tsx (Part B)"]
    SWP["swap.ts (Part B)"]
  end
  REPO[("Analyzed_Repo\n.ghost-run/brief.json")]

  AN --> DE
  DE --> GH
  DE --> BU
  DE --> NS
  DE --> GR
  LO --> BF
  BF --> BR
  BF --> SW
  BF --> PK
  SW --> REPO
  EX --> GR
  BR --> TY
  APP --> SE
  APP --> PP
  APP --> FL
  APP --> FS
  APP --> PB
  APP --> BS
  APP --> LM
  APP --> TB
  APP --> SWP
  SE --> BR
  FS --> CB
  FS --> GA
  PB --> CB
  PB --> EF
  EF --> EX
  EF --> RN
  BS --> BR
  TB --> GM
```

Boundaries that never bend, carried from the earlier slices:

- `src/engine` uses no DOM, no Node APIs and no network. `expose.ts` imports only `grade.ts`. `brief.ts` imports only `types.ts`. Neither file holds `http://`, `https://` or `fetch(` or any import that does not start with `.`, so `tests/engine-guard.test.ts` and the engine guard hook pass (Requirement 31.1).
- Repo code runs only inside QuickJS. The planter runs the original and every Copy through `runBundle` in `tools/node-sandbox.ts` (Requirement 1.10). The page runs both through the sandbox Worker.
- The Local_Server writes only the State_File, the Test_File, the Handoff_File and now the Brief_File in the Analyzed_Repo (Requirement 18.10).
- In Local_Mode the page fetches only `/api/pack`, `/api/state`, `/api/flip` and `/api/defense` on its own origin. In Website_Mode it fetches only `/examples/*.json` (Requirement 17.5).
- No package is added. The planter uses `typescript`, `esbuild` (through `bundleFunction`) and the QuickJS packages already listed (Requirements 31.2 to 31.5).

### The planter inside the Analyzer

```mermaid
sequenceDiagram
  participant A as analyze()
  participant D as draftPack()
  participant P as proveRooms()
  participant F as plantDefense()
  participant B as bundleFunction()
  participant Q as runBundle() (QuickJS)
  A->>D: repoPath
  D-->>A: { pack, files, ctx, ... }
  A->>P: draft.pack.rooms
  P-->>A: proven rooms (inputs, outputs, ghosts)
  A->>F: rooms, planterSteps(ctx, files)
  loop rooms in plantOrder (run, not planted, most used first)
    loop changes: compare-flip, then RULES, minus the Room's ghost rules
      F->>B: applySplice then bundle the Copy
      alt build fails
        F->>F: next change
      else builds
        F->>Q: original on each stored input (once per Room)
        F->>Q: the Copy on each stored input, 200 ms each
        alt copyDiffers
          F-->>A: [DefenseBug]
        end
      end
    end
  end
  F-->>A: [] when nothing differs
  A->>A: pack = { ...draft.pack, rooms, defenseBugs }
  A->>A: writePack (assertNoPrivatePaths)
```

### Exposing the planted bug

```mermaid
sequenceDiagram
  participant S as Planted_Bug_Screen
  participant E as exposeFlow.runExpose
  participant R as runner
  participant W as Sandbox_Worker
  S->>E: text from the box
  E->>E: argsLiteral(text)
  E->>R: read(literal)
  R->>W: read message
  alt not one value
    E-->>S: unreadable, with the Answer_Reader's message
  end
  E->>R: runTwice(DefenseBug.bundle, literal)
  alt timeout or two answers
    E-->>S: timeout or twoAnswers, nothing graded
  end
  E->>R: runTwice(Room.bundle, literal)
  alt timeout or two answers
    E-->>S: timeout or twoAnswers, nothing graded
  end
  E->>E: exposeCheck(copy, code) with grade
  E-->>S: checked result
  opt exposed
    S->>S: band on DefenseBug.line, change line, box read only
    S->>S: onExposed(text) into the Session_Record
  end
```

### The brief in local mode

```mermaid
sequenceDiagram
  participant L as function list
  participant A as App
  participant B as Brief_Screen
  participant S as Local_Server
  participant R as Analyzed_Repo
  L->>A: Brief pressed
  A->>A: facts = briefFacts(session, usable)
  A->>B: lines = buildBrief(facts, pack)
  opt Local_Mode
    A->>S: POST /api/defense facts (Content-Type, X-Ghost-Run: 1)
    S->>S: Host, POST headers, 1 MB, JSON checks
    S->>S: validFacts(pack, body)
    S->>S: planWrites(root, [".ghost-run/brief.json"])
    S->>S: buildBrief on the checked facts, assertNoPrivatePaths
    S->>R: writePlanned brief.json
    S-->>A: 200 { "ok": true }, or 400 with nothing written
  end
```

## Components and Interfaces

Types are TypeScript. Every type from the earlier slices is imported from its home module and never redefined.

### Part A tools: tools/ghosts.ts (extended)

```ts
export type Edit = { at: number; start: number; end: number; text: string }; // was private
export function firstSplice(fn: ts.FunctionLikeDeclaration, source: ts.SourceFile,
  match: (node: ts.Node) => Edit | null): Splice | null;           // was private, unchanged
export function applySplice(code: string, roomLine: number, splice: Splice): string;
```

- `firstSplice` and `Edit` become exports. Their code does not change.
- `applySplice` adds one check before it changes anything: when `splice.after` holds `\n`, `\r`, U+2028 or U+2029 it throws `Line <N> of the change holds a line break.` (Requirement 3.6). Every other check stays.

### Part A tools: tools/defense.ts (new, the Defense_Planter)

```ts
import type ts from "typescript";
import type { DefenseBug, Room, RuleId } from "../src/engine/types.ts";
import type { RunResult } from "../src/engine/sandbox.ts";
import type { Rule, Splice } from "./ghosts.ts";

export const COMPARE_FLIP: RuleId = "compare-flip";
// The flipped text for a comparison token, or null for any other token.
export function flipOperator(kind: ts.SyntaxKind): string | null;
// The first comparison in source order, flipped (Requirements 2.1 to 2.3).
export const compareFlip: Rule;

export type Change = { rule: RuleId; splice: Splice };
// Run functions that are not planted, most usedBy first, pack order on ties (Requirements 1.4, 1.12).
export function plantOrder(rooms: Room[]): Room[];
// compare-flip, then RULES in order, minus any rule id already a Ghost of the Room (Requirements 1.5, 1.6).
export function changeOrder(room: Room): RuleId[];
// True when some input has an original that returned and a Copy that returned a result
// the Grader reports different or failed with "error" or "memory" (Requirement 1.8).
export function copyDiffers(original: (RunResult | null)[], copy: (RunResult | null)[]): boolean;

export type Built = { code: string; bundle: string };
export type PlantSteps = {
  changes(room: Room): Change[];                       // the splices that apply, in changeOrder
  build(room: Room, change: Change): Promise<Built | null>; // null when the Copy does not build
  run(bundle: string, args: string): Promise<RunResult | null>; // null on a host failure
};
// At most one DefenseBug (Requirements 1.2, 1.7, 1.9, 1.11).
export function plantDefense(rooms: Room[], steps: PlantSteps): Promise<DefenseBug[]>;
// The real steps: TypeScript nodes from files, bundleFunction with ctx, runBundle at 200 ms.
export function planterSteps(ctx: BundleContext, files: ParsedFile[]): PlantSteps;
```

- `compareFlip` calls `firstSplice` with a match that returns `{ at, start, end, text }` for the operator token of a comparison, where `at` and `start` are `operatorToken.getStart(source)`, `end` is `operatorToken.end` and `text` is `flipOperator(kind)`. It reads the syntax tree only, with no type checking (Requirement 2.4).
- `changeOrder(room)` is `[COMPARE_FLIP, ...RULES.map((r) => r.id)]` with every id in `room.ghosts.map((g) => g.rule)` removed.
- `planterSteps(ctx, files).changes(room)` finds the parsed function with `file === room.file` and `name === room.name`. It runs `compareFlip` and each rule in `changeOrder(room)` on `fn.node` and `f.sourceFile` and keeps each splice that is not `null`, in that order. A Room it cannot find gives no changes.
- `build(room, change)` calls `applySplice(fn.code, fn.line, change.splice)`, then `bundleFunction(ctx, f.file, fn.name, fn.exportName, { line: fn.line, code: fn.code, changed })`, the same call `buildGhosts` makes for a Ghost (Requirement 3.3). A throw from `applySplice` or a bundle result with `ok: false` gives `null` (Requirement 1.11). `Room.code` is `fn.code`, so `code` keeps the line count of `Room.code` (Requirement 3.7).
- `run(bundle, args)` calls `runBundle({ bundle, args, timeoutMs: GENERATED_BUDGET_MS })` and returns `null` if it throws (Decision 4, Requirement 1.10).
- `plantDefense` walks `plantOrder(rooms)`. For each Room it walks `steps.changes(room)`. For each change that builds, it runs the original on every `Room.inputs` entry once per Room (Decision 3), runs the Copy on every entry and calls `copyDiffers`. The first change that differs returns `[{ roomId: room.id, rule: change.rule, line: change.splice.line, code: built.code, bundle: built.bundle }]` and stops (Requirements 1.7, 3.1). If none differs, it returns `[]` (Requirement 1.9).
- `copyDiffers` compares with `grade(decode(a.value), decode(b.value))` when both returned. A `timeout` on either side never counts (Requirement 1.8, Assumption 4).

### Part A tools: tools/analyze.ts (extended)

- `Draft` gains `files: ParsedFile[]` and `ctx: BundleContext`. `draftPack` returns the values it already builds.
- `analyze` becomes: `draftPack`, then `proveRooms`, then `plantDefense(rooms, planterSteps(draft.ctx, draft.files))`, then `pack = { ...draft.pack, rooms, defenseBugs }`, then `writePack` (Requirements 1.1, 3.4). `writePack` runs `assertNoPrivatePaths` on the whole pack text as before.
- `Counts`, `summaryLine` and `main` do not change (Decision 5).

### Part A engine: src/engine/expose.ts (new, the Expose_Check)

```ts
// One side's run, already decoded. A failure of kind "error" or "memory" is a throw.
export type Side = { ok: true; value: unknown } | { ok: false };
export type ExposeKind = "copyThrew" | "codeThrew" | "differ" | "same" | "bothThrew";
export type ExposeResult = { exposed: boolean; kind: ExposeKind; copy?: unknown; code?: unknown };
export function exposeCheck(copy: Side, code: Side): ExposeResult;

// Result words as parts. The screen draws a value with showValue and a code part in the code font.
export type Part = { text: string } | { value: unknown } | { code: string };
export function exposeParts(result: ExposeResult): Part[];

export type Span = { before: string; after: string };
// The untrimmed cut: a = a.slice(0, start) + a.slice(start, endA) + a.slice(endA), and the same
// start with endB for b, where a.slice(endA) === b.slice(endB).
export function spanBounds(a: string, b: string): { start: number; endA: number; endB: number };
export function changedSpan(a: string, b: string): Span;  // Decision 11
// The line at fileLine in each code text, both numbered from roomLine.
export function changedLines(roomCode: string, copyCode: string, roomLine: number, fileLine: number): Span;
export function changeParts(fileLine: number, span: Span): Part[];
```

- `exposeCheck` maps the four cases (Requirements 8.2 to 8.5): both returned and `grade(copy, code).equal` false gives `differ` with `exposed: true`. Both returned and equal gives `same` with `exposed: false`. Only the Copy threw gives `copyThrew` and only the code threw gives `codeThrew`, both with `exposed: true`. Both threw gives `bothThrew` with `exposed: false`. The runner has already decoded each value with `decode` (Requirement 8.9).
- `exposeParts` gives the exact words of Requirements 9.3 to 9.7:

| Kind | Parts |
| --- | --- |
| `copyThrew` | `The copy threw an error. The code returned ` X `.` |
| `codeThrew` | `The copy returned ` X `. The code threw an error.` |
| `differ` | `The copy returned ` X `. The code returned ` Y `.` |
| `same` | `The copy and the code both returned ` X `.` |
| `bothThrew` | `The copy and the code both threw an error.` |

- `changeParts(N, span)` gives `The hidden change is on line ` N `: ` code(before) ` became ` code(after) `.` (Requirement 10.2). For `if (a > b) {` on line 99 it reads `The hidden change is on line 99: > became >=.` (Requirement 10.3).

### Part A engine: src/engine/brief.ts (new, the Brief_Builder)

```ts
import type { RoomPack } from "./types.ts";

export type Prediction = { roomId: string; index: number; right: boolean };
export type BriefFacts = {
  predictions: Prediction[];                         // in answer order
  planted: { roomId: string; found: boolean } | null; // null when the pack has no Usable_Defense_Bug
  filed: { roomId: string; test: boolean }[];        // one per function, in first filed order
};
export type LinkTarget = { kind: "function"; roomId: string; index: number } | { kind: "planted" };
export type BriefPart = { text: string; link?: LinkTarget };
export type BriefLine = {
  id: "predictions" | "planted" | "filed" | "review";
  parts: BriefPart[];
  link?: LinkTarget; // set when the whole line is one link
};

export function buildBrief(facts: BriefFacts, pack: RoomPack): BriefLine[];
export function lineText(line: BriefLine): string;        // the parts' text joined
export function joinNames(names: string[]): string;       // "a", "a and b", "a, b and c"
export const REVIEW_LIMIT = 3;
```

`buildBrief` reads only the facts and the pack (Requirement 13.1). It writes the lines in this order (Requirement 13.13):

1. **predictions.** With no Prediction: `No predictions yet.` with no link (Requirements 13.3, 14.8). Otherwise `<right> of <total> predictions right.`, with `prediction` when `<total>` is 1 (Requirement 13.2). Its whole line links to the first wrong Prediction's `{ roomId, index }`, or to the first Prediction when none is wrong (Requirements 14.3, 14.4).
2. **planted**, only when `facts.planted` is not `null` (Requirement 13.5): `1 planted bug found.` when `found` is true, else `0 planted bugs found.` (Requirement 13.4). Its whole line links to `{ kind: "planted" }` (Requirement 14.5).
3. **filed**, only when `facts.filed` is not empty (Requirement 13.9): `1 bug filed from your answer (<entry>).` for one (Requirement 13.6) and `<n> bugs filed from your answers (<entries>).` joined by `; ` for 2 or more (Requirement 13.7). Each entry is the linked `Room.name`, then the plain text `, test added` when `test` is true (Requirement 13.8). Each name links to that function's first wrong Prediction, else to `{ roomId, index: 0 }` (Requirements 14.6, 14.7).
4. **review**, only when a function has a wrong Prediction (Requirement 13.12): `Review tonight: <names>.` The names are the functions with a wrong Prediction, most wrong first, ties by the place of each one's first wrong Prediction, at most `REVIEW_LIMIT` (Requirement 13.10), joined by `joinNames` (Requirement 13.11). Each name links to that function's first wrong Prediction, else to its first input (Requirements 14.6, 14.11).

The Brief_Builder's own words hold no `%` and none of the words `Ready`, `score` and `percent` (Requirement 13.14). For the facts in Requirement 13.15 it writes `6 of 8 predictions right.`, `1 planted bug found.`, `1 bug filed from your answer (topScores, test added).` and `Review tonight: smart and topScores.`

### Part A tools: tools/brief-file.ts (new)

```ts
import type { BriefFacts } from "../src/engine/brief.ts";
import type { RoomPack } from "../src/engine/types.ts";

export const BRIEF_FILE = ".ghost-run/brief.json";
export type BriefContext = { root: string; repoName: string; pack: RoomPack };
// The checked facts, rebuilt from known fields only, or null (Requirement 18.5).
export function validFacts(pack: RoomPack, body: unknown): BriefFacts | null;
// { repo, facts, lines } as JSON with 2 space indents and one line feed at the end (Requirements 18.3, 18.8).
export function briefFileText(repoName: string, facts: BriefFacts, pack: RoomPack): string;
export function handleDefense(ctx: BriefContext, body: unknown): Handled; // Handled from tools/flip-request.ts
```

- `validFacts` needs `body` to be a plain object with `predictions` an array, `planted` either `null` or a plain object and `filed` an array. Each Prediction needs `roomId` naming a Room with tier `"run"`, `index` an integer position in that Room's `inputs` and `right` a boolean. `planted` needs `roomId` equal to the `roomId` of a DefenseBug in `pack.defenseBugs` and `found` a boolean. Each Filed_Bug needs `roomId` naming a Room in the pack and `test` a boolean. Any failure gives `null`. It rebuilds each entry from these fields only, so no other field the page sends reaches the file. Two Filed_Bugs for one function keep the last note in the first place (Decision 16).
- `briefFileText` is `JSON.stringify({ repo: repoName, facts, lines: buildBrief(facts, pack).map(lineText) }, null, 2) + "\n"`. `JSON.stringify` writes only line feeds.
- `handleDefense` runs in this order. The first failing step decides the response:
  1. `validFacts`, else 400 `{ "error": "The brief facts are not valid." }` and nothing written (Requirement 18.5).
  2. `planWrites(ctx.root, [BRIEF_FILE])` from `tools/safe-write.ts`, else 400 and nothing written. That refuses a link anywhere on the path and any Real path outside `<repo>/.ghost-run` (Requirement 18.7).
  3. `briefFileText`, then `assertNoPrivatePaths(text, ctx.root)` from `tools/pack.ts`, else 400 (Requirement 18.9).
  4. `writePlanned(plan.files, [text])`. That replaces a file already there (Requirement 18.4). Success is 200 `{ "ok": true }` (Requirement 18.2). A failed write is 500 `{ "error": "Could not write the brief." }`.

### Part A tools: tools/local.ts (extended)

- The POST route check in the request checks flowchart of the third slice now accepts `/api/state`, `/api/flip` and `/api/defense`. `POST /api/defense` passes the same Host, `Content-Type`, `X-Ghost-Run`, 1 MB and JSON checks before `handleDefense` (Requirements 18.1, 18.10).
- `handleDefense` gets `{ root, repoName, pack }`, the same context `handleState` gets. It writes only the Brief_File (Requirement 18.6).

### Part A player: src/player/pack.ts (extended)

```ts
export type UsableBug = { bug: DefenseBug; room: Room };
export function usableDefenseBug(pack: RoomPack): UsableBug | null; // Decision 6
```

`loadPack`, `loadLocalPack`, `isRoomPack` and their messages stay as they are (Requirement 5.5). Every DefenseBug that is not the Usable_Defense_Bug is ignored (Requirement 5.4).

### Part A player: src/player/session.ts (new, the Session_Record)

```ts
import type { BriefFacts, Prediction } from "../engine/brief.ts";
import type { UsableBug } from "./pack.ts";

export type SessionRecord = {
  predictions: Prediction[];           // in answer order
  exposed: string | null;              // the Exposing_Input text
  filed: { roomId: string; test: boolean }[]; // one per function, in first filed order
};
export const EMPTY_SESSION: SessionRecord;
export function addPrediction(s: SessionRecord, p: Prediction): SessionRecord;
export function addFiled(s: SessionRecord, roomId: string, test: boolean): SessionRecord; // Decision 14
export function setExposed(s: SessionRecord, text: string): SessionRecord;
export function briefFacts(s: SessionRecord, usable: UsableBug | null): BriefFacts;
```

- Each function returns a new record and changes none. `App.tsx` keeps one record in `useState(EMPTY_SESSION)`, so it lasts one page load and starts empty on each load (Requirement 11.5).
- `briefFacts` sets `planted` to `{ roomId: usable.bug.roomId, found: s.exposed !== null }` when `usable` is set and to `null` otherwise.

### Part A player: src/App.tsx (extended)

```ts
type Screen =
  | { kind: "list" }
  | { kind: "function"; room: Room; startAt?: number }
  | { kind: "planted"; text: string }
  | { kind: "brief"; lines: BriefLine[] };
```

- `App` replaces `open: Room | null` with `screen: Screen` and adds `session: SessionRecord`. `usable` is `usableDefenseBug(pack)` once the pack loads.
- `openBrief()` builds the facts and the lines, sets the Brief screen and, in Local_Mode only, calls `postDefense(facts)` once (Decision 13, Requirements 17.1, 17.2). A failed post changes nothing and is not retried (Requirement 17.3).
- `followLink(target)` opens `{ kind: "function", room, startAt: index }` for a function target (Requirement 15.1). For the planted target it opens `{ kind: "planted", text: session.exposed ?? "" }` (Requirements 15.2, 15.3).
- `onPrediction(p)` calls `addPrediction`. `onExposed(text)` calls `setExposed`. `onFiled(roomId, test)` calls `addFiled` in Local_Mode only (Requirement 11.6).

### Part A player: src/player/FunctionList.tsx (extended)

- `HomeScreenProps` gains `usable: UsableBug | null`, `onPlanted: () => void` and `onBrief: () => void`.
- Once a pack loads, `HomeScreen` shows a row `home-actions` under the title with `Expose the planted bug` (class `planted-button`) when `usable` is set and `Brief` (class `brief-button`) always (Requirements 5.1, 5.2, 12.1). With no Usable_Defense_Bug, no `Expose the planted bug` shows (Requirement 4.3).
- `FunctionList` itself gets no new button, so the Function_Screen's `Functions` list shows neither (Requirement 5.6).

### Part A player: src/player/CodeBox.tsx (new, moved from FunctionScreen.tsx)

```ts
export type CodeBoxProps = { label: string; line: number; code: string; band?: number }; // band in file numbering
```

The first slice's `CodeBox` moves to its own file so the Planted_Bug_Screen can use it. The markup stays: `pre.code-box` with `tabIndex={0}`, `role="region"`, `aria-label`, and `span.code-row` holding `span.code-number` and `span.code-text`. With `band` set, the row at `band - line` adds the class `code-band`. The Function_Screen calls it with `label={"Code of " + room.name}`, `line={room.line}` and `code={room.code}` and no band, so its markup is unchanged.

### Part A player: src/player/FunctionScreen.tsx (extended)

- `FunctionScreenProps` gains `startAt?: number`, `onPrediction?: (p: Prediction) => void` and `onFiled?: (roomId: string, test: boolean) => void`.
- `Question` starts at `startAt ?? 0` and its key becomes `room.id + ":" + (startAt ?? 0)`. Every later input still comes from `pickNext`, which calls the second slice's `nextInput` (Requirement 15.4).
- In `check()`, right after a graded result that is not stale, it calls `onPrediction({ roomId: room.id, index: at, right: result.equal })`. That includes answers in "Beat your ghost". A stale result, a timeout, two answers and an unreadable answer call nothing (Requirements 11.1, 11.2).
- It passes `onFiled` to the third slice's `GhostAnswer`.

### Part A player: src/player/GhostAnswer.tsx (slice 3, extended)

After a write that worked, when `written` holds `handoffPath(room.name)`, it calls `onFiled(room.id, written.includes(testPath(room.name)))` (Requirement 11.3). It never calls it in Website_Mode, where nothing is written.

### Part A player: src/player/runner.ts (extended)

```ts
export type Twice =
  | { kind: "value"; value: unknown }
  | { kind: "threw"; message: string }  // both runs failed with "error" or "memory" the same way
  | { kind: "timeout" }                  // a run passed its deadline or the watchdog stopped it
  | { kind: "twoAnswers" };              // the two runs disagree
// Runs a bundle twice behind the 3 second watchdog, as check does.
runTwice(bundle: string, args: string): Promise<Twice>;
```

`runTwice` reuses `runOnce` and `agree`. `check`, `read` and the rest stay as they are.

### Part A player: src/player/exposeFlow.ts (new)

```ts
import type { ExposeResult } from "../engine/expose.ts";
import type { Outcome, Runner } from "./runner.ts";

export type ExposeOutcome =
  | { kind: "checked"; result: ExposeResult }
  | Extract<Outcome, { kind: "timeout" | "twoAnswers" | "unreadable" | "answerTimeout" }>;
export function argsLiteral(text: string): string; // Decision 7
export function runExpose(runner: Runner, copyBundle: string, codeBundle: string, text: string): Promise<ExposeOutcome>;
```

`runExpose` follows the sequence in Architecture and Decision 8 (Requirements 7.2 to 7.5, 8.1, 8.7, 8.8). It reads with `runner.read` and gives `unreadable` with the Answer_Reader's message when the text is not one value. A `threw` side becomes `{ ok: false }` for `exposeCheck`.

### Part A player: src/player/PlantedBug.tsx (new, the Planted_Bug_Screen)

```ts
export type PlantedBugProps = {
  usable: UsableBug;
  runner: Runner;
  initialText: string;           // "" or the Exposing_Input text (Requirements 15.2, 15.3)
  onExposed: (text: string) => void;
  onBack: () => void;            // the Functions button
};
```

- `<main className="planted-screen">` holds a header row with `<h1 className="planted-title">This copy of <name> from <file> has one hidden change.</h1>` and the `Functions` button (class `back-button`) (Requirements 6.1, 6.7). Under it: `<p className="planted-ask">Find an input where the copy and the code give different results.</p>` (Requirement 6.2). No `Planted for the demo` label shows (Requirement 6.3). `<name>` is `Room.name` and `<file>` is `Room.file`, both through `showInvisible`, so the screen shows only the repo relative path (Requirements 32.1, 32.2).
- `CodeBox` shows `DefenseBug.code` from `Room.line` with `band` set only once exposed (Requirements 6.4, 6.5, 10.1). Before that the screen shows no rule id, no changed line and no original code (Requirement 6.6). When the band lights, the box scrolls so the band row is in view.
- `<form className="question-form">` holds `<code className="question-call">{name + "("}</code>`, `<input className="answer-box">` labeled by the `planted-ask` line, `<code className="question-call">)</code>` and `<button className="check-button">` (Requirement 7.1). Enter submits the form (Requirement 7.2). Check reads `Starting the sandbox…` and is disabled until the runner is ready (Requirement 7.6). After 500 ms it reads `Running…` until the check ends (Requirement 7.7).
- One `<p className="result ..." role="status" aria-live="polite">` holds the result, so each result is announced (Requirement 9.9). A checked result shows the `Right` mark (`✓`, class `result-right`) when exposed and the `Not quite` mark (`✗`, class `result-wrong`) when not, both in the first slice's `strong.result-state` markup (Requirements 9.1, 9.2). Then come the `exposeParts` words, each value through `showValue` (Requirement 9.8). When exposed, `changeParts` follows, its two code parts in `code.expose-code` through `showInvisible` (Requirement 10.5). The other outcomes use the first slice's words through `ResultWords`, now exported from `src/player/ResultLine.tsx` with no other change.
- On an exposing result it calls `onExposed(text)` (Requirement 10.7) and applies Decision 9.

### Part A player: src/player/Brief.tsx (new, the Brief_Screen)

```ts
export type BriefScreenProps = {
  lines: BriefLine[];
  pack: RoomPack;
  onLink: (target: LinkTarget) => void;
  onBack: () => void; // the Functions button
};
```

- `<main className="brief-screen">` holds the `Functions` button (class `back-button`) and `<section className="brief-card" aria-labelledby>` with `<h1 className="brief-title">Brief</h1>` at the top (Requirements 12.2 to 12.4). Each line is `<li className="brief-line">` in `<ul className="brief-lines">`.
- A line with `link` draws all its text as one `a.brief-link`. A line without one draws each part with `link` as its own `a.brief-link` and the rest as text (Requirements 14.1, 14.2). `No predictions yet.` has no link (Requirement 14.8). Names go through `showInvisible`.
- Links are underlined (Requirement 14.9) and take the shared focus ring (Requirement 14.10). Decision 12 sets how they work.
- The card follows Decision 17 (Requirements 16.1 to 16.7).

### Part A player: src/player/local.ts (slice 3, extended)

```ts
export function postDefense(facts: BriefFacts, fetchFn: PostFn): Promise<boolean>;
```

It posts to `/api/defense` with `Content-Type: application/json` and `X-Ghost-Run: 1`, resolves `false` on any failure and never retries (Requirements 17.1, 17.3). The body is the facts only: room ids, input positions and booleans. It holds no line text, no file text and no path (Requirement 17.4).

### Part B player: src/player/GhostMark.tsx (new, the Ghost_Mark)

```ts
export type GhostMarkProps = { size: number; trail?: boolean; className?: string };
export function GhostMark({ size, trail = false, className }: GhostMarkProps): JSX.Element;
```

It draws the SVG in Requirement 22.11 with React's attribute names, `width` and `height` set to `size`, `className="ghost-mark"` plus any `className` given and `aria-hidden="true"` with `focusable="false"` (Requirements 22.1, 22.2, 22.4). The first `g` (the trail) renders only when `trail` is true (Requirement 22.3). The eyes keep `fill="#000"` and the eye lights `fill="#fff"`, as quality.md asks. The body and trail use `currentColor`. `.ghost-mark` sets `color: var(--color-glow)` and `filter: var(--glow-mark)` (Requirement 22.5).

```tsx
<svg className="ghost-mark" viewBox="0 0 64 64" width={size} height={size} aria-hidden="true" focusable="false">
  {trail && (
    <g stroke="currentColor" strokeWidth="3.2" strokeLinecap="round">
      <path d="M3 27h7" />
      <path d="M1.5 35h8" strokeOpacity=".7" />
      <path d="M4 43h5" strokeOpacity=".45" />
    </g>
  )}
  <g transform="translate(4 0) rotate(12 32 40)">
    <path fill="currentColor" d="M13 29A19 19 0 0 1 51 29L51 48C51 52.5 48.5 55.5 44.7 55.5C41.5 55.5 39.3 53.5 38.3 50.5C37.3 53.5 35.2 55.5 32 55.5C28.8 55.5 26.7 53.5 25.7 50.5C24.7 53.5 22.5 55.5 19.3 55.5C15.5 55.5 13 52.5 13 48Z" />
    <ellipse cx="28.2" cy="31" rx="3.7" ry="5.4" fill="#000" />
    <ellipse cx="40.6" cy="31" rx="3.7" ry="5.4" fill="#000" />
    <circle cx="29.4" cy="28.7" r="1.3" fill="#fff" />
    <circle cx="41.8" cy="28.7" r="1.3" fill="#fff" />
    <path d="M31.6 39.4q2.9 2.5 5.8 0" stroke="#000" strokeWidth="1.9" strokeLinecap="round" fill="none" />
  </g>
</svg>
```

### Part B player: src/player/glyph.tsx (rewritten inside)

```ts
export type GlyphProps = { label?: string; size?: number; trail?: boolean };
```

- `Glyph` keeps its file, its `label` and `size` props and its default size of 20 (Requirement 22.6). It renders `<span className="glyph"><GhostMark size={size} trail={trail === true} />{label && <span className="visually-hidden">{label}</span>}</span>` (Requirements 22.7, 22.9). The outer class `glyph` stays.
- `trail` is set only in the Mirror's `GhostLabel` (the label's mark, not the badge's) and in `GhostBeaten`'s title mark (Requirement 22.8). `GhostBeaten`'s mark grows from 28 to 32 px, as quality.md sets.
- `src/player/glyphShape.ts` has no importer left once the old favicon test goes, so this task deletes it.
- `.visually-hidden` is the usual clip pattern: 1 px square, `overflow: hidden`, `clip-path: inset(50%)`, `white-space: nowrap`, absolute position.

### Part B: public/favicon.svg and index.html

- `public/favicon.svg` becomes exactly the text in Requirement 23.1.
- `index.html` sets `<title>Ghost Run</title>` and adds `<meta name="theme-color" content="#000000">` (Requirements 23.2, 23.3). `App.tsx` already sets `document.title` to `APP_NAME`, which is `Ghost Run`.

### Part B player: src/player/TopBar.tsx (new, the Top_Bar)

```ts
export type TopBarProps = { onHome: () => void; repoLabel?: string };
```

- `<header className="top-bar">` holds `<a className="top-bar-home" href={location.pathname + location.search}>` with `<GhostMark size={22} />` and `<span>{APP_NAME}</span>` (Requirement 25.3). A click calls `preventDefault` and `onHome()`, which shows the function list of the loaded pack (Requirement 25.4). In Local_Mode the third slice's `Your repo: <folder name>` follows the link inside the bar (Requirement 25.5).
- `App.tsx` renders it above every screen except the function list (Requirement 25.1). It is the only new action in Part B (Requirement 25.6).
- `.top-bar` is `position: sticky; top: 0` at 48 px tall with `background: var(--black-72)`, `backdrop-filter: blur(20px)` and `border-bottom: 1px solid var(--white-8)` (Requirement 25.2). `.top-bar-home` is 44 px tall.

### Part B player: src/player/swap.ts (new)

```ts
export type SwapEnv = {
  reducedMotion: () => boolean;           // matchMedia("(prefers-reduced-motion: reduce)").matches
  doc: Pick<Document, "startViewTransition"> | object; // document in the page, a stub in tests
};
// Runs update as a Screen_Swap. Call only from an event handler.
export function swapScreen(update: () => void, env?: SwapEnv): void;
```

- With reduced motion, or when `"startViewTransition" in env.doc` is false, it calls `update()` at once (Requirements 28.6, 28.10).
- Otherwise it calls `doc.startViewTransition(() => flushSync(update))` and attaches an empty `catch` to `ready`, `finished` and `updateCallbackDone`, so a skipped transition logs no error (Requirements 28.4, 28.7).
- `App.tsx` calls it only inside click and submit handlers that change `screen` (Requirement 28.5). The CSS sets `::view-transition-old(root)` and `::view-transition-new(root)` to a 200 ms fade. No element gets a `view-transition-name` (Requirement 28.9).

### Configuration

- `package.json`: no new script and no new package.
- `tsconfig.app.json` and `tsconfig.node.json`: unchanged.

## Data Models

### DefenseBug as the planter writes it

```json
{
  "roomId": "src/limits.ts#isFull",
  "rule": "compare-flip",
  "line": 2,
  "code": "export function isFull(seats: number): boolean {\n  return seats > 10;\n}",
  "bundle": "...JavaScript that sets globalThis.__room..."
}
```

`line` is the splice line in file numbering. `code` is `Room.code` with the one change applied by `applySplice`. `bundle` is the Copy's bundle from `bundleFunction`. All paths in it are repo relative.

### The Compare_Flip table

| Token kind | Source | Written as |
| --- | --- | --- |
| `GreaterThanToken` | `>` | `>=` |
| `GreaterThanEqualsToken` | `>=` | `>` |
| `LessThanToken` | `<` | `<=` |
| `LessThanEqualsToken` | `<=` | `<` |
| any other token | | no change |

### Worked check: copyDiffers

| Input | Original | Copy | Counts as a difference |
| --- | --- | --- | --- |
| 0 | returns `true` | returns `false` | yes |
| 1 | returns `1` | throws, kind `"error"` | yes |
| 2 | returns `1` | stopped, kind `"memory"` | yes |
| 3 | returns `1` | stopped, kind `"timeout"` | no |
| 4 | throws | returns `1` | no |
| 5 | returns `[1]` | returns `[1]` | no |
| 6 | host failure (`null`) | returns `2` | no |

### Worked check: the Changed_Span

| Room line | Copy line | `before` | `after` |
| --- | --- | --- | --- |
| `if (a > b) {` | `if (a >= b) {` | `>` | `>=` |
| `return x;` | `return x + 1;` | `x;` | `x + 1;` |
| `total =  price;` | `total = - price;` | `=  price;` | `= - price;` |

In the third row the first cut gives an empty `before`, because the change sits between two spaces. One more word on each side gives the spans shown (Requirement 10.4).

### The Session_Record and the Brief_Facts

```json
{
  "predictions": [
    { "roomId": "src/components/kit/typo.ts#smart", "index": 0, "right": false },
    { "roomId": "src/lib/leaderboard.ts#topScores", "index": 0, "right": false }
  ],
  "planted": { "roomId": "src/lib/words.ts#plural", "found": true },
  "filed": [{ "roomId": "src/lib/leaderboard.ts#topScores", "test": true }]
}
```

The page keeps `exposed` (the Exposing_Input text) next to these facts. It never sends that text.

### Worked check: the brief lines (Requirement 13.15)

Facts: 8 Predictions with 6 right. The 2 wrong ones are on `smart` at answer 1 and `topScores` at answer 4, so `smart` comes first on the tie. The planted bug was exposed. One Filed_Bug for `topScores` with the Test_File written.

| Line | Text | Links |
| --- | --- | --- |
| predictions | `6 of 8 predictions right.` | whole line to `smart`'s wrong input |
| planted | `1 planted bug found.` | whole line to the Planted_Bug_Screen |
| filed | `1 bug filed from your answer (topScores, test added).` | `topScores` to its wrong input |
| review | `Review tonight: smart and topScores.` | `smart` and `topScores`, each to its wrong input |

### The Brief_File

```json
{
  "repo": "crosscheck-demo",
  "facts": { "predictions": [ ... ], "planted": { ... }, "filed": [ ... ] },
  "lines": [
    "6 of 8 predictions right.",
    "1 planted bug found.",
    "1 bug filed from your answer (topScores, test added).",
    "Review tonight: smart and topScores."
  ]
}
```

UTF-8 with line feed line ends and one line feed at the end. `repo` is the Repo_Folder_Name. `facts` holds only the checked fields. No time, path, user name or email (Requirements 18.3, 18.8, 18.9, 32.3).

### The /api/defense replies

| Case | Status | Body |
| --- | --- | --- |
| written | 200 | `{ "ok": true }` |
| facts fail a check in Requirement 18.5 | 400 | `{ "error": "The brief facts are not valid." }` |
| the Brief_File path is a link or outside `.ghost-run` | 400 | `{ "error": "..." }`, naming no path |
| the text would hold a private path | 400 | `{ "error": "..." }` |
| the write failed | 500 | `{ "error": "Could not write the brief." }` |

The Host, `Content-Type`, `X-Ghost-Run`, size and JSON checks answer 403, 413 and 400 exactly as for `POST /api/state`.

### The Token_Block (src/index.css)

The tokens task writes this one `:root` block. Every other CSS rule uses these properties (Requirements 21.1 to 21.5).

```css
:root {
  color-scheme: dark;

  /* Colors from quality.md */
  --color-bg: #000000;
  --color-panel: #1c1c1e;
  --color-raised: #2c2c2e;
  --color-line: #2c2c2e;
  --color-line-strong: #48484a;
  --color-text: #f5f5f7;
  --color-soft: #a1a1a6;
  --color-muted: #8e8e93;
  --color-glow: #ffffff;
  --color-right: #4fa3ff;
  --color-wrong: #f5a524;
  --color-ink: #000000; /* black words on a filled pill */

  /* Alpha steps */
  --white-2: rgb(255 255 255 / 0.02);
  --white-8: rgb(255 255 255 / 0.08);
  --white-10: rgb(255 255 255 / 0.1);
  --white-12: rgb(255 255 255 / 0.12);
  --white-20: rgb(255 255 255 / 0.2);
  --white-28: rgb(255 255 255 / 0.28);
  --white-32: rgb(255 255 255 / 0.32);
  --white-35: rgb(255 255 255 / 0.35);
  --white-55: rgb(255 255 255 / 0.55);
  --white-70: rgb(255 255 255 / 0.7);
  --black-72: rgb(0 0 0 / 0.72);
  --text-55: rgb(245 245 247 / 0.55);

  /* The 1978 room */
  --green-1978: #8be78b;
  --green-1978-bg: #0b0f0b;
  --green-2: rgb(139 231 139 / 0.02);
  --green-8: rgb(139 231 139 / 0.08);
  --green-10: rgb(139 231 139 / 0.1);
  --green-12: rgb(139 231 139 / 0.12);
  --green-20: rgb(139 231 139 / 0.2);
  --green-28: rgb(139 231 139 / 0.28);
  --green-32: rgb(139 231 139 / 0.32);
  --green-35: rgb(139 231 139 / 0.35);
  --green-55: rgb(139 231 139 / 0.55);
  --green-60: rgb(139 231 139 / 0.6);
  --green-70: rgb(139 231 139 / 0.7);

  /* Shadows and glows */
  --glow-mark: drop-shadow(0 0 6px var(--white-55)) drop-shadow(0 0 20px var(--white-20));
  --glow-line: 0 0 10px var(--white-70);
  --glow-button: 0 0 28px var(--white-35);
  --ring-focus: 0 0 0 8px var(--white-20);
  --glow-1978-text: 0 0 8px var(--green-35);
  --glow-1978-mark: drop-shadow(0 0 6px var(--green-55)) drop-shadow(0 0 20px var(--green-20));
  --glow-1978-line: 0 0 10px var(--green-70);
  --scanlines-1978: repeating-linear-gradient(to bottom, var(--green-8) 0 1px, transparent 1px 3px);

  /* Radii */
  --radius-small: 8px;
  --radius-input: 12px;
  --radius-panel: 20px;
  --radius-pill: 999px;

  /* Fonts */
  --font-text: system-ui, -apple-system, BlinkMacSystemFont, "Helvetica Neue", Arial, sans-serif;
  --font-code: ui-monospace, "SF Mono", SFMono-Regular, Menlo, Consolas, monospace;

  /* Motion */
  --ease-spring: linear(0, 0.07, 0.223, 0.401, 0.569, 0.711, 0.822, 0.902, 0.956, 0.99, 1.009, 1.018, 1.02, 1.019, 1.016, 1.012, 1.009, 1.006, 1.004, 1.002, 1.001, 1, 1, 1, 1);
  --ease-hover: cubic-bezier(0.2, 0.8, 0.2, 1);

  background: var(--color-bg);
  color: var(--color-text);
  font-family: var(--font-text);
  font-size: 16px;
  line-height: 1.5;
}
```

How the tokens task maps today's values (Requirement 21.3):

| Today | Token |
| --- | --- |
| `#0e1014` background, and the dark words on the filled Check | `--color-bg`, `--color-ink` |
| `#171a21` panel | `--color-panel` |
| `#1f2430` raised | `--color-raised` |
| `#e8e6e3` text | `--color-text` |
| `#9aa0a6` on line numbers, headings and labels (`code-number`, `function-list-heading`, `mirror-label`, `mirror-number`) | `--color-muted` |
| `#9aa0a6` on second lines (`function-screen-file`, `function-list-why`, `question-picked`, `question-note`, `result-where`, `rule-card-fits`, `flip-line`) | `--color-soft` |
| `#9aa0a6` on `function-list-file` | `--color-muted` (Requirement 24.4) |
| `#9aa0a6` on borders | `--color-line-strong` |
| `#8ab4f8` accent | `--color-glow` |
| `rgb(138 180 248 / 0.2)` band | `--white-12` |
| `rgb(232 230 227 / 0.55)` ghost text | `--text-55` |
| `#4fa3ff`, `#f5a524` | `--color-right`, `--color-wrong` |
| `#8be78b`, `#0b0f0b`, `rgb(139 231 139 / 0.55)` | `--green-1978`, `--green-1978-bg`, `--green-60` |
| `system-ui, sans-serif` and `ui-monospace, monospace` | `--font-text`, `--font-code` |
| `border-radius: 8px` | `--radius-small` |

Inside `.skin-1978` the tokens task points the usual tokens at the green ones (Requirement 21.6): `--color-bg`, `--color-panel` and `--color-raised` to `var(--green-1978-bg)`, `--color-text`, `--color-glow`, `--color-line` and `--color-line-strong` to `var(--green-1978)`, `--text-55` to `var(--green-60)` and `--white-12` to `var(--green-12)`. `--color-right` and `--color-wrong` keep their values. The same rules then draw the room in green.

### The Color_Test (tests/colors.test.ts)

1. Find every `.css` file under `src/` with `fs.readdirSync(..., { recursive: true })` and read each with `fs.readFileSync` (Requirement 21.7). No `?raw` import.
2. In `src/index.css` find `:root {`. Fail when there is none (Requirement 21.8) or more than one. The Token_Block runs from that brace to its matching `}`.
3. Remove the Token_Block from the text of `src/index.css`.
4. In what is left of every file, fail on any match of `/#[0-9a-fA-F]{3,8}\b/` or `/\b(?:rgba?|hsla?)\(/i` and report the file and line (Requirement 21.9).

### The launch look parts (Part B)

| Part | Look |
| --- | --- |
| page | `--color-bg`, text `--color-text`, `--font-text` |
| panels and cards (`code-box`, `mirror-grid`, `rule-card`, `function-list-group`, `ghost-answer`, `brief-card`, `play-side`) | `--color-panel`, 1 px `--color-line` border, `--radius-panel` |
| Filled_Pill (`check-button`, `next-button` when it is the next step, `planted-button`, the third slice's write and show buttons, `flip-button` when it stands alone) | `--color-text` fill, `--color-ink` words, `--radius-pill`, 44 px; hover `box-shadow: var(--glow-button)` |
| Clear_Pill (every other button) | no fill, 1 px `--color-line-strong` border, `--color-text` words, `--radius-pill`, 44 px or 32 px with the hit area rule |
| disabled | `--color-raised` fill, `--color-soft` words |
| inputs (`answer-box`) | `--color-raised` fill, `--radius-input` |
| tags (`planted-label`) | `--color-raised` fill, no border, `--color-soft` words at 14 px, `--radius-small` |
| band (`mirror-band`, `code-band`) | `--white-12` |
| ghost changed line | `--color-text` at full strength, `text-shadow: var(--glow-line)` |
| ghost text | `--text-55` |
| ghost panel border | 1 px dashed `--white-28` |
| badge (`mirror-badge`) | 26 px pill, `--white-8` fill, 1 px `--white-32` border |
| "Ghost beaten" | `linear-gradient(var(--white-10), var(--white-2))`, 1 px `--white-28` border, mark 32 px, title 28 px |
| focus | `outline: 2px solid var(--color-glow)`, `outline-offset: 3px`, `box-shadow: var(--ring-focus)`; `outline-offset: -2px` inside `code-box`, `mirror-grid`, `function-list` and `brief-card` |
| Top_Bar | see TopBar |
| 1978 skin (code and card only) | `--green-1978` on `--green-1978-bg` in `--font-code`, `text-shadow: var(--glow-1978-text)`, `background-image: var(--scanlines-1978)`, line numbers `--green-70`, band `--green-12`, glows `--glow-1978-line` and `--glow-1978-mark` |

Where each screen shows its one Filled_Pill (Requirement 26.4): the function list shows `Expose the planted bug` when it shows. The Function_Screen shows Check until the answer is checked, then Next. With the flip open and both choices showing, no pill is filled (Requirement 26.5). With only `The code's answer`, that one is filled. The Ghost_Answer_Screen fills `Write the failing test` or `Show the failing test`. The Planted_Bug_Screen fills Check until exposed. The Brief_Screen fills none.

### The function screen at 1152 by 720 (Requirement 33.5)

| Part | Height |
| --- | --- |
| Top_Bar | 48 px |
| top padding | 16 px |
| name and file | about 64 px |
| gap | 16 px |
| mirror, 6 code lines and its head (the 800 px tall rule) | about 192 px |
| gap | 16 px |
| row: the right half panel with the results, the rule card and the flip | about 320 px |
| total | about 672 px, under 720 |

### Motion (Part B, CSS only)

| Moment | Element | Motion | Rest state |
| --- | --- | --- | --- |
| a ghost is named | `.mirror-ghost`, `.mirror-head-ghost`, the stacked ghost panel | `translateX(-32px)` and opacity 0 to none over 500 ms on `--ease-spring` | in place |
| a ghost is named | the label's mark trail | `scaleX(1.6)` to none over 500 ms from the left | normal trail |
| a ghost is named | `.mirror-band` | `background-color` from transparent to `--white-12`, 300 ms delay | lit |
| a ghost is named | `.mirror-badge` | opacity 0 and `translateY(-4px)` to none, ends at 500 ms | settled |
| "Ghost beaten" | `.ghost-beaten` | `translateY(16px)` to none over 400 ms | in place |
| "Ghost beaten" | its mark | from scale 1 and full opacity to `translateY(-6px) scale(1.1)` and opacity 0.14 over 700 ms, 200 ms delay | faint after image |
| Screen_Swap | `::view-transition-old(root)`, `::view-transition-new(root)` | 200 ms cross fade | |
| hover and focus | buttons, links | 200 ms on `--ease-hover` | |

Every animated element rests in its end state, so the reduced motion rule in `src/index.css` shows the end state at once (Requirement 28.10). Each animation runs once, when its element mounts (Requirement 28.2). Nothing loops. Only opacity, transform, the band's light and the changed line's glow move (quality.md).

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system, essentially a formal statement about what the system should do. Properties serve as the bridge between human readable specifications and machine verifiable correctness guarantees.*

Part A is mostly pure logic with clear inputs and outputs: the splice, the operator flip, the planter's choice, the Expose_Check, the Changed_Span, the Brief_Builder, the Session_Record, the Usable_Defense_Bug check and the server's fact check. Their behavior varies with the input, so they get property tests. The screens, the server wiring, the Analyzer on a real fixture and all of Part B are rendering, wiring or styling. They get example, integration and smoke tests in the Testing Strategy.

The reflection after the prework folded these overlaps:

- Requirements 1.4, 1.5, 1.6 and 1.12 all describe the order the planter tries changes in. They become one property over the try order.
- Requirements 1.2, 1.7, 1.9 and 1.11 all describe which candidate wins. They become one model based property over fake steps.
- Requirements 8.2 to 8.6 and 9.3 to 9.7 both depend only on the two sides' kinds. They become one property over the Expose_Check and its words.
- Requirements 13.4 to 13.9, 13.13 and 13.14 all describe which lines appear, in what order and with which words. They become one property. The predictions count (13.2, 13.3, 19.5) and the review line (13.10, 13.11, 13.12) keep their own properties, since each checks a computed value.
- Requirements 3.6 and 3.7 are one property, since the planter's `code` comes from `applySplice`.
- Requirements 18.3 and 18.8 are one round trip property over the Brief_File text.

### Property 1: A splice keeps the line count and every other line

For any code text, any room line and any splice, `applySplice` either throws or returns text whose `split("\n")` has the same length as the code's, whose line at `splice.line - roomLine` holds the change and whose every other line is unchanged.

**Validates: Requirements 3.6, 3.7**

### Property 2: Compare_Flip flips exactly the first comparison

For any function source built from a list of binary expressions with operators drawn from `>`, `>=`, `<`, `<=`, `>>`, `>>>`, `===`, `+` and arrows, `compareFlip` returns `null` when the list holds no comparison and otherwise returns a splice whose `after` equals `before` with only the first comparison operator in source order replaced by its flipped form. Applying `flipOperator` twice gives back the original operator.

**Validates: Requirements 2.1, 2.2, 2.3**

### Property 3: The planter tries changes in the right order

For any list of Rooms with random tiers, `usedBy` counts, `planted` flags and ghost rule ids, `plantOrder` returns exactly the Rooms with tier `"run"` and no `planted: true`, sorted by `usedBy` from most to least with pack order kept on ties, and `changeOrder(room)` is `compare-flip` followed by the `RULES` ids in order with every rule id of the Room's ghosts removed.

**Validates: Requirements 1.4, 1.5, 1.6, 1.12**

### Property 4: The planter keeps the first Copy that builds and differs

For any list of Rooms and any fake steps where each candidate change either fails to build or builds with random run results, `plantDefense` returns at most one DefenseBug. It returns the first candidate in try order that builds and for which `copyDiffers` is true, with `roomId`, `rule`, `line`, `code` and `bundle` taken from that Room, change and build, and it returns `[]` when no candidate qualifies.

**Validates: Requirements 1.2, 1.7, 1.9, 1.11, 3.1**

### Property 5: A Copy differs exactly where the rule says

For any two equal length lists of run results (each a returned value, a failure of kind `"error"`, `"memory"` or `"timeout"`, or `null`), `copyDiffers` is true exactly when some position has an original that returned and a Copy that either returned a value the Grader reports different or failed with kind `"error"` or `"memory"`.

**Validates: Requirements 1.8**

### Property 6: The Expose_Check and its words follow the two sides

For any pair of sides, each a decoded value from the value arbitrary or a throw, `exposeCheck` reports exposed exactly when both returned and the Grader reports them different or exactly one side threw, and `exposeParts` gives the words of the matching case with the values of the sides that returned.

**Validates: Requirements 8.2, 8.3, 8.4, 8.5, 8.6, 8.9, 9.3, 9.4, 9.5, 9.6, 9.7**

### Property 7: The Changed_Span is a word aligned cut of both lines

For any line `a` and any line `b` made from `a` by replacing, inserting or deleting a random run of characters, where `a` differs from `b` and neither is only whitespace, `spanBounds(a, b)` gives `a.slice(0, start) === b.slice(0, start)` and `a.slice(endA) === b.slice(endB)`, `start` is 0 or follows a space, `endA` and `endB` are each the line end or a space, no cut splits a surrogate pair, and both spans of `changedSpan(a, b)` are non empty.

**Validates: Requirements 10.2, 10.4**

### Property 8: The predictions line counts the Predictions

For any Brief_Facts, the first line is `No predictions yet.` when there is no Prediction, and otherwise is `<right> of <total> predictions right.` (with `prediction` when `<total>` is 1) where `<right>` is the count of right Predictions, `<total>` is the count of Predictions and `<right>` is never above `<total>`.

**Validates: Requirements 13.2, 13.3**

### Property 9: The review line names the weakest functions in order

For any Brief_Facts over a generated pack, the `Review tonight` line is absent exactly when no Prediction is wrong, and otherwise names the first `min(3, k)` of the `k` functions with a wrong Prediction, sorted by wrong count from most to least with ties in the order of each one's first wrong Prediction, joined as `a`, `a and b` or `a, b and c` with no comma directly before `and`.

**Validates: Requirements 13.10, 13.11, 13.12**

### Property 10: The brief holds the right lines in the right order with plain words

For any Brief_Facts over a generated pack, the line ids appear in the order predictions, planted, filed, review; the planted line is present exactly when `planted` is not `null` and reads `1 planted bug found.` or `0 planted bugs found.` by `found`; the filed line is present exactly when `filed` is not empty, uses the singular form for one entry and the plural form with `; ` joins for more, and writes each entry as the name followed by `, test added` exactly when `test` is true; and no line holds `%` or the whole words `Ready`, `score` or `percent` in any case.

**Validates: Requirements 13.4, 13.5, 13.6, 13.7, 13.8, 13.9, 13.13, 13.14**

### Property 11: Every link points at the run that proves it

For any Brief_Facts over a generated pack, the predictions line links as a whole to the first wrong Prediction's room and index, or to the first Prediction when none is wrong, and has no link when there is no Prediction; the planted line links as a whole to the Planted_Bug_Screen; and each name in the filed and review lines links to that function's first wrong Prediction, or to index 0 when it has none.

**Validates: Requirements 14.3, 14.4, 14.5, 14.6, 14.7, 14.8, 14.11**

### Property 12: The Session_Record keeps every Prediction and one Filed_Bug per function

For any sequence of `addPrediction` and `addFiled` calls, the record's Predictions are exactly the added ones in order, and its Filed_Bugs hold one entry per function in the order each was first filed, each with the `test` note from that function's latest call.

**Validates: Requirements 11.1, 11.4**

### Property 13: The Usable_Defense_Bug is the first usable entry

For any pack with generated Rooms and a generated `defenseBugs` list that mixes usable entries with entries that break one condition (a missing Room, a read Room, an empty bundle, a line outside the code), `usableDefenseBug` returns the first entry that meets every condition with its Room, and `null` when none does.

**Validates: Requirements 4.3, 5.1, 5.4**

### Property 14: The server accepts exactly the valid facts

For any generated pack and any Brief_Facts built from its own Rooms, inputs and DefenseBugs, `validFacts` returns facts equal to the body. For any such body with one mutation from the list in Requirement 18.5 (an unknown or read room in a Prediction, an index out of range, a field that is not a boolean, a `planted` room that names no DefenseBug, a Filed_Bug room that names no Room), `validFacts` returns `null`.

**Validates: Requirements 18.5**

### Property 15: The Brief_File round trips its facts and lines

For any valid Brief_Facts over a generated pack, `JSON.parse(briefFileText(repo, facts, pack))` equals `{ repo, facts, lines: buildBrief(facts, pack).map(lineText) }`, and the text holds no carriage return and ends with exactly one line feed.

**Validates: Requirements 18.3, 18.8**

## Error Handling

The earlier slices' error paths stay as they are. This slice adds these.

| Where | Condition | Behavior |
| --- | --- | --- |
| planter | a change does not apply (`applySplice` throws) or the Copy does not bundle | skip it and try the next change (Requirement 1.11) |
| planter | `runBundle` throws (host failure) | that run counts as no result. `runBundle` drops its QuickJS so the next run loads a fresh one (Decision 4) |
| planter | a run passes 200 ms | that input does not count as a difference (Requirement 1.8) |
| planter | no change differs on any run function | write `defenseBugs: []` (Requirement 1.9) |
| `applySplice` | `splice.after` holds a line break | throw `Line <N> of the change holds a line break.` (Requirement 3.6) |
| Analyzer | the pack text holds a private path | `assertNoPrivatePaths` throws its `PackError` as before (Requirement 3.4) |
| page | `defenseBugs` is missing, not an array or holds no Usable_Defense_Bug | no `Expose the planted bug` button (Requirements 4.3, 5.4) |
| Planted_Bug_Screen | the sandbox is not ready | Check is disabled and reads `Starting the sandbox…` (Requirement 7.6) |
| Planted_Bug_Screen | the text is not one argument list | show the Answer_Reader's message, run nothing (Requirement 7.5) |
| Planted_Bug_Screen | the watchdog stops the read | `Stopped after 3 seconds. Your answer runs too long or forever.`, the first slice's words |
| Planted_Bug_Screen | a run of either side times out | `Stopped after 2 seconds. This input runs too long or forever.`, grade nothing (Requirement 8.7) |
| Planted_Bug_Screen | one side's two runs disagree | `This function gave two different answers. It is not graded.`, grade nothing (Requirement 8.8) |
| page, Local_Mode | `POST /api/defense` fails or returns an error | keep the brief on screen, no retry (Requirement 17.3) |
| /api/defense | Host, headers, size or JSON checks fail | 403, 413 or 400 as for `/api/state`, write nothing (Requirement 18.1) |
| /api/defense | the facts fail a check | 400, write nothing (Requirement 18.5) |
| /api/defense | the Brief_File path is a link or resolves outside `.ghost-run` | 400, write nothing (Requirement 18.7) |
| /api/defense | the text would hold a private path | 400, write nothing (Requirement 18.9) |
| /api/defense | the write fails | 500 `{ "error": "Could not write the brief." }` |
| Screen_Swap | the browser has no `document.startViewTransition` or reduced motion is on | swap at once (Requirements 28.6, 28.10) |
| Screen_Swap | a view transition is skipped or its update throws | the caught promises log nothing (Requirement 28.7) |
| Color_Test | no `:root` block, or a raw color outside it | fail with the file and line (Requirements 21.8, 21.9) |

Every message on screen uses plain words and shows no absolute path, user name or email. Server error bodies name no path. The Planted_Bug_Screen's result is announced through its live region and uses a shape and a word for each state, in blue and orange.

## Testing Strategy

Property tests use fast-check, which `package.json` already lists. No package is added. Each property test runs at least 100 iterations (`{ numRuns: 100 }` or more) and implements exactly one property above. Each carries a tag comment in this format:

`// Feature: mock-defense-and-brief, Property {number}: {property text}`

The runner is vitest. Tests for `src/` sit next to their module as `*.test.ts` or `*.test.tsx`. Tests for `tools/` sit in `tests/`. Arbitraries live in `tests/`, because the engine guard blocks a fast-check import in a non test engine file.

### Property tests (fast-check, 100 or more iterations)

- Property 1 in `tests/ghosts.test.ts`: generated multi line code, a room line and a splice whose `line` is anywhere (inside, outside, on the first line) and whose `after` sometimes holds `\n`, `\r`, U+2028 or U+2029.
- Property 2 in `tests/defense.test.ts`: source text `function f(a: number, b: number) { return [<e1>, <e2>, ...]; }` over generated operator lists, parsed with `ts.createSourceFile`.
- Properties 3, 4 and 5 in `tests/defense.test.ts`. Property 4 uses fake `PlantSteps` whose `build` and `run` return generated results and records each call, and compares `plantDefense` with a plain loop model.
- Property 6 and Property 7 in `src/engine/expose.test.ts`, with values from `tests/value-arb.ts`. Property 7 also uses strings with spaces, emoji and lone surrogates.
- Properties 8 to 11 in `src/engine/brief.test.ts`, over `tests/brief-arb.ts`, which builds a small pack and Brief_Facts drawn from its Rooms. Room names come from a fixed list with no `score`, `ready` or `percent` in them, so Property 10 checks the Brief_Builder's own words.
- Property 12 in `src/player/session.test.ts`.
- Property 13 in `src/player/pack.test.ts`.
- Property 14 and Property 15 in `tests/brief-file.test.ts`, over `tests/brief-arb.ts`.

### Unit, example and edge tests

- `src/engine/expose.test.ts`: the five cases of Requirement 19.1 with their exact words; `if (a > b) {` to `if (a >= b) {` gives `> became >=`; `total =  price;` to `total = - price;` gives the widened span; `changeParts(99, ...)` reads `The hidden change is on line 99: > became >=.` (Requirements 10.3, 19.3).
- `src/engine/brief.test.ts`: the four lines of Requirement 13.15; `1 of 1 prediction right.`; `0 planted bugs found.`; the plural filed line with two entries and one without `, test added`; no filed line and no review line when absent; a review with 4 weak functions names 3 in order (Requirement 19.4); `joinNames` for 1, 2 and 3 names; the lines hold no `%` and none of `Ready`, `score` and `percent` (Requirement 19.6).
- `tests/defense.test.ts`: Compare_Flip turns `>`, `>=`, `<` and `<=` at the first comparison into `>=`, `>`, `<=` and `<` (Requirement 19.9); a function with only `>>` or `=>` gets no Compare_Flip; a planted Room is never tried.
- `tests/pack-1978.test.ts`: `public/examples/buggy-1978.json` and `public/examples/smart.json` hold no DefenseBug (Requirements 4.1, 4.2, 19.8).
- `src/player/exposeFlow.test.ts` with a stub runner: `argsLiteral("")` is `[]` and `argsLiteral("143, 28")` is `[143, 28\n]`; an unreadable text runs nothing; a timeout on the Copy or the code grades nothing; two answers grade nothing; a Copy throw with the code returning exposes.
- `src/player/PlantedBug.test.tsx` with `renderToStaticMarkup`: the heading and the ask line with real names, no `Planted for the demo`, the call row `name(` and `)`, Check reading `Starting the sandbox…` before ready, no band before exposure, the `Functions` button.
- `src/player/Brief.test.tsx`: whole line links and name links, `No predictions yet.` with no link, the `Brief` heading, the `Functions` button.
- `src/player/FunctionList.test.tsx`: `Expose the planted bug` shows only with a Usable_Defense_Bug, `Brief` shows once a pack loads, neither shows inside the `FunctionList` the Function_Screen opens (Requirement 5.6).
- `src/player/FunctionScreen.test.tsx`: `startAt` opens on that input; the markup with no `startAt` is unchanged.
- `src/player/local.test.ts`: `postDefense` posts only to `/api/defense` with the two headers, sends facts with no line text and never retries (Requirements 17.1, 17.3, 17.4).

### Integration tests

- `tests/defense-analyze.test.ts` (Requirement 19.7). `tests/fixture-copy.ts` gains `copyDefenseFixture()`, which copies `tests/fixtures/defense-fixture/` to a temp folder. The fixture has `src/limits.ts` with `isFull(seats: number): boolean { return seats >= 10; }` (the candidate 10 makes the flip differ), a second run function with three comparisons and a planted function with a comparison. The test runs `analyze` and checks that the pack holds exactly 1 DefenseBug, that it does not name the planted function and that its Copy differs from the original on at least one stored input when both run through `runBundle`. It deletes the temp folders when done.
- `tests/local-defense.test.ts` (Requirement 20) starts the Local_Server with `startServer` on port 0, never on 4317, against an Analyzed_Repo in a temp folder from `fs.mkdtemp` under `os.tmpdir()`, with a pack built by hand that holds one DefenseBug. It deletes the folder when done. It checks:
  - a `POST /api/defense` whose `Host` is not an Own_Host gets 403 and writes nothing;
  - one without `X-Ghost-Run: 1` gets 403 and writes nothing;
  - one whose `Content-Type` is not `application/json` gets 403 and writes nothing;
  - a valid one writes `.ghost-run/brief.json` with the Brief_Builder's lines and writes no other file (it lists the repo tree before and after);
  - one whose facts name a room not in the pack gets 400 and writes nothing;
  - one where `.ghost-run/brief.json` is a symbolic link gets 400 and writes nothing.

### Part B tests

- `tests/colors.test.ts` in the tokens task (Requirements 21.7 to 21.9, 29.5).
- `src/player/GhostMark.test.tsx` with `renderToStaticMarkup` and no jsdom (Requirement 29.1): the trail shows with `trail` true and not with `trail` false (Requirement 29.2); the `svg` carries `aria-hidden="true"` and `focusable="false"` (Requirement 29.3); `size` sets width and height; the paths match Requirement 22.11.
- `src/player/glyph.test.tsx` replaces its stroke, favicon and label tests (Requirement 22.10): a labeled Glyph puts the words in `span.visually-hidden` (Requirement 29.4); the outer element keeps `class="glyph"`; no trail unless `trail` is set.
- `tests/brand.test.ts`: `public/favicon.svg` equals the text in Requirement 23.1; `index.html` holds `<title>Ghost Run</title>` and `<meta name="theme-color" content="#000000">`.
- `src/player/TopBar.test.tsx`: the mark at 22 px with no trail, `Ghost Run` from `APP_NAME` and the repo label only when given.
- `src/player/swap.test.ts` with stub environments: reduced motion calls `update` at once and never calls `startViewTransition`; a document without the method calls `update` at once; with the method it calls it once and attaches handlers to `ready` and `finished`, so a rejected promise raises no unhandled rejection.
- Every earlier test keeps passing with no change except the replaced tests in `glyph.test.tsx` (Requirements 30.3, 30.4).

### Manual acceptance checks (Requirement 33)

1. `npm run local -- ../crosscheck-demo`: `Expose the planted bug` shows. One input exposes the bug and lights its line (Requirement 33.1).
2. The Brief_Card shows whole with no scrolling at 1920 by 1080, 1440 by 800 and 1152 by 720 (Requirement 33.2).
3. Every screen shows the black page, panels in the panel color, Pills and the Ghost_Mark, with the frosted Top_Bar on every screen but the function list (Requirement 33.3).
4. The browser tab shows the ghost favicon and `Ghost Run` (Requirement 33.4).
5. At 1152 by 720 the Function_Screen shows the Mirror and the buttons with no page scrolling for `topScores` and for the 1978 room (Requirement 33.5).
6. With reduced motion on in the operating system, nothing moves or slides (Requirement 33.6).
7. The browser console shows no errors on any screen (Requirement 33.7).
8. `npm test`, `npx --no-install tsc -b` and `npm run lint` pass and the shipped code holds no `TODO` (Requirements 33.8, 33.9).
