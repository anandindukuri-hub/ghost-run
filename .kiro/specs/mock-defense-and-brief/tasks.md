# Implementation Plan: Mock Defense and Brief

## Overview

This slice runs after the local-mode-and-flip slice's tasks (requirements.md Assumption 1). The run-and-grade, ghosts-and-mirror and local-mode-and-flip tasks must all be complete before these tasks start. This plan uses the files, types and function names those slices create, unchanged: `src/engine/types.ts` with `RoomPack`, `Room`, `Ghost`, `DefenseBug` and `RuleId`, `src/engine/encode.ts`, `src/engine/grade.ts`, `src/engine/answer.ts`, `src/engine/invisible.ts`, `tools/analyze.ts`, `tools/ghosts.ts` with `RULES` and `applySplice`, `tools/bundle.ts` with `bundleFunction`, `tools/node-sandbox.ts` with `runBundle`, `tools/inputs.ts` with `GENERATED_BUDGET_MS`, `tools/pack.ts` with `assertNoPrivatePaths`, `tools/local.ts` with `startServer`, `tools/local-checks.ts`, `tools/safe-write.ts` with `planWrites` and `writePlanned`, `tools/flip-request.ts` with `Handled`, `src/player/pack.ts`, `src/player/runner.ts`, `src/player/local.ts`, `src/player/FunctionList.tsx`, `src/player/FunctionScreen.tsx`, `src/player/GhostAnswer.tsx`, `src/player/ResultLine.tsx`, `src/player/glyph.tsx`, `src/player/copy.ts` and `tests/value-arb.ts`. The room pack contract in structure.md does not change.

The tasks follow the build order the user set in requirements.md:

1. The tokens task (Requirement 21) with the Color_Test comes first.
2. Part A (Requirements 1 to 20) comes next, in requirement order: the Defense_Planter and the Analyzer wiring, the Expose_Check, the Planted_Bug_Screen with its `Expose the planted bug` button, the Session_Record, the Brief_Builder, the Brief_Screen with its `Brief` button and `POST /api/defense`. Until the Part B tasks run, the new screens keep the old glyph and show no Top_Bar. Each new screen has its own `Functions` button back to the list.
3. The other Part B items (Requirements 22 to 30) are the last tasks, in this order: the Ghost_Mark, the favicon and the title, the frame, the screens, motion and focus and the Ghost_Mark tests. Every Part B task and its tests are required. They run one at a time, each in its own wave, in task order. Requirement 30 binds each of them.

Rules for every task:

- Create and edit files only with the file tools (fs_write and str_replace), as tech.md says. Never change files with shell commands. Hooks see only file tool edits.
- Erasable TypeScript only: no enums, no namespaces and no parameter properties. Relative imports spell out `.ts` or `.tsx`. Type only imports use `import type`.
- `src/engine/expose.ts` and `src/engine/brief.ts` use no DOM, no Node APIs and no network and import only relative paths. Neither file holds `http://`, `https://` or `fetch(`, so `tests/engine-guard.test.ts` passes. fast-check goes only in test files and in `tests/brief-arb.ts`.
- Repo code runs only inside QuickJS, in the Worker or through `tools/node-sandbox.ts`. Never run a bundle, a fixture file or a Copy in plain Node.
- This slice adds no package. Ask the user before any install. Name the package, why it is needed and its size. If the user declines or gives no answer, build the task with the listed packages only and skip the part that needs the new one (Requirements 31.3 to 31.5).
- The Local_Server writes in the Analyzed_Repo only the State_File, the Test_File, the Handoff_File and now `.ghost-run/brief.json`.
- Tests make temp folders with `fs.mkdtemp` under `os.tmpdir()` and delete them when done. Every sample absolute path in a test starts with `/tmp/`. Server tests start the Local_Server on port 0 and never on port 4317.
- Words on screen follow quality.md: plain words and short sentences. Use no em dashes and no en dashes. Put no comma directly before "and" or "or". Say "function" on screen, never "room". Use only the on screen words the requirements give.
- Part B tasks change looks only: no file under `src/engine` or `tools/`, no server behavior, no pack format, no words on screen except the page title and the Top_Bar's `APP_NAME`, no class name removed, no change to the markup of the Mirror's rows, the result line and the buttons and no package (Requirement 30).
- Leave no TODO in shipped code. Never commit, push or deploy.
- The agent never starts `npm run dev`, `npm run local` or `npm run preview`. The user runs them in their own terminal for the hand checks.
- A test that fails only with listen EPERM counts as passing. Never change code, skip a test or stop the run for it. Name those tests in the task report.

## Tasks

- [x] 1. Build the Token_Block and the Color_Test
  - [x] 1.1 Write the Token_Block in `src/index.css` and use it in every CSS file under `src/`
    - Before any change, check that the local-mode-and-flip tasks are complete: `tools/local.ts`, `tools/local-checks.ts`, `tools/safe-write.ts`, `tools/flip-request.ts`, `src/player/local.ts`, `src/player/CopyBox.tsx` and `src/player/GhostAnswer.tsx` exist. Run `npm test`, `npx --no-install tsc -b` and `npm run lint`. If any fails for a reason other than listen EPERM, stop and tell the user.
    - Replace the page base `:root` in `src/index.css` with the one Token_Block from the design's Data Models: the colors, the alpha steps (white at 2, 8, 10, 12, 20, 28, 32, 35, 55 and 70 percent, black at 72 percent and text at 55 percent), the 1978 green tokens with their alpha steps, the shadows and glows, the radii, the two fonts and the two easings. Keep `color-scheme: dark`, the page background, color, font, 16 px size and 1.5 line height in that block.
    - Swap every raw color, shadow, radius and font in `src/index.css` and `src/App.css` for the custom property in the design's mapping table: `#0e1014` to `--color-bg` (and `--color-ink` for dark words on the filled Check), `#171a21` to `--color-panel`, `#1f2430` to `--color-raised`, `#e8e6e3` to `--color-text`, `#9aa0a6` to `--color-muted` on line numbers, headings, labels and `function-list-file`, to `--color-soft` on second lines and to `--color-line-strong` on borders, `#8ab4f8` to `--color-glow`, the band to `--white-12`, the ghost text to `--text-55` and the fonts and the 8 px radius to their tokens.
    - Inside `.skin-1978`, point the usual tokens at the green ones with `var()` as design Decision 20 and the Data Models say: `--color-bg`, `--color-panel` and `--color-raised` to `var(--green-1978-bg)`, `--color-text`, `--color-glow`, `--color-line` and `--color-line-strong` to `var(--green-1978)`, `--text-55` to `var(--green-60)` and `--white-12` to `var(--green-12)`. Keep `--color-right` and `--color-wrong`. The skin still covers the whole Function_Screen of the 1978 room in this task.
    - Change no behavior, no class name, no markup and no words on screen.
    - _Requirements: 21.1, 21.2, 21.3, 21.4, 21.5, 21.6, 21.10_

  - [x] 1.2 Write the Color_Test in `tests/colors.test.ts`
    - Find every `.css` file under `src/` with `fs.readdirSync(..., { recursive: true })` and read each with `fs.readFileSync`. Use no `?raw` import.
    - In `src/index.css` find `:root {`. Fail when there is none or more than one. Cut the Token_Block from that brace to its matching `}` out of the text.
    - In what is left of every file, fail on any match of `/#[0-9a-fA-F]{3,8}\b/` or `/\b(?:rgba?|hsla?)\(/i`. Report the file and the line.
    - Required, because Requirement 29.5 keeps it in the tokens task.
    - _Requirements: 21.7, 21.8, 21.9, 29.5_

- [x] 2. Checkpoint: the tokens change looks only
  - Run `npm test`, `npx --no-install tsc -b` and `npm run lint`. Fix what fails. Every earlier test passes with no change.
  - Ensure all tests pass, ask the user if questions arise.
  - _Requirements: 21.10_

- [x] 3. Guard the splice in `tools/ghosts.ts`
  - [x] 3.1 Export `firstSplice` and `Edit` and add the line break guard to `applySplice`
    - Export the private helper `firstSplice` and its `Edit` type. Change none of their code.
    - In `applySplice`, before it changes anything, throw `Line <N> of the change holds a line break.` when `splice.after` holds `\n`, `\r`, U+2028 or U+2029. Keep every other check.
    - _Requirements: 3.6_

  - [x] 3.2 Write the property test for the splice
    - **Property 1: A splice keeps the line count and every other line**
    - In `tests/ghosts.test.ts`. Generate multi line code, a room line and a splice whose `line` lies inside, outside or on the first line and whose `after` sometimes holds `\n`, `\r`, U+2028 or U+2029.
    - Assert `applySplice` either throws or returns text whose `split("\n")` has the same length as the code's, whose line at `splice.line - roomLine` holds the change and whose every other line is unchanged.
    - At least 100 iterations, with the tag comment `Feature: mock-defense-and-brief, Property 1: A splice keeps the line count and every other line`.
    - **Validates: Requirements 3.6, 3.7**

- [x] 4. Build the Defense_Planter in `tools/defense.ts`
  - [x] 4.1 Create `tools/defense.ts` with `COMPARE_FLIP`, `flipOperator` and `compareFlip`
    - `COMPARE_FLIP` is the RuleId `"compare-flip"`, which `src/engine/types.ts` already lists. Change no type.
    - `flipOperator(kind)` gives `>=` for `GreaterThanToken`, `>` for `GreaterThanEqualsToken`, `<=` for `LessThanToken`, `<` for `LessThanEqualsToken` and `null` for any other token, as the design's Compare_Flip table says.
    - `compareFlip` is a `Rule` built on `firstSplice`. Its match takes only a `BinaryExpression` whose `operatorToken.kind` is one of the four, with `at` and `start` as `operatorToken.getStart(source)`, `end` as `operatorToken.end` and `text` as `flipOperator(kind)`. It reads the syntax tree only with no type checking. It is not added to `RULES`.
    - _Requirements: 2.1, 2.2, 2.3, 2.4_

  - [x] 4.2 Write the property test for Compare_Flip
    - **Property 2: Compare_Flip flips exactly the first comparison**
    - In `tests/defense.test.ts`. Build `function f(a: number, b: number) { return [<e1>, <e2>, ...]; }` over generated lists of binary expressions with operators from `>`, `>=`, `<`, `<=`, `>>`, `>>>`, `===`, `+` and arrows. Parse with `ts.createSourceFile`.
    - Assert `compareFlip` returns `null` when the list holds no comparison and otherwise a splice whose `after` equals `before` with only the first comparison operator in source order flipped. Assert `flipOperator` applied twice gives back the original operator.
    - At least 100 iterations, with the tag comment `Feature: mock-defense-and-brief, Property 2: Compare_Flip flips exactly the first comparison`.
    - **Validates: Requirements 2.1, 2.2, 2.3**

  - [x] 4.3 Add `plantOrder`, `changeOrder` and `copyDiffers` to `tools/defense.ts`
    - Export the `Change` type as design.md types it.
    - `plantOrder(rooms)` keeps the Rooms with tier `"run"` and no `planted: true` and sorts them by `usedBy` from most to least, keeping pack order on ties.
    - `changeOrder(room)` is `[COMPARE_FLIP, ...RULES.map((r) => r.id)]` with every rule id in `room.ghosts` removed.
    - `copyDiffers(original, copy)` is true when some position has an original that returned and a Copy that returned a result `grade(decode(a), decode(b))` reports different or failed with kind `"error"` or `"memory"`. A `"timeout"` on either side and a `null` on either side never count (design Decisions 4 and the copyDiffers worked check).
    - _Requirements: 1.4, 1.5, 1.6, 1.8, 1.12_

  - [x] 4.4 Write the property test for the try order
    - **Property 3: The planter tries changes in the right order**
    - In `tests/defense.test.ts`. Generate Rooms with random tiers, `usedBy` counts, `planted` flags and ghost rule ids.
    - Assert `plantOrder` returns exactly the Rooms with tier `"run"` and no `planted: true`, sorted by `usedBy` from most to least with pack order kept on ties. Assert `changeOrder(room)` is `compare-flip` followed by the `RULES` ids in order with every ghost rule id of the Room removed.
    - At least 100 iterations, with the tag comment `Feature: mock-defense-and-brief, Property 3: The planter tries changes in the right order`.
    - **Validates: Requirements 1.4, 1.5, 1.6, 1.12**

  - [x] 4.5 Write the property test for a Copy that differs
    - **Property 5: A Copy differs exactly where the rule says**
    - In `tests/defense.test.ts`. Generate two equal length lists of run results, each a returned value from `tests/value-arb.ts` encoded with `encode`, a failure of kind `"error"`, `"memory"` or `"timeout"` or `null`.
    - Assert `copyDiffers` is true exactly when some position has an original that returned and a Copy that returned a value the Grader reports different or failed with kind `"error"` or `"memory"`.
    - At least 100 iterations, with the tag comment `Feature: mock-defense-and-brief, Property 5: A Copy differs exactly where the rule says`.
    - **Validates: Requirements 1.8**

  - [x] 4.6 Add `plantDefense` with swappable steps to `tools/defense.ts`
    - Export `Built`, `PlantSteps` and `plantDefense(rooms, steps)` as design.md types them (design Decision 2).
    - Walk `plantOrder(rooms)`. For each Room walk `steps.changes(room)`. Skip a change whose `build` gives `null`.
    - The first time a Copy of a Room builds, run the original on every `Room.inputs` entry with `steps.run` and reuse those results for the Room's other changes. Run nothing for a Room until a Copy builds (design Decision 3).
    - Run the Copy on every entry and call `copyDiffers`. The first change that differs returns `[{ roomId: room.id, rule: change.rule, line: change.splice.line, code: built.code, bundle: built.bundle }]` and tries no other change. When none differs, return `[]`.
    - _Requirements: 1.2, 1.7, 1.9, 1.11, 3.1_

  - [x] 4.7 Write the property test for the planter's choice
    - **Property 4: The planter keeps the first Copy that builds and differs**
    - In `tests/defense.test.ts`. Use fake `PlantSteps` whose `changes`, `build` and `run` return generated results and record each call. Compare `plantDefense` with a plain loop model over `plantOrder` and each Room's changes.
    - Assert `plantDefense` returns at most one DefenseBug, that it is the first candidate in try order that builds and for which `copyDiffers` is true, with `roomId`, `rule`, `line`, `code` and `bundle` from that Room, change and build, and that it returns `[]` when no candidate qualifies.
    - At least 100 iterations, with the tag comment `Feature: mock-defense-and-brief, Property 4: The planter keeps the first Copy that builds and differs`.
    - **Validates: Requirements 1.2, 1.7, 1.9, 1.11, 3.1**

  - [x] 4.8 Add the real steps `planterSteps(ctx, files)` to `tools/defense.ts`
    - `changes(room)` finds the parsed function with `file === room.file` and `name === room.name`. It runs `compareFlip` and then each rule in `changeOrder(room)` on `fn.node` and `f.sourceFile` and keeps each splice that is not `null`, in that order. A Room it cannot find gives no changes.
    - `build(room, change)` calls `applySplice(fn.code, fn.line, change.splice)`, then `bundleFunction(ctx, f.file, fn.name, fn.exportName, { line: fn.line, code: fn.code, changed })`, the same call `buildGhosts` makes for a Ghost. A throw from `applySplice` or a bundle result with `ok: false` gives `null`.
    - `run(bundle, args)` calls `runBundle({ bundle, args, timeoutMs: GENERATED_BUDGET_MS })` and gives `null` when it throws.
    - Use only Node built in modules and `typescript`, `esbuild` and the QuickJS packages already listed.
    - _Requirements: 1.3, 1.10, 1.11, 2.4, 3.2, 3.3, 3.7, 31.2_

  - [x] 4.9 Write the Compare_Flip and planter example tests in `tests/defense.test.ts`
    - Compare_Flip turns `>`, `>=`, `<` and `<=` at the first comparison in source order into `>=`, `>`, `<=` and `<`.
    - A function with only `>>` or `=>` gets no Compare_Flip.
    - A Room with `planted: true` is never tried, checked with fake steps that record calls.
    - Required, because Requirement 19.9 names these tests.
    - _Requirements: 1.12, 2.1, 2.2, 2.3, 19.9_

- [x] 5. Wire the planter into the Analyzer
  - [x] 5.1 Call the planter from `analyze` in `tools/analyze.ts`
    - `Draft` gains `files: ParsedFile[]` and `ctx: BundleContext`. `draftPack` returns the values it already builds.
    - `analyze` runs `draftPack`, then `proveRooms`, then `plantDefense(rooms, planterSteps(draft.ctx, draft.files))`, then builds `pack = { ...draft.pack, rooms, defenseBugs }` and calls `writePack`, which runs `assertNoPrivatePaths` on the whole pack text as before. `defenseBugs` is always written, as `[]` when no change differs.
    - `Counts`, `summaryLine` and `main` do not change (design Decision 5). No field is added to or removed from any pack type.
    - _Requirements: 1.1, 1.9, 3.4, 3.5_

  - [x] 5.2 Create the defense fixture and `copyDefenseFixture()`
    - Create `tests/fixtures/defense-fixture/` with `src/limits.ts` holding `export function isFull(seats: number): boolean { return seats >= 10; }`, a second run function with three comparisons and a function marked `// ghost-run: planted` with a comparison.
    - Add `copyDefenseFixture()` to `tests/fixture-copy.ts`. It copies the fixture into a temp folder made with `fs.mkdtemp` under `os.tmpdir()`, the same way the existing copy helpers do.
    - _Requirements: 19.7_

  - [x] 5.3 Write the Analyzer integration test in `tests/defense-analyze.test.ts`
    - Copy the fixture with `copyDefenseFixture()`, run `analyze` into a temp output path and read the pack.
    - Assert the pack holds exactly 1 DefenseBug, that it does not name the planted function, that its `code` has the same line count as its Room's `code` and that its Copy differs from the original on at least one stored input when both run through `runBundle`.
    - Delete the temp folders when done.
    - Required, because Requirement 19.7 names this test.
    - _Requirements: 1.1, 1.2, 1.7, 1.12, 3.7, 19.7_

  - [x] 5.4 Check the hand written packs in `tests/pack-1978.test.ts`
    - Assert `public/examples/buggy-1978.json` and `public/examples/smart.json` hold no DefenseBug: `defenseBugs` is missing or an empty list.
    - Required, because Requirement 19.8 names this test.
    - _Requirements: 4.1, 4.2, 19.8_

- [x] 6. Checkpoint: every built pack carries one planted bug
  - Run `npm test`, `npx --no-install tsc -b` and `npm run lint`. Fix what fails. The Analyzer tests that match the summary line pass unchanged.
  - Ensure all tests pass, ask the user if questions arise.
  - _Requirements: 1.1, 3.5_

- [x] 7. Build the Expose_Check in `src/engine/expose.ts`
  - [x] 7.1 Create `src/engine/expose.ts` with `exposeCheck` and `exposeParts`
    - Import only `grade.ts`. Export `Side`, `ExposeKind`, `ExposeResult`, `Part`, `exposeCheck` and `exposeParts` as design.md types them.
    - `exposeCheck(copy, code)`: both returned and `grade` reports them different gives `differ`, exposed. Both returned and equal gives `same`, not exposed. Only the Copy threw gives `copyThrew` and only the code threw gives `codeThrew`, both exposed. Both threw gives `bothThrew`, not exposed.
    - `exposeParts(result)` gives the exact words in the design's table for each kind as text parts and value parts.
    - _Requirements: 8.2, 8.3, 8.4, 8.5, 8.6, 8.9, 9.3, 9.4, 9.5, 9.6, 9.7, 31.1_

  - [x] 7.2 Write the property test for the Expose_Check
    - **Property 6: The Expose_Check and its words follow the two sides**
    - In `src/engine/expose.test.ts`, with values from `tests/value-arb.ts`. Generate pairs of sides, each a decoded value or a throw.
    - Assert `exposeCheck` reports exposed exactly when both returned and the Grader reports them different or exactly one side threw. Assert `exposeParts` gives the words of the matching case with the values of the sides that returned.
    - At least 100 iterations, with the tag comment `Feature: mock-defense-and-brief, Property 6: The Expose_Check and its words follow the two sides`.
    - **Validates: Requirements 8.2, 8.3, 8.4, 8.5, 8.6, 8.9, 9.3, 9.4, 9.5, 9.6, 9.7, 19.2**

  - [x] 7.3 Add the Changed_Span to `src/engine/expose.ts`
    - Export `Span`, `spanBounds`, `changedSpan`, `changedLines` and `changeParts` as design.md types them.
    - `spanBounds` takes the longest common start and the longest common end of the two lines, with the end at most the shorter length minus the start. It widens the start left to just after the nearest space or the line start and each end right to the nearest space or the line end. A cut that would land inside a surrogate pair steps back one code unit.
    - `changedSpan` trims both spans. While either is empty and the span can still grow, it widens both by one more space separated word on each side (design Decision 11).
    - `changedLines(roomCode, copyCode, roomLine, fileLine)` takes the line at `fileLine` from each text, both numbered from `roomLine`, and calls `changedSpan`.
    - `changeParts(N, span)` gives `The hidden change is on line ` N `: ` then a code part for `before`, ` became `, a code part for `after` and `.`.
    - _Requirements: 10.2, 10.3, 10.4_

  - [x] 7.4 Write the property test for the Changed_Span
    - **Property 7: The Changed_Span is a word aligned cut of both lines**
    - In `src/engine/expose.test.ts`. Generate a line `a` with spaces, emoji and lone surrogates and a line `b` made from `a` by replacing, inserting or deleting a random run of characters, where `a` differs from `b` and neither is only whitespace.
    - Assert `a.slice(0, start) === b.slice(0, start)` and `a.slice(endA) === b.slice(endB)`, that `start` is 0 or follows a space, that `endA` and `endB` are each the line end or a space, that no cut splits a surrogate pair and that both spans of `changedSpan(a, b)` are non empty.
    - At least 100 iterations, with the tag comment `Feature: mock-defense-and-brief, Property 7: The Changed_Span is a word aligned cut of both lines`.
    - **Validates: Requirements 10.2, 10.4**

  - [x] 7.5 Write the Expose_Check example tests in `src/engine/expose.test.ts`
    - The five cases with their exact words: a Copy that throws while the code returns, a code that throws while the Copy returns, two different results, two equal results and two throws.
    - `if (a > b) {` and `if (a >= b) {` give `>` and `>=`. `total =  price;` and `total = - price;` give `=  price;` and `= - price;`. `return x;` and `return x + 1;` give `x;` and `x + 1;`.
    - `changeParts(99, { before: ">", after: ">=" })` reads `The hidden change is on line 99: > became >=.` when its parts are joined.
    - Required, because Requirements 19.1 and 19.3 name these tests.
    - _Requirements: 9.3, 9.4, 9.5, 9.6, 9.7, 10.3, 10.4, 19.1, 19.3_

- [x] 8. Build the Planted_Bug_Screen
  - [x] 8.1 Add `usableDefenseBug(pack)` to `src/player/pack.ts`
    - Export `UsableBug` and `usableDefenseBug` as design.md types them (design Decision 6).
    - Walk `pack.defenseBugs` when it is an array. Return the first entry that is an object with string `roomId` and `rule`, an integer `line`, a string `code` and a non empty string `bundle`, whose `roomId` names a Room with tier `"run"` and a non empty string `bundle` and whose `line` is at least `Room.line` and below `Room.line` plus the line count of `Room.code` and of `DefenseBug.code`. Return `null` when none does.
    - Keep `loadPack`, `loadLocalPack`, `isRoomPack` and their messages unchanged.
    - _Requirements: 4.3, 5.1, 5.4, 5.5_

  - [x] 8.2 Write the property test for the Usable_Defense_Bug
    - **Property 13: The Usable_Defense_Bug is the first usable entry**
    - In `src/player/pack.test.ts`. Generate packs with Rooms and a `defenseBugs` list that mixes usable entries with entries that break one condition: a missing Room, a read Room, an empty bundle and a line outside the code.
    - Assert `usableDefenseBug` returns the first entry that meets every condition with its Room and `null` when none does.
    - At least 100 iterations, with the tag comment `Feature: mock-defense-and-brief, Property 13: The Usable_Defense_Bug is the first usable entry`.
    - **Validates: Requirements 4.3, 5.1, 5.4**

  - [x] 8.3 Add `runTwice(bundle, args)` to the runner in `src/player/runner.ts`
    - Export the `Twice` type as design.md types it. `runTwice` reuses `runOnce` and `agree` behind the 3 second watchdog, as `check` does.
    - It gives `value` when both runs return the same result, `threw` when both fail with `"error"` or `"memory"` the same way, `timeout` when a run passes its deadline or the watchdog stops it and `twoAnswers` when the two runs disagree.
    - Keep `check`, `read` and the rest unchanged. Change nothing in `src/player/sandbox.worker.ts`.
    - _Requirements: 8.1, 8.7, 8.8_

  - [x] 8.4 Create `src/player/exposeFlow.ts` with `argsLiteral` and `runExpose`
    - Export `ExposeOutcome`, `argsLiteral` and `runExpose` as design.md types them.
    - `argsLiteral(text)` gives `"[]"` for an empty box and `"[" + text + "\n]"` otherwise (design Decision 7).
    - `runExpose` reads the literal with `runner.read`. When it is not one value it gives `unreadable` with the Answer_Reader's message and runs nothing. A read the watchdog stops gives `answerTimeout`.
    - Then `runTwice` on `DefenseBug.bundle`, then `runTwice` on `Room.bundle`, each with the same literal. A `timeout` or `twoAnswers` on either side stops the check and grades nothing (design Decision 8). A `threw` side becomes `{ ok: false }`. Otherwise call `exposeCheck` and give `checked`.
    - _Requirements: 7.2, 7.3, 7.4, 7.5, 8.1, 8.7, 8.8_

  - [x] 8.5 Write tests in `src/player/exposeFlow.test.ts`
    - Use a stub runner. No real Worker.
    - `argsLiteral("")` is `[]` and `argsLiteral("143, 28")` is `[143, 28\n]`.
    - An unreadable text runs nothing. A timeout on the Copy or on the code grades nothing. Two answers grade nothing. A Copy throw with the code returning exposes.
    - _Requirements: 7.2, 7.3, 7.5, 8.3, 8.7, 8.8_

  - [x] 8.6 Move `CodeBox` to `src/player/CodeBox.tsx` and export `ResultWords`
    - Move the first slice's `CodeBox` out of `src/player/FunctionScreen.tsx` with its markup unchanged: `pre.code-box` with `tabIndex={0}`, `role="region"` and `aria-label`, and `span.code-row` holding `span.code-number` and `span.code-text`.
    - Add the optional `band` prop in file numbering. With `band` set, the row at `band - line` adds the class `code-band`.
    - The Function_Screen calls it with no band, so its markup does not change.
    - Export `ResultWords` from `src/player/ResultLine.tsx` with no other change.
    - _Requirements: 6.4, 10.1_

  - [x] 8.7 Create `src/player/PlantedBug.tsx` and its styles
    - Export `PlantedBug` with `PlantedBugProps` as design.md types them.
    - `<main className="planted-screen">` holds a header row with `<h1 className="planted-title">This copy of <name> from <file> has one hidden change.</h1>` and the `Functions` button (class `back-button`) that calls `onBack`. Under it `<p className="planted-ask">Find an input where the copy and the code give different results.</p>`. Show `Room.name` and `Room.file` through `showInvisible`. Show no `Planted for the demo` label, no rule id, no changed line and no original code until the bug is exposed.
    - `CodeBox` shows `DefenseBug.code` from `Room.line` in one color with muted line numbers and `band` set only once exposed. When the band lights, scroll the box so the band row is in view.
    - `<form className="question-form">` holds `<code className="question-call">` with `<name>(`, the `answer-box` input labeled by the `planted-ask` line with `initialText` as its first value, `<code className="question-call">)</code>` and `check-button`. Enter submits the form. Check is disabled and reads `Starting the sandbox…` until the runner is ready. After 500 ms it reads `Running…` until the check ends.
    - One `<p className="result ..." role="status" aria-live="polite">` holds the result. An exposing result shows the `Right` mark (`✓`, `result-right`) and any other checked result the `Not quite` mark (`✗`, `result-wrong`), both in the first slice's `strong.result-state` markup. Then the `exposeParts` words with each value through `showValue` in `code.result-value`. When exposed, the `changeParts` words follow with their code parts through `showInvisible` in `code.expose-code`. The timeout, two answers, unreadable and answer timeout outcomes use the first slice's words through `ResultWords`.
    - On an exposing result call `onExposed(text)`, make the box read only and remove Check, so the band and the result stay until the student leaves (design Decision 9). Leaving unmounts the screen and clears both.
    - Styles go in `src/App.css` with only the Token_Block's custom properties. Use the old `Glyph` and no Top_Bar.
    - _Requirements: 6.1, 6.2, 6.3, 6.4, 6.5, 6.6, 6.7, 7.1, 7.2, 7.6, 7.7, 9.1, 9.2, 9.8, 9.9, 10.1, 10.2, 10.5, 10.6, 10.8, 32.1, 32.2_

  - [x] 8.8 Write tests in `src/player/PlantedBug.test.tsx`
    - Render with `renderToStaticMarkup` and a stub runner, as the earlier slices do. No jsdom.
    - The heading and the ask line with real names. No `Planted for the demo`. The call row `name(` and `)`. Check reads `Starting the sandbox…` before ready. No `code-band` before exposure. The `Functions` button. An `initialText` fills the box.
    - _Requirements: 6.1, 6.2, 6.3, 6.5, 6.7, 7.1, 7.6, 15.2_

- [x] 9. Wire the Planted_Bug_Screen and the Session_Record into the page
  - [x] 9.1 Create `src/engine/brief.ts` with its types
    - Import only `types.ts`. Export `Prediction`, `BriefFacts`, `LinkTarget`, `BriefPart` and `BriefLine` as design.md types them. Task 11.1 adds the functions.
    - _Requirements: 11.1, 31.1_

  - [x] 9.2 Create `src/player/session.ts`
    - Export `SessionRecord`, `EMPTY_SESSION`, `addPrediction`, `addFiled`, `setExposed` and `briefFacts` as design.md types them. Each function returns a new record and changes none.
    - `addFiled` keeps one entry per function in first filed order and replaces the `test` note in place on a second filing (design Decision 14).
    - `briefFacts(s, usable)` sets `planted` to `{ roomId: usable.bug.roomId, found: s.exposed !== null }` when `usable` is set and to `null` otherwise.
    - _Requirements: 10.7, 11.1, 11.3, 11.4, 11.5_

  - [x] 9.3 Write the property test for the Session_Record
    - **Property 12: The Session_Record keeps every Prediction and one Filed_Bug per function**
    - In `src/player/session.test.ts`. Generate sequences of `addPrediction` and `addFiled` calls over a few room ids.
    - Assert the Predictions are exactly the added ones in order and the Filed_Bugs hold one entry per function in first filed order, each with the `test` note of that function's latest call.
    - At least 100 iterations, with the tag comment `Feature: mock-defense-and-brief, Property 12: The Session_Record keeps every Prediction and one Filed_Bug per function`.
    - **Validates: Requirements 11.1, 11.4**

  - [x] 9.4 Add the screens and the `Expose the planted bug` button to `src/App.tsx` and `src/player/FunctionList.tsx`
    - In `src/App.tsx`, replace `open: Room | null` with the design's `Screen` union, using only the `list`, `function` and `planted` kinds for now. Keep one `session` in `useState(EMPTY_SESSION)`, so it lasts one page load and starts empty on each load. Compute `usable` with `usableDefenseBug(pack)` once the pack loads.
    - `HomeScreenProps` gains `usable` and `onPlanted`. Once a pack loads, `HomeScreen` shows a `home-actions` row under the title with `Expose the planted bug` (class `planted-button`) only when `usable` is set. This works in Local_Mode for the pack from `GET /api/pack` and in Website_Mode for any pack opened with `?pack=`. `FunctionList` itself gets no new button.
    - Pressing `Expose the planted bug` opens `{ kind: "planted", text: session.exposed ?? "" }`. `PlantedBug` gets `onExposed`, which calls `setExposed`, and `onBack`, which returns to the list.
    - _Requirements: 4.3, 5.1, 5.2, 5.3, 5.4, 5.6, 10.7, 11.5_

  - [x] 9.5 Record Predictions and Filed_Bugs from the Function_Screen
    - `FunctionScreenProps` gains `onPrediction` and `onFiled`. In `check()`, right after a graded result that is not stale, call `onPrediction({ roomId: room.id, index: at, right: result.equal })`, including answers in "Beat your ghost". A stale result, a timeout, two answers and an unreadable answer call nothing.
    - In `src/player/GhostAnswer.tsx`, after a write that worked and whose `written` holds `handoffPath(room.name)`, call `onFiled(room.id, written.includes(testPath(room.name)))`. It never calls it in Website_Mode.
    - In `src/App.tsx`, `onPrediction` calls `addPrediction` and `onFiled` calls `addFiled` in Local_Mode only.
    - _Requirements: 11.1, 11.2, 11.3, 11.4, 11.6_

  - [x] 9.6 Write tests in `src/player/FunctionList.test.tsx` and `src/player/FunctionScreen.test.tsx`
    - Render with `renderToStaticMarkup`.
    - `Expose the planted bug` shows only with a Usable_Defense_Bug. Neither new button shows inside the `FunctionList` the Function_Screen opens.
    - The Function_Screen markup with no new props is unchanged.
    - _Requirements: 4.3, 5.1, 5.6_

- [x] 10. Checkpoint: the planted bug can be exposed
  - Run `npm test`, `npx --no-install tsc -b` and `npm run lint`. Fix what fails. `tests/engine-guard.test.ts` passes with `expose.ts` and `brief.ts` in place.
  - Ensure all tests pass, ask the user if questions arise.
  - _Requirements: 31.1_

- [x] 11. Build the Brief_Builder in `src/engine/brief.ts`
  - [x] 11.1 Add `buildBrief`, `lineText`, `joinNames` and `REVIEW_LIMIT` to `src/engine/brief.ts`
    - `buildBrief(facts, pack)` reads only the facts and the pack. It writes the lines in the order predictions, planted, filed, review as the design's Brief_Builder section says.
    - predictions: `No predictions yet.` with no link when there is no Prediction. Otherwise `<right> of <total> predictions right.` with `prediction` when `<total>` is 1, linked as a whole to the first wrong Prediction's `{ roomId, index }` or to the first Prediction when none is wrong.
    - planted, only when `facts.planted` is not `null`: `1 planted bug found.` or `0 planted bugs found.`, linked as a whole to `{ kind: "planted" }`.
    - filed, only when `facts.filed` is not empty: `1 bug filed from your answer (<entry>).` or `<n> bugs filed from your answers (<entries>).` joined by `; `. Each entry is the linked `Room.name`, then the plain text `, test added` when `test` is true. Each name links to its first wrong Prediction or to index 0.
    - review, only when a function has a wrong Prediction: `Review tonight: <names>.` with at most `REVIEW_LIMIT` (3) names, most wrong first, ties by the place of the first wrong Prediction, joined with `joinNames`. Each name links to its first wrong Prediction or to index 0.
    - `joinNames` gives `a`, `a and b` and `a, b and c`. `lineText` joins the parts' text. A name the pack does not hold is left out of the filed and review lines (design Decision 15). No line holds `%`, `Ready`, `score` or `percent`.
    - _Requirements: 13.1, 13.2, 13.3, 13.4, 13.5, 13.6, 13.7, 13.8, 13.9, 13.10, 13.11, 13.12, 13.13, 13.14, 13.15, 14.3, 14.4, 14.5, 14.6, 14.7, 14.8, 14.11, 31.1_

  - [x] 11.2 Create the brief arbitrary in `tests/brief-arb.ts`
    - Build a small pack with run Rooms whose names come from a fixed list with no `score`, `ready` or `percent` in them, each with a few `inputs`, and zero or one DefenseBug.
    - Build Brief_Facts drawn from that pack: Predictions with real room ids and input positions in answer order, `planted` as `null` or `{ roomId, found }` for the pack's DefenseBug and `filed` with one entry per function.
    - It lives in `tests/` because the engine guard blocks a fast-check import in a non test engine file.
    - _Requirements: 19.5_

  - [x] 11.3 Write the property test for the predictions line
    - **Property 8: The predictions line counts the Predictions**
    - In `src/engine/brief.test.ts`, over `tests/brief-arb.ts`.
    - Assert the first line is `No predictions yet.` when there is no Prediction and otherwise `<right> of <total> predictions right.` (with `prediction` when `<total>` is 1), where `<right>` is the count of right Predictions, `<total>` is the count of Predictions and `<right>` is never above `<total>`.
    - At least 100 iterations, with the tag comment `Feature: mock-defense-and-brief, Property 8: The predictions line counts the Predictions`.
    - **Validates: Requirements 13.2, 13.3, 19.5**

  - [x] 11.4 Write the property test for the review line
    - **Property 9: The review line names the weakest functions in order**
    - In `src/engine/brief.test.ts`, over `tests/brief-arb.ts`.
    - Assert the `Review tonight` line is absent exactly when no Prediction is wrong and otherwise names the first `min(3, k)` of the `k` functions with a wrong Prediction, sorted by wrong count from most to least with ties in the order of each one's first wrong Prediction, joined as `a`, `a and b` or `a, b and c` with no comma directly before `and`.
    - At least 100 iterations, with the tag comment `Feature: mock-defense-and-brief, Property 9: The review line names the weakest functions in order`.
    - **Validates: Requirements 13.10, 13.11, 13.12**

  - [x] 11.5 Write the property test for the lines and their words
    - **Property 10: The brief holds the right lines in the right order with plain words**
    - In `src/engine/brief.test.ts`, over `tests/brief-arb.ts`.
    - Assert the line ids appear in the order predictions, planted, filed, review. The planted line is present exactly when `planted` is not `null` and reads by `found`. The filed line is present exactly when `filed` is not empty, uses the singular form for one entry and the plural form with `; ` joins for more and writes `, test added` exactly when `test` is true. No line holds `%` or the whole words `Ready`, `score` or `percent` in any case.
    - At least 100 iterations, with the tag comment `Feature: mock-defense-and-brief, Property 10: The brief holds the right lines in the right order with plain words`.
    - **Validates: Requirements 13.4, 13.5, 13.6, 13.7, 13.8, 13.9, 13.13, 13.14**

  - [x] 11.6 Write the property test for the links
    - **Property 11: Every link points at the run that proves it**
    - In `src/engine/brief.test.ts`, over `tests/brief-arb.ts`.
    - Assert the predictions line links as a whole to the first wrong Prediction's room and index, or to the first Prediction when none is wrong, and has no link when there is no Prediction. The planted line links as a whole to the Planted_Bug_Screen. Each name in the filed and review lines links to that function's first wrong Prediction or to index 0 when it has none.
    - At least 100 iterations, with the tag comment `Feature: mock-defense-and-brief, Property 11: Every link points at the run that proves it`.
    - **Validates: Requirements 14.3, 14.4, 14.5, 14.6, 14.7, 14.8, 14.11**

  - [x] 11.7 Write the Brief_Builder example tests in `src/engine/brief.test.ts`
    - The four lines of Requirement 13.15 from the design's worked check: `6 of 8 predictions right.`, `1 planted bug found.`, `1 bug filed from your answer (topScores, test added).` and `Review tonight: smart and topScores.`
    - `1 of 1 prediction right.`, `0 planted bugs found.`, the plural filed line with two entries and one without `, test added`, no planted line when `planted` is `null` and no filed line and no review line when absent.
    - A review with 4 weak functions names 3 in order. `joinNames` for 1, 2 and 3 names.
    - The lines hold no `%` and none of the words `Ready`, `score` and `percent`.
    - Required, because Requirements 19.4 and 19.6 name these tests.
    - _Requirements: 13.2, 13.4, 13.5, 13.7, 13.8, 13.9, 13.10, 13.11, 13.12, 13.14, 13.15, 19.4, 19.6_

- [x] 12. Build the Brief_Screen and its links
  - [x] 12.1 Create `src/player/Brief.tsx` and the brief card styles
    - Export `BriefScreen` with `BriefScreenProps` as design.md types them.
    - `<main className="brief-screen">` holds the `Functions` button (class `back-button`) that calls `onBack` and `<section className="brief-card" aria-labelledby>` with `<h1 className="brief-title">Brief</h1>` at the top. Each line is `<li className="brief-line">` in `<ul className="brief-lines">`.
    - A line with `link` draws all its text as one `<a className="brief-link" href="#">`. A line without one draws each linked part as its own `a.brief-link` and the rest as text. `No predictions yet.` has no link. Each link calls `preventDefault` and `onLink(target)` (design Decision 12). Names go through `showInvisible`. No path, user name or email shows.
    - Links are underlined and take the shared focus ring. Each link reaches a 44 px hit area with vertical padding that does not move the lines.
    - `.brief-card` is the container with `container-type: inline-size`, `aspect-ratio: 16 / 9` and `width: min(100%, calc((100dvh - 156px) * 16 / 9))`. Lines use `font-size: max(16px, 3.2cqi)` and the heading `max(16px, 4.5cqi)`. One idea per line. The card never hides overflow (design Decision 17).
    - Styles go in `src/App.css` with only the Token_Block's custom properties. Use the old `Glyph` and no Top_Bar.
    - _Requirements: 12.2, 12.3, 12.4, 14.1, 14.2, 14.8, 14.9, 14.10, 16.1, 16.2, 16.3, 16.4, 16.5, 16.6, 16.7, 32.1_

  - [x] 12.2 Wire the `Brief` button and the brief links into the page
    - In `src/player/FunctionList.tsx`, `HomeScreenProps` gains `onBrief`. Once a pack loads, the `home-actions` row shows `Brief` (class `brief-button`) always, after `Expose the planted bug` when that shows.
    - In `src/App.tsx`, add the `brief` kind to `Screen`. `openBrief()` builds the facts with `briefFacts(session, usable)` and the lines with `buildBrief`, then opens the Brief_Screen.
    - `followLink(target)` opens `{ kind: "function", room, startAt: index }` for a function target and `{ kind: "planted", text: session.exposed ?? "" }` for the planted target.
    - In `src/player/FunctionScreen.tsx`, `FunctionScreenProps` gains `startAt?: number`. `Question` starts at `startAt ?? 0` and its key becomes `room.id + ":" + (startAt ?? 0)`. Every later input still comes from `pickNext`, which calls `nextInput`.
    - _Requirements: 12.1, 12.2, 15.1, 15.2, 15.3, 15.4_

  - [x] 12.3 Write tests in `src/player/Brief.test.tsx`, `src/player/FunctionList.test.tsx` and `src/player/FunctionScreen.test.tsx`
    - Render with `renderToStaticMarkup`.
    - Whole line links and name links, `No predictions yet.` with no link, the `Brief` heading and the `Functions` button.
    - `Brief` shows once a pack loads and not inside the Function_Screen's `FunctionList`.
    - `startAt` opens the Function_Screen on that input. With no `startAt` the markup is unchanged.
    - _Requirements: 12.1, 12.3, 12.4, 14.1, 14.2, 14.8, 15.1, 15.4_

- [x] 13. Save the brief with `POST /api/defense`
  - [x] 13.1 Create `tools/brief-file.ts` with `BRIEF_FILE`, `validFacts` and `briefFileText`
    - Export `BRIEF_FILE` (`.ghost-run/brief.json`), `BriefContext`, `validFacts` and `briefFileText` as design.md types them.
    - `validFacts(pack, body)` needs a plain object with `predictions` an array, `planted` `null` or a plain object and `filed` an array. Each Prediction needs `roomId` naming a Room with tier `"run"`, `index` an integer position in that Room's `inputs` and `right` a boolean. `planted` needs `roomId` equal to the `roomId` of a DefenseBug in `pack.defenseBugs` and `found` a boolean. Each Filed_Bug needs `roomId` naming a Room in the pack and `test` a boolean. Any failure gives `null`. Rebuild each entry from these fields only. Two Filed_Bugs for one function keep the last note in the first place (design Decision 16).
    - `briefFileText(repoName, facts, pack)` is `JSON.stringify({ repo: repoName, facts, lines: buildBrief(facts, pack).map(lineText) }, null, 2) + "\n"`.
    - _Requirements: 18.3, 18.5, 18.8_

  - [x] 13.2 Write the property test for the fact check
    - **Property 14: The server accepts exactly the valid facts**
    - In `tests/brief-file.test.ts`, over `tests/brief-arb.ts`.
    - Assert `validFacts` returns facts equal to a body built from the pack's own Rooms, inputs and DefenseBugs. For such a body with one mutation from Requirement 18.5 (an unknown or read room in a Prediction, an index out of range, a field that is not a boolean, a `planted` room that names no DefenseBug, a Filed_Bug room that names no Room), assert it returns `null`.
    - At least 100 iterations, with the tag comment `Feature: mock-defense-and-brief, Property 14: The server accepts exactly the valid facts`.
    - **Validates: Requirements 18.5**

  - [x] 13.3 Write the property test for the Brief_File text
    - **Property 15: The Brief_File round trips its facts and lines**
    - In `tests/brief-file.test.ts`, over `tests/brief-arb.ts`.
    - Assert `JSON.parse(briefFileText(repo, facts, pack))` equals `{ repo, facts, lines: buildBrief(facts, pack).map(lineText) }` and the text holds no carriage return and ends with exactly one line feed.
    - At least 100 iterations, with the tag comment `Feature: mock-defense-and-brief, Property 15: The Brief_File round trips its facts and lines`.
    - **Validates: Requirements 18.3, 18.8**

  - [x] 13.4 Add `handleDefense(ctx, body)` to `tools/brief-file.ts`
    - Return the third slice's `Handled` from `tools/flip-request.ts`. Run the steps in order. The first one that fails decides the response.
      1. `validFacts`, else 400 `{ "error": "The brief facts are not valid." }` and nothing written.
      2. `planWrites(ctx.root, [BRIEF_FILE])`, else 400 naming no path and nothing written. That refuses a symbolic link on the path and any Real path outside `<repo>/.ghost-run`.
      3. `briefFileText`, then `assertNoPrivatePaths(text, ctx.root)`, else 400.
      4. `writePlanned(plan.files, [text])`, which replaces a Brief_File already there. Success is 200 `{ "ok": true }`. A failed write is 500 `{ "error": "Could not write the brief." }`.
    - Write only the Brief_File. Send no absolute path, user name or email in a response.
    - _Requirements: 18.2, 18.4, 18.5, 18.6, 18.7, 18.9, 32.3_

  - [x] 13.5 Add the `/api/defense` route to `tools/local.ts`
    - The POST path check accepts `/api/state`, `/api/flip` and `/api/defense`. `POST /api/defense` passes the same Host, `Content-Type`, `X-Ghost-Run`, 1 MB and JSON checks as `POST /api/state` before `handleDefense`.
    - Pass `handleDefense` the same `{ root, repoName, pack }` context `handleState` gets. Change no other route.
    - _Requirements: 18.1, 18.10_

  - [x] 13.6 Add `postDefense` to `src/player/local.ts` and send it from `openBrief`
    - `postDefense(facts, fetchFn)` posts to `/api/defense` on the page's own origin with `Content-Type: application/json` and `X-Ghost-Run: 1`. The body is the facts only: room ids, input positions and booleans, with no line text, no file text and no path. It resolves `false` on any failure and never retries.
    - In `src/App.tsx`, `openBrief()` calls `postDefense(facts)` once in Local_Mode only, from the click handler and never from an effect (design Decision 13). A failed post changes nothing on screen. In Website_Mode no request goes to `/api/defense`.
    - The page fetches only `/api/pack`, `/api/state`, `/api/flip` and `/api/defense` in Local_Mode and loads every static asset from its own origin.
    - _Requirements: 17.1, 17.2, 17.3, 17.4, 17.5, 17.6_

  - [x] 13.7 Write `postDefense` tests in `src/player/local.test.ts`
    - `postDefense` posts only to `/api/defense` with the two headers, sends a body with no line text and no path and sends no retry after a failure.
    - _Requirements: 17.1, 17.3, 17.4_

  - [x] 13.8 Write the defense endpoint tests in `tests/local-defense.test.ts`
    - Start the Local_Server with `startServer` on port 0, never on 4317, against an Analyzed_Repo in a temp folder made with `fs.mkdtemp` under `os.tmpdir()`, with a pack built by hand that holds one DefenseBug and a temp `dist` with an `index.html`. Delete every temp folder when the tests end.
    - A `POST /api/defense` whose `Host` is not an Own_Host gets 403 and writes nothing.
    - One without `X-Ghost-Run: 1` gets 403 and writes nothing. One whose `Content-Type` is not `application/json` gets 403 and writes nothing.
    - A valid one gets 200 and writes `.ghost-run/brief.json` with the Brief_Builder's lines. List the repo tree before and after and assert no other file was written.
    - One whose facts name a room that is not in the pack gets 400 and writes nothing.
    - One where `.ghost-run/brief.json` is a symbolic link gets 400 and writes nothing on either side of the link.
    - No response body holds the temp folder's path.
    - Required, because Requirement 20 names these tests.
    - _Requirements: 18.1, 18.2, 18.5, 18.6, 18.7, 18.9, 20.1, 20.2, 20.3, 20.4, 20.5, 20.6, 20.7, 20.8_

- [x] 14. Checkpoint: Part A works
  - Run `npm test`, `npx --no-install tsc -b` and `npm run lint`. Fix what fails. Check that `package.json` lists no new package.
  - Ensure all tests pass, ask the user if questions arise.
  - _Requirements: 31.2, 31.3, 31.4, 31.5, 33.1_

- [x] 15. Build the Ghost_Mark and draw it in the Glyph
  - [x] 15.1 Create `src/player/GhostMark.tsx` and rewrite the inside of `src/player/glyph.tsx`
    - Export `GhostMark` with `GhostMarkProps` `{ size: number; trail?: boolean; className?: string }`. Draw exactly the SVG in Requirement 22.11 with React's attribute names (`strokeWidth`, `strokeLinecap`, `strokeOpacity`), `width` and `height` set to `size`, `className="ghost-mark"` plus any `className` given, `aria-hidden="true"` and `focusable="false"`. Render the first `g`, the trail, only when `trail` is true. Keep the eyes at `fill="#000"` and the eye lights at `fill="#fff"`.
    - `.ghost-mark` sets `color: var(--color-glow)` and `filter: var(--glow-mark)`.
    - `Glyph` keeps its file, its `label` and `size` props and its default size of 20 and gains `trail`. It renders `<span className="glyph"><GhostMark size={size} trail={trail === true} />{label && <span className="visually-hidden">{label}</span>}</span>`.
    - Set `trail` only on the Mirror label's Glyph and on the "Ghost beaten" banner's title Glyph. That mark grows from 28 to 32 px.
    - Add `.visually-hidden` to `src/index.css`: absolute position, 1 px square, `overflow: hidden`, `clip-path: inset(50%)` and `white-space: nowrap`.
    - Delete `src/player/glyphShape.ts` once nothing imports it.
    - Required Part B task. Change no words on screen, no class name and no behavior.
    - _Requirements: 22.1, 22.2, 22.3, 22.4, 22.5, 22.6, 22.7, 22.8, 22.9, 22.11, 30.1, 30.2, 30.3, 30.4, 30.5, 30.6_

  - [x] 15.2 Rewrite the old tests in `src/player/glyph.test.tsx`
    - Replace the stroke test, the favicon test (which uses a `?raw` import) and the label test with tests for the new mark, rendered with `renderToStaticMarkup` and no jsdom.
    - The outer element keeps `class="glyph"`. No trail renders unless `trail` is set. A labeled Glyph puts its words, such as `matches your answer`, in `span.visually-hidden`. `size` sets the mark's width and height.
    - Run `npm test`. `src/player/Beat.test.tsx` and every other earlier test pass unchanged.
    - Required Part B test.
    - _Requirements: 22.6, 22.7, 22.9, 22.10, 29.4, 30.3_

- [x] 16. Set the favicon and the title
  - [x] 16.1 Write `public/favicon.svg` and update `index.html`
    - Make `public/favicon.svg` exactly the text in Requirement 23.1.
    - In `index.html` set `<title>Ghost Run</title>` and add `<meta name="theme-color" content="#000000">`.
    - Required Part B task.
    - _Requirements: 23.1, 23.2, 23.3, 30.2_

  - [x] 16.2 Write the brand test in `tests/brand.test.ts`
    - Read both files with `node:fs`. Assert `public/favicon.svg` equals the text in Requirement 23.1 and `index.html` holds `<title>Ghost Run</title>` and `<meta name="theme-color" content="#000000">`.
    - Required Part B test.
    - _Requirements: 23.1, 23.2, 23.3_

- [x] 17. Build the frame
  - [x] 17.1 Give the function list the Large_Title and the grouped panels
    - In `src/player/FunctionList.tsx` and `src/App.css`, open `HomeScreen` with the Large_Title: `GhostMark` at 48 px and `Ghost Run` at 48 px.
    - Show the `home-actions` buttons as Pills on the right of the Large_Title. `Expose the planted bug` is the Filled_Pill when it shows. `Brief` is a Clear_Pill.
    - Show each group of functions as one rounded panel of full width rows with hairlines between them. Each row shows the name in the code font, the file in `--color-muted` and a chevron when it opens a function (design Decision 19).
    - Show no Top_Bar on this screen. Keep every class name, every word and every behavior.
    - Required Part B task.
    - _Requirements: 24.1, 24.2, 24.3, 24.4, 24.5, 24.6, 30.2, 30.3, 30.6_

  - [x] 17.2 Create `src/player/TopBar.tsx` and render it above every other screen
    - Export `TopBar` with `TopBarProps` `{ onHome: () => void; repoLabel?: string }`.
    - `<header className="top-bar">` holds `<a className="top-bar-home" href={location.pathname + location.search}>` with `<GhostMark size={22} />` and `<span>{APP_NAME}</span>`, 44 px tall. A click calls `preventDefault` and `onHome()`. In Local_Mode the third slice's `Your repo: <folder name>` follows the link inside the bar.
    - `.top-bar` is `position: sticky; top: 0`, 48 px tall, `background: var(--black-72)`, `backdrop-filter: blur(20px)` and `border-bottom: 1px solid var(--white-8)`.
    - In `src/App.tsx`, render it above every screen except the function list. `onHome` shows the function list of the loaded pack. This link is the only new action in Part B. Keep each screen's `Functions` button.
    - Required Part B task.
    - _Requirements: 25.1, 25.2, 25.3, 25.4, 25.5, 25.6, 30.2, 30.6_

  - [x] 17.3 Write tests in `src/player/TopBar.test.tsx`
    - Render with `renderToStaticMarkup` and no jsdom.
    - The mark renders at 22 px with no trail, the words come from `APP_NAME` and the repo label shows only when given.
    - Required Part B test.
    - _Requirements: 25.3, 25.5_

- [x] 18. Restyle the screens in the launch look
  - [x] 18.1 Style the shared parts in `src/index.css` and `src/App.css`
    - Panels and cards (`code-box`, `mirror-grid`, `rule-card`, `function-list-group`, `ghost-answer`, `brief-card`, `play-side`) use `--color-panel`, a 1 px `--color-line` border and `--radius-panel`.
    - Every button is a Pill. The Filled_Pill uses `--color-text` fill, `--color-ink` words, `--radius-pill`, 44 px and `box-shadow: var(--glow-button)` on hover. The Clear_Pill uses no fill, a 1 px `--color-line-strong` border and `--color-text` words. Disabled buttons use `--color-raised` fill and `--color-soft` words. Inputs use `--color-raised` and `--radius-input`. Tags such as `planted-label` use `--color-raised`, no border, `--color-soft` words at 14 px and `--radius-small`.
    - Each screen shows at most one Filled_Pill at a time, as the design's Data Models list: Check until the answer is checked then Next, `Expose the planted bug`, `Write the failing test` or `Show the failing test` and `The code's answer` when it stands alone. The Brief_Screen fills none.
    - Use only the Token_Block's custom properties. Change no markup, class name or word.
    - Required Part B task. The Color_Test and every earlier test pass.
    - _Requirements: 26.1, 26.2, 26.3, 26.4, 26.11, 30.1, 30.2, 30.3, 30.4_

  - [x] 18.2 Style the Function_Screen, the Mirror and "Ghost beaten"
    - The right half of the row is one panel that holds the results, the rule card, "Beat your ghost" or "Ghost beaten" and the question.
    - The Mirror, the band, the badge and "Ghost beaten" follow quality.md's race look as the design's launch look table sets: the band at `--white-12`, the ghost's changed line at full `--color-text` with `text-shadow: var(--glow-line)`, ghost text at `--text-55`, the ghost panel's 1 px dashed `--white-28` border, the 26 px badge pill with `--white-8` fill and a 1 px `--white-32` border and the "Ghost beaten" gradient with a 1 px `--white-28` border, a 32 px mark and a 28 px title.
    - Fit the layout in the design's height table so that at 1152 by 720 the Function_Screen shows the Mirror and the buttons with no page scrolling for `topScores` and for the 1978 room.
    - Keep the markup of the Mirror's rows, the result line and the buttons unchanged.
    - Required Part B task. The Color_Test and every earlier test pass.
    - _Requirements: 26.1, 26.6, 26.7, 26.11, 30.3, 30.4, 33.5_

  - [x] 18.3 Style the Flip, the Ghost_Answer_Screen, the Write_Preview and the Copy_Box
    - While the two choices under `Which one did you mean?` show, draw both as equal Clear_Pills. When `The code's answer` stands alone, it is the Filled_Pill.
    - The Flip's question and the Ghost_Answer_Screen's heading show at 28 px. `Write the failing test` or `Show the failing test` is the Filled_Pill.
    - The Write_Preview and the Copy_Box use the panel and code panel looks.
    - Required Part B task. The Color_Test and every earlier test pass.
    - _Requirements: 26.1, 26.4, 26.5, 26.9, 26.11, 30.3, 30.4_

  - [x] 18.4 Style the Planted_Bug_Screen and the Brief_Card
    - The Planted_Bug_Screen shows the Copy's code in a code panel with no band until the bug is exposed. Check is the Filled_Pill until exposed.
    - The Brief_Card is a 16 by 9 card in `--color-panel` with `GhostMark` and `Brief` at the top, then one line per idea in large type with a chevron, sized in container query units so the card scales with the window and no line falls below 16 px. The 156 px in its width rule already holds the 48 px Top_Bar.
    - Required Part B task. The Color_Test and every earlier test pass.
    - _Requirements: 16.1, 16.2, 16.4, 16.5, 16.7, 26.1, 26.8, 26.10, 26.11, 30.3_

  - [x] 18.5 Narrow the 1978 skin to the room's code and card
    - Move the token re-pointing from all of `.skin-1978` to the 1978 room's code and its card only. Keep the class `skin-1978` on the `<main>` (design Decision 20).
    - The skin draws `--green-1978` on `--green-1978-bg` in `--font-code` with `text-shadow: var(--glow-1978-text)`, faint scan lines from `var(--scanlines-1978)`, line numbers at `--green-70`, the band at `--green-12` and the glows and the Ghost_Mark in green with `--glow-1978-line` and `--glow-1978-mark`.
    - Every other part of the page keeps the usual tokens.
    - Required Part B task. The Color_Test and every earlier test pass.
    - _Requirements: 21.6, 27.1, 27.2, 27.3, 27.4, 27.5, 27.6, 30.3_

- [x] 19. Add motion and focus
  - [x] 19.1 Add the CSS motion with end state rests
    - Add the keyframes in the design's motion table with CSS only: the race in on `.mirror-ghost`, `.mirror-head-ghost` and the stacked ghost panel, the label mark's trail, the band's light after 300 ms and the badge settling by 500 ms, all on `--ease-spring`. Each plays once when its element mounts.
    - "Ghost beaten" plays one 400 ms slide while its mark lights up, rises and fades to a faint after image of opacity 0.14.
    - Every animated element rests in its end state and its keyframes animate from the start state, so the existing reduced motion rule in `src/index.css` shows every part at once in its end state. Nothing loops. Only opacity, transform, the band's light and the changed line's glow move.
    - Hover and focus use 200 ms transitions on `--ease-hover`.
    - Required Part B task.
    - _Requirements: 28.1, 28.2, 28.3, 28.10, 30.4_

  - [x] 19.2 Create `src/player/swap.ts` and run each Screen_Swap through it
    - Export `SwapEnv` and `swapScreen(update, env?)` as design.md types them. Use the type TypeScript 6 gives `document.startViewTransition` and never redeclare it.
    - With reduced motion, or when `"startViewTransition" in env.doc` is false, call `update()` at once. Otherwise call `doc.startViewTransition(() => flushSync(update))` with `flushSync` from `react-dom` and attach an empty `catch` to `ready`, `finished` and `updateCallbackDone`.
    - In `src/App.tsx`, call `swapScreen` only inside the click and submit handlers that change `screen`, the Top_Bar's link included.
    - In `src/index.css`, set `::view-transition-old(root)` and `::view-transition-new(root)` to a 200 ms cross fade. Give no element a `view-transition-name`.
    - Required Part B task.
    - _Requirements: 28.4, 28.5, 28.6, 28.7, 28.8, 28.9, 28.10, 30.6_

  - [x] 19.3 Write tests in `src/player/swap.test.ts`
    - Use stub environments. No jsdom.
    - Reduced motion calls `update` at once and never calls `startViewTransition`. A document without the method calls `update` at once. With the method it is called once with handlers on `ready` and `finished`, so a rejected promise raises no unhandled rejection.
    - Required Part B test.
    - _Requirements: 28.4, 28.6, 28.7, 28.10_

  - [x] 19.4 Add the focus ring and the 44 px targets
    - Every focusable element shows `outline: 2px solid var(--color-glow)`, `outline-offset: 3px` and `box-shadow: var(--ring-focus)`, with `outline-offset: -2px` inside `code-box`, `mirror-grid`, `function-list` and `brief-card`.
    - Every click target is at least 44 px tall. Each 32 px button gets an invisible 6 px of extra hit area above and below.
    - Required Part B task. The Color_Test and every earlier test pass.
    - _Requirements: 14.10, 28.11, 28.12_

- [x] 20. Write the Ghost_Mark tests in `src/player/GhostMark.test.tsx`
  - Render with `renderToStaticMarkup` from `react-dom/server` and use no jsdom.
  - The trail renders when `trail` is true and not when `trail` is false. The `svg` carries `aria-hidden="true"` and `focusable="false"`. `size` sets width and height. The paths match Requirement 22.11.
  - Check that `src/player/glyph.test.tsx` holds the Visually_Hidden_Span label test from 15.2 and that `tests/colors.test.ts` from task 1 still runs.
  - Required Part B test.
  - _Requirements: 22.3, 22.4, 22.11, 29.1, 29.2, 29.3, 29.4, 29.5_

- [x] 21. Final checkpoint: run every check and the acceptance checks
  - Run `npm test`, `npx --no-install tsc -b` and `npm run lint` in the Ghost Run folder. Search `src`, `tools`, `tests`, `public` and `examples` for `TODO` and remove any.
  - Ask the user to run `npm run local -- ../crosscheck-demo` in their own terminal and check at `http://localhost:4317`:
    - `Expose the planted bug` opens the Planted_Bug_Screen and one input exposes the crosscheck-demo pack's planted bug.
    - One input that exposes the planted bug lights its changed line as the band.
    - Pressing `Brief` writes `.ghost-run/brief.json` in crosscheck-demo.
    - The Brief_Card shows whole with no scrolling at 1920 by 1080, 1440 by 800 and 1152 by 720.
    - Every screen built so far shows the launch look: the black page, panels in the panel color, Pills and the Ghost_Mark, with the frosted Top_Bar on every screen but the function list.
    - The browser tab shows the ghost favicon and `Ghost Run`.
    - At 1152 by 720 the Function_Screen shows the Mirror and the buttons together with no page scrolling for `topScores` and for the 1978 room.
    - With reduced motion on in the operating system, nothing moves or slides.
    - The browser console shows no errors on any screen.
  - Ensure all tests pass, ask the user if questions arise.
  - _Requirements: 33.1, 33.2, 33.3, 33.4, 33.5, 33.6, 33.7, 33.8, 33.9_

## Notes

- This slice runs after the local-mode-and-flip slice's tasks (requirements.md Assumption 1). Task 1.1 checks that first.
- These test sub-tasks are required and carry no `*`: every property test sub-task (3.2, 4.2, 4.4, 4.5, 4.7, 7.2, 7.4, 8.2, 9.3, 11.3, 11.4, 11.5, 11.6, 13.2 and 13.3), the tests Requirement 19 names (4.9, 5.3, 5.4, 7.5 and 11.7), the endpoint tests Requirement 20 names (13.8), the test infrastructure in 5.2 and 11.2 and every Part B task and test (1.1, 1.2 and 15.1 to 20) and the Part A page tests 8.5, 8.8, 9.6, 12.3 and 13.7.
- Each property test runs at least 100 iterations and carries the tag comment `Feature: mock-defense-and-brief, Property {number}: {property text}`.
- `tests/brief-arb.ts` holds the pack and Brief_Facts arbitrary for Properties 8 to 11, 14 and 15. It sits in `tests/` because the engine guard blocks a fast-check import in a non test engine file.
- Until the Part B tasks 15 to 20 run, the Planted_Bug_Screen and the Brief_Screen use the tokens and the old `Glyph` and show no Top_Bar.
- The Part B tasks (1.1, 1.2 and 15.1 to 20) run one at a time, each in its own wave, in task order.
- The server tests start the Local_Server on port 0 against a temp repo and never on port 4317.
- The agent never starts `npm run dev`, `npm run local` or `npm run preview`. The user runs them for the hand checks in 21.
- Each task lists the requirements it covers. Checkpoints run `npm test`, `npx --no-install tsc -b` and `npm run lint`.

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1"] },
    { "id": 1, "tasks": ["1.2"] },
    { "id": 2, "tasks": ["2"] },
    { "id": 3, "tasks": ["3.1", "5.2"] },
    { "id": 4, "tasks": ["3.2", "4.1"] },
    { "id": 5, "tasks": ["4.2", "4.3"] },
    { "id": 6, "tasks": ["4.4", "4.6"] },
    { "id": 7, "tasks": ["4.5", "4.8"] },
    { "id": 8, "tasks": ["4.7", "5.1"] },
    { "id": 9, "tasks": ["4.9", "5.3", "5.4"] },
    { "id": 10, "tasks": ["6"] },
    { "id": 11, "tasks": ["7.1", "8.1", "8.3", "8.6", "9.1"] },
    { "id": 12, "tasks": ["7.2", "7.3", "8.2", "8.4", "9.2"] },
    { "id": 13, "tasks": ["7.4", "8.5", "8.7", "9.3"] },
    { "id": 14, "tasks": ["7.5", "8.8", "9.4"] },
    { "id": 15, "tasks": ["9.5"] },
    { "id": 16, "tasks": ["9.6"] },
    { "id": 17, "tasks": ["10"] },
    { "id": 18, "tasks": ["11.1", "11.2"] },
    { "id": 19, "tasks": ["11.3", "12.1", "13.1"] },
    { "id": 20, "tasks": ["11.4", "12.2", "13.2"] },
    { "id": 21, "tasks": ["11.5", "12.3", "13.3", "13.4"] },
    { "id": 22, "tasks": ["11.6", "13.5", "13.6"] },
    { "id": 23, "tasks": ["11.7", "13.7", "13.8"] },
    { "id": 24, "tasks": ["14"] },
    { "id": 25, "tasks": ["15.1"] },
    { "id": 26, "tasks": ["15.2"] },
    { "id": 27, "tasks": ["16.1"] },
    { "id": 28, "tasks": ["16.2"] },
    { "id": 29, "tasks": ["17.1"] },
    { "id": 30, "tasks": ["17.2"] },
    { "id": 31, "tasks": ["17.3"] },
    { "id": 32, "tasks": ["18.1"] },
    { "id": 33, "tasks": ["18.2"] },
    { "id": 34, "tasks": ["18.3"] },
    { "id": 35, "tasks": ["18.4"] },
    { "id": 36, "tasks": ["18.5"] },
    { "id": 37, "tasks": ["19.1"] },
    { "id": 38, "tasks": ["19.2"] },
    { "id": 39, "tasks": ["19.3"] },
    { "id": 40, "tasks": ["19.4"] },
    { "id": 41, "tasks": ["20"] },
    { "id": 42, "tasks": ["21"] }
  ]
}
```
