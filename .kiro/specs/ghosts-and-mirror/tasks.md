# Implementation Plan: Ghosts and Mirror

## Overview

The run-and-grade tasks must all be complete before these tasks start. This plan builds on the files, types and function names that run-and-grade creates and uses them unchanged: `src/engine/types.ts`, `encode.ts`, `grade.ts`, `sandbox.ts`, `tools/node-sandbox.ts`, `tools/bundle.ts`, `tools/pack.ts`, `tools/analyze.ts`, `src/player/FunctionScreen.tsx`, `runner.ts`, `showValue.ts` and `tests/value-arb.ts`.

The tasks follow the build order the user set in the requirements Introduction. First come the `sort-numeric` and `or-precedence` rules with their cards, then the Analyzer ghost assembly and the ghost bundles. Then the input generator, the Analyzer wiring, the summary line and the Rerun_Test. Then the fitter with its properties, the screen flow, the mirror, the flip, "Beat your ghost", the `My ghost's answer` screen and the planted label, all on those two rules. Then the 1978 room end to end. Then the answers table in its own task. The four extra rules come last in this order: `plus-adds`, `sort-copy`, `slice-inclusive`, `or-keeps-zero`. A final checkpoint closes the slice.

Rules for every task:

- Create and edit files only with the file tools (fs_write and str_replace), as tech.md says. Never change files with shell commands. Hooks see only file tool edits.
- Erasable TypeScript only: no enums, no namespaces and no parameter properties. Relative imports spell out `.ts` or `.tsx`. Type only imports use `import type`.
- `src/engine` imports only relative paths and `quickjs-emscripten-core`. It uses no DOM, no Node APIs and no network. `src/engine/rules.ts` and `src/engine/fit.ts` import only relative paths. fast-check goes only in test files and in `tools/inputs.ts` (design Decision 8).
- Repo code runs only inside QuickJS, in the Worker or through `tools/node-sandbox.ts`. Never run a bundle or a fixture file in plain Node with eval, `new Function`, `vm` or an import. Tests never import a fixture file.
- Ask the user before any install. Name the package, why it is needed and its size. This slice needs no new package: fast-check, vitest, esbuild and the QuickJS variants come from run-and-grade.
- Tests that make temp folders use `fs.mkdtemp` under `os.tmpdir()` and delete them when done.
- The Analyzer only reads the repo it analyzes and writes nothing into it. Packs built while working go to `public/examples/local-*.json`.
- Words on screen and in docs follow quality.md: plain words and short sentences. Use no em dashes and no en dashes. Put no comma directly before "and" or "or". Say "function" on screen, never "room", except for the name "the 1978 room".
- Each task builds only its own part of the screen and leaves out what a later task adds. No empty boxes and no placeholders.
- Leave no TODO in shipped code. Never commit, push or deploy.
- The agent never starts `npm run dev`. The user runs it in their own terminal for the in-app checks.

## Tasks

- [ ] 1. Check that the run-and-grade slice is in place
  - Check that these files exist: `src/engine/types.ts`, `src/engine/encode.ts`, `src/engine/grade.ts`, `src/engine/sandbox.ts`, `tools/node-sandbox.ts`, `tools/bundle.ts`, `tools/pack.ts`, `tools/analyze.ts`, `src/player/FunctionScreen.tsx`, `src/player/runner.ts`, `src/player/showValue.ts`, `tests/value-arb.ts`, `tests/fixture-copy.ts` and `public/examples/smart.json`.
  - Check that `RuleId` in `src/engine/types.ts` holds every rule id this slice uses, including `buggy-1978` and `buggy-no-decrement`.
  - Check that the run helper in `tools/node-sandbox.ts` passes `timeoutMs` through to `runInSandbox`. If it does not, note it here. Task 4.3, the first task that needs the 200 ms budget, adds an optional `timeoutMs` passthrough to that helper with the default unchanged.
  - Check that the installed fast-check exports `sample`.
  - Run `npm test`, `npx --no-install tsc -b` and `npm run lint`. If any fails, stop and tell the user. This task installs nothing and changes no file.
  - _Requirements: 36.11_

- [ ] 2. Build the two foundation ghost rules and their cards
  - [ ] 2.1 Create `tools/ghosts.ts` with the rule shape and the two foundation rules
    - Export `Splice`, `Rule`, `RULES`, `ghostsFor` and `applySplice` as design.md types them.
    - A rule reads the function node with the TypeScript compiler API (`import ts from "typescript"`) and does no type checking. It returns one splice for the first spot in source order or `null` when its idea does not apply.
    - `line` is the file line of the changed line, counted from 1, in the numbering of `Room.line` and `Room.code`. `before` is that line as written and `after` is that line after the one change.
    - `sort-numeric`: a call `x.sort()` with no comparator becomes `x.sort((a, b) => a - b)`.
    - `or-precedence`: an expression of the form `a + b + c || d` becomes `a + b + (c || d)`.
    - `RULES` holds `sort-numeric` then `or-precedence`. Lay out the list so the later rules slot in at their fixed places from design Decision 1 without touching these two.
    - `applySplice(code, roomLine, splice)` replaces exactly the one line at `splice.line`, counted from `roomLine`.
    - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5, 1.6, 2.1, 2.2, 3.1, 3.2_

  - [ ] 2.2 Write the property test for the one line change
    - **Property 1: A ghost changes exactly one line**
    - In `tests/ghosts.test.ts`. Generate random multi line text, a room line and a splice whose `before` is one chosen line. Assert `applySplice` leaves every other line unchanged and puts `after` on that line.
    - At least 100 iterations, with the tag comment `Feature: ghosts-and-mirror, Property 1: A ghost changes exactly one line`.
    - **Validates: Requirements 1.1, 1.3**

  - [ ] 2.3 Write rule tests for the two foundation rules in `tests/ghosts.test.ts`
    - Parse fixture source text with `ts.createSourceFile` inside the test. Never import a fixture file.
    - `sort-numeric` matches `x.sort()` and skips `x.sort(cmp)`. Its `after` holds `x.sort((a, b) => a - b)`.
    - A copy of the `topScores` text with `// ghost-run: planted` on line 1 and `  return scores.sort().reverse();` on line 3 gets `line` 3.
    - `or-precedence` rewrites `a + b + c || d` to `a + b + (c || d)`.
    - A function with two matching spots changes only the first. A function with no match returns `null` for each rule.
    - _Requirements: 1.4, 1.5, 2.1, 2.2, 2.3, 3.1, 3.2_

  - [ ] 2.4 Create `src/engine/rules.ts` with the two foundation cards
    - Export `RuleCard` as design.md types it and `RULE_CARDS` with the exact `sort-numeric` and `or-precedence` text from Data Models.
    - Type `RULE_CARDS` over just the ids built so far. In this task that is `Record<"sort-numeric" | "or-precedence", RuleCard>`, with the key ids taken from `RuleId`. Each later card task adds its own id to that key type and its own card: 12.1 adds `buggy-1978` and `buggy-no-decrement`, 16.1 adds `plus-adds`, 17.1 adds `sort-copy`, 18.1 adds `slice-inclusive` and 19.1 adds `or-keeps-zero`. The type checks at every step.
    - Export `cardFor(rule: RuleId): RuleCard | undefined`. It returns the card when `rule` has one and `undefined` otherwise (design.md, the `src/engine/rules.ts` section).
    - The file is pure data plus the one lookup `cardFor`. Import only the `RuleId` type.
    - _Requirements: 9.1, 9.2, 9.3, 9.10_

  - [ ] 2.5 Write tests for the cards in `src/engine/rules.test.ts`
    - Each card present so far equals its required `wrong`, `truth` and `fix` text.
    - Iterate every card and assert no em dash, no en dash and no comma directly before "and" or "or". Later card tasks extend this file and this check covers them.
    - Required, because tech.md says every module in `src/engine` has tests.
    - _Requirements: 9.2, 9.3, 9.10_

- [ ] 3. Add ghosts and their bundles in the Analyzer
  - [ ] 3.1 Extend `tools/bundle.ts` to bundle a function from source text held in memory
    - Add an option that replaces the target function's file text with given text, read through the esbuild plugin. The ghost bundle is built from the function source with one splice applied and the Analyzer never writes into the analyzed repo.
    - The bundle sets `globalThis.__room` to the changed function, the same way as the real bundle.
    - Keep every run-and-grade behavior of `tools/bundle.ts` unchanged.
    - _Requirements: 8.2, 8.3_

  - [ ] 3.2 Create the ghosts fixture repo and its inputs file
    - Create `tests/fixtures/ghosts-fixture`, a separate fixture so the run-and-grade fixture and its counts stay unchanged. It has no symbolic link.
    - It holds a copy of `topScores` in `src/leaderboard.ts` with `// ghost-run: planted` on line 1, the `export function` line on line 2 and `  return scores.sort().reverse();` on line 3.
    - It holds a function with an `a + b + c || d` expression, a function that throws on some inputs, a function that throws on every input, a function with four parameters and a function where a ghost has fewer than two Witnesses.
    - Create `examples/inputs/ghosts-fixture.json` with prepared inputs for `topScores` (`"[[10, 9, 2]]"` and `"[[100, 25, 3]]"`) and for the four parameter function.
    - Tests copy the fixture into a temp folder named `ghosts-fixture` under one made with `fs.mkdtemp` and delete it when done.
    - _Requirements: 8.1, 11.1, 12.4, 13.5, 14.1_

  - [ ] 3.3 Extend `tools/analyze.ts` and `tools/pack.ts` to add the ghosts
    - For each function whose tier is `"run"`, call `ghostsFor` and add one `Ghost` per splice with its `rule`, `line`, `before` and `after`, in `RULES` order (design Decision 1, Decision 2).
    - Build each ghost's `bundle` with `applySplice` and the in memory option from 3.1. Take `Ghost.line` from the splice, never from the built bundle.
    - A ghost whose bundle fails to build is not added. It counts as dropped through task 5.1's total (the ghosts the rules found minus the ghosts proven), so this task keeps no separate drop counter. The other ghosts and functions go on.
    - `tools/pack.ts` writes each room's ghosts instead of `ghosts: []`.
    - This is the first task that writes ghosts. Update run-and-grade's pack test expectation of `ghosts: []` here so the test checks the ghosts now written for a room where a rule applies.
    - _Requirements: 8.1, 8.2, 8.3, 8.4, 8.5, 16.4, 37.1, 37.3, 37.4_

  - [ ] 3.4 Write Analyzer ghost tests in `tests/analyze-ghosts.test.ts`
    - On a fresh copy of the ghosts fixture, `topScores` gets one `sort-numeric` ghost with `line` 3 and the right `before` and `after`.
    - The `a + b + c || d` function gets an `or-precedence` ghost. A function where both rules apply lists `sort-numeric` first.
    - Each ghost bundle runs through the run helper in `tools/node-sandbox.ts` and sets `globalThis.__room`. Never run a bundle in plain Node.
    - The Analyzer writes nothing into the copy. Write the pack to a temp folder outside the copy.
    - _Requirements: 2.3, 8.1, 8.2, 8.3, 8.4, 8.5_

- [ ] 4. Build the input generator
  - [ ] 4.1 Create `tools/inputs.ts` with the candidate sets and `candidates`
    - Use the exact candidate sets from design Data Models for number, string, boolean and array.
    - One parameter: one argument list per candidate of its type. Two or three parameters: one argument list for every combination of the first four candidates of each type. Never more than 64.
    - Return `null` for a function that does not meet the one to three parameter rule from Requirement 10.1.
    - Write each argument list as an argument list literal, as structure.md shows.
    - _Requirements: 10.1, 10.2, 10.3, 10.4, 10.5, 10.6, 10.7, 10.8, 11.1_

  - [ ] 4.2 Write the property test for the candidates
    - **Property 2: Generated candidates respect the combination rule and the cap**
    - In `tests/inputs.test.ts`. Generate parameter lists of length one to three with types number, string, boolean or an array of one of those. Assert the count matches the rule and never exceeds 64.
    - At least 100 iterations, with the tag comment `Feature: ghosts-and-mirror, Property 2: Generated candidates respect the combination rule and the cap`.
    - **Validates: Requirements 10.6, 10.7, 10.8**

  - [ ] 4.3 Add `argsEqual` and the run step of `proveRoom`
    - Export `RoomDraft`, `GhostDraft`, `InputResult`, `proveRoom` and `argsEqual` as design.md types them.
    - Run the real function and every ghost on every input through the run helper in `tools/node-sandbox.ts`: 200 ms for a generated input and the sandbox default budget for a prepared input (design Decision 4).
    - If task 1 found that the run helper in `tools/node-sandbox.ts` does not pass `timeoutMs` through to `runInSandbox`, add an optional `timeoutMs` passthrough to that helper here. Keep its default budget unchanged.
    - Drop every input where the real function does not return. When it fails on every input, return `tier: "read"` with the plain message of the first failure as `why` (design Decision 5). The first failure is the failure on the first input in input order. Input order for that function is the prepared inputs in file order followed by the generated candidate argument lists in the order the Input_Generator built them.
    - Count a Witness for a ghost where the real function returns, the ghost returns and `grade` reports the two decoded results differ.
    - `argsEqual` evaluates each argument list literal with the Encoder snippet inside QuickJS, decodes both and compares them with `grade` (design Decision 6).
    - Count every sandbox run and the seconds they take for `InputResult`.
    - _Requirements: 11.1, 12.1, 12.2, 12.3, 12.4, 13.1, 14.1, 14.2, 15.12_

  - [ ] 4.4 Add the seeded draw for ghosts with too few Witnesses
    - Run the `"read"` check from 4.3 first, on the prepared inputs and the generated candidate argument lists, before any draw. The check sets the function to `"read"` when the real function fails on every one of those inputs (Requirement 14.1). A function set to `"read"` by that check gets no draw.
    - When a function meets the parameter rule and a ghost has fewer than two Witnesses from the generated candidates, draw 200 argument lists with `sample(arb, { numRuns: 200, seed: 20261204 })`, where `arb` is a tuple arbitrary built from the parameter types.
    - Add the shortest new Witnesses for that ghost: fewest characters in the argument list literal, ties broken by `sample` order (design Decision 7).
    - Drop a ghost that still has fewer than two Witnesses. Skip the draw for a function that does not meet the parameter rule.
    - Pass every ghost with two or more Witnesses on to the choice of kept inputs.
    - _Requirements: 13.2, 13.3, 13.4, 13.5, 13.6_

  - [ ] 4.5 Add the choice of kept inputs and the stored outputs
    - Put the choice in its own exported pure function in `tools/inputs.ts`, named `chooseKept`, that `proveRoom` calls. It takes the run table and an input identity function, so Property 3 can test it without QuickJS. design.md does not name this function.
    - Keep at most eight inputs in the order prepared inputs, then Witnesses, then inputs where every ghost agrees with the code. Keep each input once. An input that is both prepared and a Witness stays in its prepared place.
    - Fill Witness places so every ghost gets two before any ghost gets a third, counting Witnesses already among the prepared inputs. When the places run out, earlier ghosts in the room's order get their two first.
    - Drop a ghost with fewer than two Witnesses among the kept inputs and store no `Ghost.outputs` for it.
    - Store `Room.outputs` and each kept `Ghost.outputs` in input order, encoded the way run-and-grade encodes a result, with `null` where a ghost's run was a Ghost_Throw.
    - Return `proven` and `dropped` so proven plus dropped equals the ghosts passed in.
    - _Requirements: 15.1, 15.2, 15.3, 15.4, 15.5, 15.6, 15.7, 15.8, 15.9, 15.10, 15.11, 15.12, 15.13, 16.5_

  - [ ] 4.6 Write the property test for the kept inputs
    - **Property 3: Kept input selection is well formed**
    - Create `tests/room-arb.ts` with a synthetic table arbitrary: prepared inputs, generated inputs, a real result per input and a result or a throw per ghost per input. It lives in `tests/` because the engine guard blocks a fast-check import in a non test engine file.
    - In `tests/inputs.test.ts`, run `chooseKept` on the table and assert every invariant in Property 3: at most eight, each input once, the order, the Witness fairness, the earlier ghosts first, the drop rule and no outputs for a dropped ghost.
    - At least 100 iterations, with the tag comment `Feature: ghosts-and-mirror, Property 3: Kept input selection is well formed`.
    - **Validates: Requirements 13.2, 15.1, 15.2, 15.7, 15.8, 15.9, 15.10, 15.11, 15.12, 15.13**

  - [ ] 4.7 Write unit tests for the input generator in `tests/inputs.test.ts`
    - The candidate sets equal the required values.
    - On the ghosts fixture copy: the four parameter function keeps only its prepared inputs and gets no draw. The function that throws on some inputs drops those inputs. The function that throws on every input becomes `"read"` with the first failure's message.
    - A ghost that throws on a kept input stores `null` there. A ghost with fewer than two Witnesses is dropped.
    - A chosen fixture gets the shortest new Witness from the seeded draw, the same one on two runs.
    - Every run goes through `tools/node-sandbox.ts`.
    - _Requirements: 10.2, 10.3, 10.4, 10.5, 11.1, 12.3, 12.4, 13.3, 13.4, 13.5, 13.6, 14.1, 14.2, 15.5_

- [ ] 5. Wire the inputs into the Analyzer and rerun the stored outputs
  - [ ] 5.1 Extend `tools/analyze.ts` and `tools/pack.ts` to prove each room
    - Load QuickJS once through `tools/node-sandbox.ts` and time the load.
    - Call `proveRoom` for each run function with its prepared inputs, read the way run-and-grade reads `examples/inputs/<repo folder name>.json`. Apply the returned tier, `why`, inputs, outputs and kept ghosts to the room.
    - A function set to `"read"` keeps no ghosts. Its ghosts count as dropped through the total below (design Decision 2). The other ghosts and functions go on.
    - `tools/pack.ts` writes `Room.outputs` and each `Ghost.outputs`.
    - Add to the summary line the ghosts proven, the ghosts dropped, the QuickJS load time, the count of sandbox runs and the total seconds they took. Keep every run-and-grade count.
    - Compute the ghosts dropped as the ghosts the rules found minus the ghosts proven. So each ghost counts once, even a ghost that meets more than one drop reason. The total includes the ghosts whose bundle failed to build in task 3.3 and the ghosts of a function set to `"read"`.
    - This is the first task that writes outputs. Update run-and-grade's pack test expectation of unset `outputs` here so the test checks the outputs now written.
    - _Requirements: 11.2, 14.1, 14.2, 15.3, 15.4, 16.1, 16.2, 16.3, 16.4, 16.5, 16.6, 37.2, 37.3, 37.4_

  - [ ] 5.2 Extend `tests/analyze-ghosts.test.ts` for the inputs and the summary line
    - On a fresh copy of the ghosts fixture, `topScores` keeps its two prepared inputs first and its `sort-numeric` ghost has at least two Witnesses among the stored inputs.
    - The function that throws on every input is `"read"` with the first failure's message and its ghosts count as dropped.
    - Stored results decode with `decode` and match a rerun through `tools/node-sandbox.ts`.
    - The summary line shows the ghosts proven and dropped, the load time, the run count and the run seconds. Proven plus dropped equals the ghosts the rules found: one per rule that applies to a function, counted before any drop.
    - _Requirements: 12.1, 12.3, 12.4, 14.1, 14.2, 15.2, 15.3, 15.4, 15.6, 16.1, 16.2, 16.3, 16.4, 16.5_

  - [ ] 5.3 Create the Rerun_Test in `tests/rerun.test.ts`
    - Write the check as a function in the test file that takes a pack folder. Run it on `public/examples`, skipping every pack whose name starts with `local-`.
    - Skip a room with no `outputs`. Rerun the real bundle and every ghost bundle on every stored input inside QuickJS through `tools/node-sandbox.ts`.
    - Use the default budget for an input listed as prepared in the pack's `examples/inputs/<repo>.json` and 200 ms for every other input (design Decision 4).
    - Fail on a real result that differs from `Room.outputs`, a ghost result that differs from `Ghost.outputs`, a stored `null` where the ghost returns, a stored result where the ghost throws and a ghost that differs from its real function on fewer than two stored inputs.
    - Also run the check on a temp folder holding a copied pack with one stored output changed. Assert it fails. The packs committed so far have no `outputs`, so this case is what proves the check now. Task 12.4 adds the 1978 results.
    - Required, because Requirement 17 names this test.
    - _Requirements: 17.1, 17.2, 17.3, 17.4, 17.5, 17.6, 17.7, 17.8, 17.9_

- [ ] 6. Checkpoint: the analysis works
  - Run `npm test`, `npx --no-install tsc -b` and `npm run lint`. Fix what fails.
  - Ensure all tests pass, ask the user if questions arise.

- [ ] 7. Build the fitter
  - [ ] 7.1 Create `src/engine/fit.ts` with `fit`, `ideasInPlay` and `nextInput`
    - Export `Attempt`, `Idea`, `fit`, `ideasInPlay` and `nextInput` as design.md types them. Import only `grade.ts` and `types.ts`.
    - Decode stored results with `decode` from `encode.ts` before `grade`. A `null` ghost result never matches an answer, counts as a miss and joins one shared group in `nextInput` (design Decision 3).
    - `fit`: a ghost fits when it matches at least two wrong answers and at most one wrong answer is one it does not explain. Return the one fitting ghost, `"split"` or `"none"`.
    - `ideasInPlay`: `"code"` plus every ghost that has not missed two answers.
    - `nextInput`: group the ideas in play by their result on each unused input and score it as the sum over groups of `(size / ideas) * log2(size)`. Return the lowest score, the earlier input on a tie, `null` when none is left.
    - _Requirements: 19.1, 19.2, 19.3, 19.4, 19.5, 20.1, 20.2, 20.3, 20.4, 20.5, 20.6, 20.7_

  - [ ] 7.2 Add a room and attempts builder to `tests/room-arb.ts`
    - Build a `Room` with `inputs`, `outputs` and ghosts with `outputs` from the synthetic table, encoded with `encode`.
    - Add a helper that simulates a student input by input, driven by `nextInput`, from a chosen answer per input.
    - _Requirements: 21.1, 21.2, 21.3_

  - [ ] 7.3 Write the property test for naming a mimicked ghost
    - **Property 4: Fit names the ghost a mimicking student matches**
    - In `src/engine/fit.test.ts`. Over rooms where one ghost G separates from every other idea on at least two inputs, a student who answers with G's result gets G named after the two separating inputs, with two wrong answers matched and none unexplained.
    - At least 100 iterations, with the tag comment `Feature: ghosts-and-mirror, Property 4: Fit names the ghost a mimicking student matches`.
    - **Validates: Requirements 19.1, 19.2, 21.1**

  - [ ] 7.4 Write the property test for a correct student
    - **Property 5: A correct student is never given a ghost**
    - In `src/engine/fit.test.ts`. A student who always answers with the real result never has a wrong answer and `fit` returns `"none"` after every answer.
    - At least 100 iterations, with the tag comment `Feature: ghosts-and-mirror, Property 5: A correct student is never given a ghost`.
    - **Validates: Requirements 19.5, 21.2**

  - [ ] 7.5 Write the property test for unused inputs
    - **Property 6: The next input is always one the student has not answered**
    - In `src/engine/fit.test.ts`. For any room and any set of answered inputs, `nextInput` returns an unanswered index or `null` when none is left.
    - At least 100 iterations, with the tag comment `Feature: ghosts-and-mirror, Property 6: The next input is always one the student has not answered`.
    - **Validates: Requirements 21.3**

  - [ ] 7.6 Write the property test for the lowest score
    - **Property 7: The next input has the lowest score, earliest on a tie**
    - In `src/engine/fit.test.ts`. Recompute the score of every unused input in the test. Assert the returned input reaches the minimum and is the earliest that does. Assert `null` when every input is answered.
    - At least 100 iterations, with the tag comment `Feature: ghosts-and-mirror, Property 7: The next input has the lowest score, earliest on a tie`.
    - **Validates: Requirements 20.3, 20.4, 20.5, 20.6, 20.7**

  - [ ]* 7.7 Write example tests for the fitter in `src/engine/fit.test.ts`
    - A table where two ghosts fit returns `"split"`. A table where none fit returns `"none"`.
    - The `topScores` worked check from design.md: `[100, 25, 3]` comes second and `sort-numeric` is named after both answers.
    - The 1978 worked check: after `125`, `[400, 1]` comes next. After `401`, `buggy-1978` is named.
    - A `null` ghost result never matches and joins one shared group.
    - _Requirements: 19.3, 19.4, 20.2, 20.3, 20.6_

- [ ] 8. Step through the inputs on the function screen
  - [ ] 8.1 Extend `src/player/FunctionScreen.tsx` with the input flow
    - Open on the room's first input. Keep the run-and-grade grade path through `runner.ts`, `grade.ts`, `showValue.ts` and the result line.
    - Record each attempt with the input's index, the answer, the real result and every ghost's result read from `Ghost.outputs` at that index.
    - After an answer, show `Next` on the answer row. `Next` and Enter after answering move to the input `nextInput` returns.
    - Show `Picked to tell apart the wrong ideas that fit your answers so far.` under the input when `nextInput` picked it and two or more ghosts are in play. Show `That was the last input for this function.` when `nextInput` returns `null`.
    - Show `No inputs for this function yet.` with no answer box when the function has no stored inputs.
    - When the live real result differs from `Room.outputs` at the current input by `grade`, show `This function gave a different answer here than when it was prepared.` and grade nothing.
    - A room with inputs but no `outputs`, such as `public/examples/smart.json`: use the live real result as `Attempt.real`, skip the `This function gave a different answer here than when it was prepared.` check and take its inputs in order.
    - Leave out the mirror, the flip and the answers table, which later tasks add.
    - _Requirements: 18.1, 18.2, 22.1, 22.2, 22.3, 22.4, 22.5, 22.6, 23.1, 23.2_

  - [ ]* 8.2 Write screen flow tests in `src/player/FunctionScreen.test.tsx`
    - Render with `renderToStaticMarkup` as run-and-grade does.
    - The first input shows on open. `Next` shows only after an answer.
    - The picked line, the last input line, the no inputs line and the stale result line each show in their state.
    - _Requirements: 22.1, 22.2, 22.5, 22.6, 23.1, 23.2_

- [ ] 9. Build the ghost glyph and the mirror
  - [ ] 9.1 Create `src/player/glyph.tsx`
    - One inline SVG ghost: rounded top, wavy bottom and two oval eyes, with a 2 px stroke in the accent `#8ab4f8` and a faint fill. Original shape, copied from no game.
    - Take an optional label for screen readers. Hide it from screen readers when it has none.
    - quality.md and design.md also say the glyph marks the favicon. Replace `public/favicon.svg` with the ghost glyph.
    - _Requirements: 24.3_

  - [ ] 9.2 Create `src/player/Mirror.tsx` and its styles
    - Show the real code under `The code` on the left and the ghost code under `Your ghost` with the glyph on the right. Put the badge `Split at line N` in the ghost panel's label after `Your ghost`, with N from `Ghost.line`.
    - Number both panels from `Room.line`. Draw the changed line as one band across both panels in the accent at 20 percent opacity.
    - Show the input, the real result and the ghost's result with `showValue`.
    - Get the rule card through `cardFor(ghost.rule)` and show it as `Your ghost: ` then the wrong idea then the truth. Under it show `This idea fits <matched> of your <wrong> wrong answers.` with the real counts.
    - Follow "The race look" in `src/App.css` with only the quality.md tokens. The ghost panel has a dashed border and its text at 55 percent opacity except the changed line. Above 900 px build one grid of rows (line number, real line, ghost line) that scrolls together. Lines never wrap. Under 900 px the panels stack.
    - Show up to 12 code lines with the changed line in view. Show up to 6 around it on a window 800 px tall or less.
    - _Requirements: 24.2, 24.3, 24.4, 24.5, 24.6, 24.7, 24.8, 24.9, 24.10, 25.1_

  - [ ]* 9.3 Write mirror tests in `src/player/Mirror.test.tsx`
    - For the `topScores` `sort-numeric` ghost: the labels `The code` and `Your ghost`, the badge `Split at line 3`, the band on line 3 in both panels and the line numbers from `Room.line`.
    - The card line `Your ghost: sort() compares numbers. JavaScript compares them as text.` and the fits line with the real counts.
    - _Requirements: 24.2, 24.3, 24.4, 24.5, 24.6, 24.7, 24.9, 25.1_

- [ ] 10. Build the flip and its two paths
  - [ ] 10.1 Show the mirror and the flip on the function screen
    - In `src/player/FunctionScreen.tsx`, call `fit` after each wrong answer. When it names a ghost, put the Mirror in the code's place and the rule card in the right half of the row.
    - On a room that is not `codeAnswerOnly`, show `Which one did you mean?` above two buttons: `The code's answer` with `The code is right. Beat my ghost on two more inputs.` and `My ghost's answer` with `The code has the bug. Get the failing test.`
    - On a `codeAnswerOnly` room, show only `The code's answer` with its one line and no question.
    - While the flip buttons show, hide `Next` and do not move on Enter.
    - When two or more answers were wrong and no ghost is left in play, show `No single wrong idea explains this. Here is what the code does.` with the real result.
    - _Requirements: 24.1, 26.1, 26.2, 26.3, 26.4, 26.5, 26.6, 26.7_

  - [ ] 10.2 Build "Beat your ghost" and the "Ghost beaten" banner
    - `The code's answer` starts "Beat your ghost" on two inputs where the ghost and the code disagree, unanswered inputs first. Use only inputs where the ghost returns a value that differs from the code's result, which are the ghost's Witnesses among the stored inputs. An input where the ghost throws does not count.
    - Two right answers show the "Ghost beaten" banner with the glyph, the student's two right answers beside the ghost's two wrong ones. One 400 ms slide, none under `prefers-reduced-motion`. Styles go in `src/App.css` with the quality.md tokens.
    - _Requirements: 27.1, 27.2_

  - [ ] 10.3 Build the `My ghost's answer` screen
    - Picking `My ghost's answer` opens a screen that shows `Then the code holds your wrong idea too.` with the ghost's changed line.
    - Stop there. The failing test belongs to the next spec. Show no placeholder for it.
    - _Requirements: 27.3, 27.4_

  - [ ] 10.4 Show the planted label and keep the word function
    - Show `Planted for the demo` next to the function's name when its room has `planted` set to `true`.
    - Check every new line of screen text says "function" and never "room", except for "the 1978 room".
    - _Requirements: 31.1, 31.2_

  - [ ]* 10.5 Write flip tests in `src/player/FunctionScreen.test.tsx`
    - The normal flip shows the question, both buttons and their one lines and hides `Next`.
    - A `codeAnswerOnly` room shows only `The code's answer` and no question.
    - The no single wrong idea line, the `My ghost's answer` screen line and the planted label each show in their state.
    - No rendered screen holds the word "room" except "the 1978 room".
    - _Requirements: 26.1, 26.2, 26.3, 26.4, 26.5, 26.7, 27.3, 31.1, 31.2_

- [ ] 11. Checkpoint: the mirror works on `topScores`
  - Run `npm test`, `npx --no-install tsc -b` and `npm run lint`. Fix what fails.
  - Run `npm run analyze -- ../crosscheck-demo --out public/examples/local-crosscheck.json`. It only reads `../crosscheck-demo`.
  - Check: when the crosscheck-demo repo is reanalyzed, the Analyzer adds ghosts to the functions where rules apply and prints on the summary line the count of ghosts proven and the count of ghosts dropped.
  - Check in the written pack: when the crosscheck-demo repo is reanalyzed, the Analyzer gives `topScores` a `sort-numeric` ghost with at least 2 Witnesses.
  - Ask the user to run `npm run dev` in their own terminal and check at `/?pack=local-crosscheck`:
    - When a student answers `[10, 9, 2]` for the input `[10, 9, 2]` on `topScores` then answers `[100, 25, 3]` for the next input `[100, 25, 3]`, the Function_Screen opens the Mirror with the sort line lit and the badge `Split at line 3`.
    - When a student answers `[10, 9, 2]` then `[100, 25, 3]` on `topScores`, the Function_Screen shows `Which one did you mean?` above the two buttons and keeps the "Next" control hidden until the student picks a button.
    - When a student on that Mirror picks `The code's answer` and answers both "Beat your ghost" inputs correctly, the Function_Screen shows the "Ghost beaten" finish banner.
  - Ensure all tests pass, ask the user if questions arise.
  - _Requirements: 36.1, 36.2, 36.3, 36.4, 36.5_

- [ ] 12. Build the 1978 room end to end
  - [ ] 12.1 Add the 1978 cards and the room card to `src/engine/rules.ts`
    - Add `buggy-1978` and `buggy-no-decrement` to the `RULE_CARDS` key type and add their cards with the exact text from design Data Models.
    - Add `ROOM_1978_CARD` with the exact text of Requirement 35.2.
    - _Requirements: 9.1, 9.8, 9.9, 9.10, 35.2, 35.3_

  - [ ] 12.2 Extend `src/engine/rules.test.ts` for the 1978 text
    - Each 1978 card and `ROOM_1978_CARD` equal the required text.
    - The style check from 2.5 also covers `ROOM_1978_CARD`.
    - _Requirements: 9.8, 9.9, 9.10, 35.2_

  - [ ] 12.3 Create `public/examples/buggy-1978.json` by hand
    - One `"run"` room for `subtract(a, b)` with `line` 1 and the 12 line `code` from design Data Models, the borrow on line 8. Set `codeAnswerOnly` and `startHere` to `true`.
    - Ghosts in this order: `buggy-1978` with `line` 8 and the swap line, then `buggy-no-decrement` with `line` 8 and the add 10 only line. `before` and `after` are line 8 before and after.
    - Hand write three bundles (the real `subtract` and the two ghosts), each setting `globalThis.__room` the same way as every other bundle.
    - Inputs `"[143, 28]"`, `"[52, 17]"`, `"[400, 1]"` and `"[81, 9]"`. Outputs `115`, `35`, `399` and `72`. `buggy-1978` outputs `125`, `45`, `401` and `88`. `buggy-no-decrement` outputs `125`, `45`, `409` and `82`. Write each stored result as the text `encode` from `src/engine/encode.ts` gives for that number.
    - Add no room card field. The pack matches `RoomPack` with no new field.
    - Set the pack `repo` to `"buggy-1978"` and `generatedAt` to the fixed time `"2026-12-04T00:00:00.000Z"`. Set the room `file` to `"subtract.js"`, `id` to `"subtract.js#subtract"`, `name` to `"subtract"`, `params` to `[{ "name": "a", "type": "number" }, { "name": "b", "type": "number" }]`, `returns` to `"number"` and `usedBy` to `0`.
    - _Requirements: 32.1, 32.3, 32.4, 32.5, 32.6, 32.7, 32.9, 33.1, 33.2, 33.3, 33.4, 33.5, 33.7, 34.1, 34.2, 34.3, 34.4, 34.5, 35.4_

  - [ ] 12.4 Extend `tests/rerun.test.ts` for the 1978 pack
    - Confirm from the QuickJS runs that the real function returns `115`, `35`, `399` and `72`, `buggy-1978` returns `125`, `45`, `401` and `88` and `buggy-no-decrement` returns `125`, `45`, `409` and `82` on the four inputs in order.
    - The general rerun from 5.3 now also covers this pack.
    - _Requirements: 17.10_

  - [ ] 12.5 Write the 1978 pack test in `tests/pack-1978.test.ts`
    - Read the pack as data. `subtract` is at most 12 lines of at most 44 characters with the whole borrow on one line.
    - Each ghost's `before` and `after` differ only on the borrow line and applying its splice to `code` changes only that line.
    - `codeAnswerOnly` and `startHere` are `true`, `tier` is `"run"`, the ghost order is `buggy-1978` then `buggy-no-decrement` and the inputs and outputs equal the required arrays.
    - The pack holds no room card field and no field outside the `RoomPack`, `Room` and `Ghost` types.
    - _Requirements: 32.1, 32.4, 32.5, 32.6, 32.9, 33.1, 33.4, 33.5, 34.1, 34.2, 34.3, 34.4, 34.5, 35.4_

  - [ ] 12.6 Show the 1978 skin and the room card on the function screen
    - In `src/player/FunctionScreen.tsx`, a room is the 1978 room when one of its ghosts has the rule id `buggy-1978`. Show it in the 1978 terminal skin: green text `#8be78b` on `#0b0f0b` in the monospace font. Everything else keeps the tokens. Styles go in `src/App.css`.
    - While no ghost is named there, show `ROOM_1978_CARD` in the rule card's place in the right half of the row.
    - The mirror shows one band for each 1978 ghost, on line 8.
    - _Requirements: 32.2, 32.8, 33.6, 35.1, 35.5_

  - [ ]* 12.7 Write 1978 screen tests in `src/player/FunctionScreen.test.tsx`
    - The 1978 room renders with the terminal skin and the room card before a ghost is named.
    - Once `buggy-1978` is named, the mirror shows `Split at line 8` and only `The code's answer`.
    - _Requirements: 26.4, 32.8, 33.6, 35.1, 35.5_

- [ ] 13. Checkpoint: the 1978 room works
  - Run `npm test`, `npx --no-install tsc -b` and `npm run lint`. Fix what fails.
  - Ask the user to run `npm run dev` in their own terminal and check at `/?pack=buggy-1978`:
    - When a student answers `125` for `143 - 28` in the 1978 room, the Function_Screen makes `400 - 1` the next input with the line `Picked to tell apart the wrong ideas that fit your answers so far.` under it.
    - When a student then answers `401` in the 1978 room, the Function_Screen shows the `buggy-1978` ghost and offers only `The code's answer`.
  - Ensure all tests pass, ask the user if questions arise.
  - _Requirements: 36.6, 36.7_

- [ ] 14. Build the answers table
  - [ ]* 14.1 Create `src/player/AnswersTable.tsx` and its styles
    - Title `Your answers so far`. One row per answered input, oldest first and newest last, with the columns `Input`, `You` and `The code`. `Input` shows the argument values without the outer brackets.
    - The `You` cell shows `Right` with the check mark or `Not quite` with the cross mark. Cells use the text font.
    - Once one answer is wrong, add one column per ghost in the room's order, up to four, headed `Wrong idea 1`, `Wrong idea 2` and so on. Show the muted line `Each wrong idea runs as code on your inputs.` under the table.
    - Head the named ghost's column `Your ghost`. A ghost cell shows the result stored with the attempt or `Error` for `null`. A cell that equals the student's answer by `grade` shows the glyph with the screen reader text `matches your answer`. A `null` never matches.
    - A ghost out of play stays dimmed with `Ruled out` under its name.
    - Show up to five rows and scroll inside the table with the newest row in view. Styles go in `src/App.css`.
    - _Requirements: 28.2, 28.3, 28.4, 28.5, 28.6, 28.7, 28.8, 29.1, 29.2, 29.3, 29.4, 29.5, 29.6, 29.7, 29.8, 30.1_

  - [ ]* 14.2 Put the table on the function screen
    - In `src/player/FunctionScreen.tsx`, put the table in the left half of the row under the code, under the result. Show it once the student has one answer.
    - Pass the attempts, the ideas in play and the named ghost.
    - Keep the function screen inside the quality.md Layout windows (1152 by 720, 1440 by 800 and 1920 by 1080) with no page scrolling while the table is open. Never hide overflow or shrink type.
    - _Requirements: 28.1, 30.2_

  - [ ]* 14.3 Write table tests in `src/player/AnswersTable.test.tsx`
    - The columns, the marks, one row per answered input and no row for an unanswered one.
    - Ghost columns appear after one wrong answer, headed `Wrong idea 1` and so on, then `Your ghost` once named. `Error` for `null`. The glyph and `matches your answer` on a match. `Ruled out` for a ghost out of play.
    - At most five rows show, with the newest in view.
    - _Requirements: 28.2, 28.3, 28.4, 28.5, 28.6, 28.7, 29.1, 29.2, 29.3, 29.4, 29.6, 29.7, 29.8, 30.1_

- [ ]* 15. Checkpoint: the answers table works
  - Run `npm test`, `npx --no-install tsc -b` and `npm run lint`. Fix what fails.
  - Ask the user to run `npm run dev` in their own terminal and check:
    - At `/?pack=local-crosscheck`: when a student has answered `[10, 9, 2]` then `[100, 25, 3]` on `topScores`, the Answers_Table shows both rows with the ghost glyph in the `Your ghost` column.
    - At `/?pack=buggy-1978`: when a student has answered `125` in the 1978 room, the Answers_Table shows `Wrong idea 1` and `Wrong idea 2` both matching `125`.
    - When a student has then answered `401` in the 1978 room, the Answers_Table shows only `Wrong idea 1` matching `401` and heads that column `Your ghost`.
  - Ensure all tests pass, ask the user if questions arise.
  - _Requirements: 36.8, 36.9, 36.10_

- [ ] 16. Add the `plus-adds` rule
  - [ ] 16.1 Add the `plus-adds` rule to `tools/ghosts.ts` and its card to `src/engine/rules.ts`
    - Apply at `a + b` where one side is a parameter whose type annotation text is `string`, a string literal or a template literal. Rewrite it to `Number(a) + Number(b)`.
    - Put it at its fixed place in `RULES`, last in the order from design Decision 1.
    - Add `plus-adds` to the `RULE_CARDS` key type and add the `plus-adds` card with the exact text from design Data Models.
    - _Requirements: 7.1, 7.2, 9.1, 9.7, 9.10_

  - [ ] 16.2 Write `plus-adds` tests in `tests/ghosts.test.ts` and `src/engine/rules.test.ts`
    - The fixture text `partySize(adults: string, kids: string) { return adults + kids; }` gets a `plus-adds` ghost.
    - A string literal side and a template literal side match. Two number parameters do not.
    - The card equals the required text.
    - Required, because Requirement 7.3 names the `partySize` test.
    - _Requirements: 7.1, 7.2, 7.3, 9.7_

- [ ] 17. Add the `sort-copy` rule
  - [ ] 17.1 Add the `sort-copy` rule to `tools/ghosts.ts` and its card to `src/engine/rules.ts`
    - Apply at `x.sort(...)` when its result is used as a value and the same `x` is used again later in the function. Rewrite the call to `[...x].sort(...)`.
    - Put it at its fixed place in `RULES`, after `or-precedence`.
    - Add `sort-copy` to the `RULE_CARDS` key type and add the `sort-copy` card with the exact text from design Data Models.
    - _Requirements: 4.1, 4.2, 9.1, 9.4, 9.10_

  - [ ] 17.2 Write `sort-copy` tests in `tests/ghosts.test.ts` and `src/engine/rules.test.ts`
    - A sorted result used as a value with `x` used again later matches. A sort whose result is unused or whose `x` is not used again does not.
    - A function where `sort-numeric` and `sort-copy` both apply lists `sort-numeric` first.
    - The card equals the required text.
    - _Requirements: 4.1, 4.2, 8.4, 9.4_

- [ ] 18. Add the `slice-inclusive` rule
  - [ ] 18.1 Add the `slice-inclusive` rule to `tools/ghosts.ts` and its card to `src/engine/rules.ts`
    - Apply at `s.slice(a, b)` or `s.substring(a, b)` with two arguments.
    - The literal `-1` reduces the call to `s.slice(a)`. Any other negative number literal becomes that argument plus 1. Anything else becomes that argument plus 1, wrapped in parentheses first when it is neither a name nor a number literal.
    - Put it at its fixed place in `RULES`, after `sort-copy`.
    - Add `slice-inclusive` to the `RULE_CARDS` key type and add the `slice-inclusive` card with the exact text from design Data Models.
    - _Requirements: 5.1, 5.2, 5.3, 5.4, 5.5, 9.1, 9.5, 9.10_

  - [ ] 18.2 Write `slice-inclusive` tests in `tests/ghosts.test.ts` and `src/engine/rules.test.ts`
    - `s.slice(0, n)` becomes `s.slice(0, n + 1)`. A positive literal gets `+ 1`. The literal `-1` reduces the call. `-2` gets `+ 1`. An expression such as `i * 2` is wrapped as `(i * 2) + 1`. `substring` follows the same branches. A one argument call does not match.
    - The card equals the required text.
    - _Requirements: 5.1, 5.2, 5.3, 5.4, 5.5, 9.5_

- [ ] 19. Add the `or-keeps-zero` rule
  - [ ] 19.1 Add the `or-keeps-zero` rule to `tools/ghosts.ts` and its card to `src/engine/rules.ts`
    - Apply at `v || fallback`. Rewrite it to `v ?? fallback`.
    - Put it at its fixed place in `RULES`, after `slice-inclusive`.
    - Add `or-keeps-zero` to the `RULE_CARDS` key type and add the `or-keeps-zero` card with the exact text from design Data Models.
    - _Requirements: 6.1, 6.2, 9.1, 9.6, 9.10_

  - [ ] 19.2 Write `or-keeps-zero` tests in `tests/ghosts.test.ts` and `src/engine/rules.test.ts`
    - `v || fallback` becomes `v ?? fallback`. A function with no `||` does not match.
    - `RULES` holds all six rules in the order `sort-numeric`, `or-precedence`, `sort-copy`, `slice-inclusive`, `or-keeps-zero`, `plus-adds`.
    - The card equals the required text. Every card for the eight rule ids is now present.
    - _Requirements: 6.1, 6.2, 8.4, 9.1, 9.6_

- [ ] 20. Final checkpoint: run every check and the acceptance checks
  - Run `npm test`, `npx --no-install tsc -b` and `npm run lint`. Search `src`, `tools`, `tests`, `public/examples` and `examples` for `TODO` and remove any.
  - Run `npm run analyze -- ../crosscheck-demo --out public/examples/local-crosscheck.json` again with all six rules. Check the summary line and that `topScores` still has its `sort-numeric` ghost with at least 2 Witnesses.
  - Ask the user to run `npm run dev` in their own terminal and repeat the in-app checks from tasks 11 and 13.
  - Ensure all tests pass, ask the user if questions arise.
  - _Requirements: 36.1, 36.2, 36.3, 36.4, 36.5, 36.6, 36.7, 36.11, 36.12_

## Notes

- Tasks marked with `*` are optional and can be skipped for a faster first pass. The answers table (14.1, 14.2 and 14.3) and its checkpoint 15 are all optional.
- These test sub-tasks are required and carry no `*`: every property test sub-task (2.2, 4.2, 4.6, 7.3, 7.4, 7.5 and 7.6), the card tests 2.5 and 12.2, the rule tests 2.3, 16.2, 17.2, 18.2 and 19.2, the tool tests 3.4, 4.7 and 5.2, the Rerun_Test 5.3 and 12.4, the 1978 pack test 12.5 and the test infrastructure in 3.2 and 7.2. Requirement 7.3 names 16.2. Requirement 17 names 5.3 and 12.4. Requirement 21 names 7.3, 7.4 and 7.5. tech.md says every module in `src/engine` has tests and the fit has fast-check property tests.
- Each property test runs at least 100 iterations and carries the tag comment `Feature: ghosts-and-mirror, Property {number}: {property text}`.
- `tests/room-arb.ts` holds the synthetic table and room arbitraries for Properties 3 to 7. It sits in `tests/` because the engine guard blocks a fast-check import in a non test engine file.
- The Analyzer tests use the ghosts fixture from 3.2, so the run-and-grade fixture and its counts stay as they are.
- Each task lists the requirements it covers. Checkpoints run `npm test`, `npx --no-install tsc -b` and `npm run lint`.

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1"] },
    { "id": 1, "tasks": ["2.1", "2.4", "3.1", "3.2"] },
    { "id": 2, "tasks": ["2.2", "2.5", "3.3"] },
    { "id": 3, "tasks": ["2.3", "3.4"] },
    { "id": 4, "tasks": ["4.1"] },
    { "id": 5, "tasks": ["4.2", "4.3"] },
    { "id": 6, "tasks": ["4.4"] },
    { "id": 7, "tasks": ["4.5"] },
    { "id": 8, "tasks": ["4.6"] },
    { "id": 9, "tasks": ["4.7", "5.1"] },
    { "id": 10, "tasks": ["5.2", "5.3"] },
    { "id": 11, "tasks": ["6"] },
    { "id": 12, "tasks": ["7.1", "9.1"] },
    { "id": 13, "tasks": ["7.2", "9.2"] },
    { "id": 14, "tasks": ["7.3", "8.1", "9.3"] },
    { "id": 15, "tasks": ["7.4", "8.2"] },
    { "id": 16, "tasks": ["7.5", "10.1"] },
    { "id": 17, "tasks": ["7.6", "10.2"] },
    { "id": 18, "tasks": ["7.7", "10.3"] },
    { "id": 19, "tasks": ["10.4"] },
    { "id": 20, "tasks": ["10.5"] },
    { "id": 21, "tasks": ["11"] },
    { "id": 22, "tasks": ["12.1", "12.3"] },
    { "id": 23, "tasks": ["12.2", "12.4", "12.5", "12.6"] },
    { "id": 24, "tasks": ["12.7"] },
    { "id": 25, "tasks": ["13"] },
    { "id": 26, "tasks": ["14.1"] },
    { "id": 27, "tasks": ["14.2", "14.3"] },
    { "id": 28, "tasks": ["15"] },
    { "id": 29, "tasks": ["16.1"] },
    { "id": 30, "tasks": ["16.2"] },
    { "id": 31, "tasks": ["17.1"] },
    { "id": 32, "tasks": ["17.2"] },
    { "id": 33, "tasks": ["18.1"] },
    { "id": 34, "tasks": ["18.2"] },
    { "id": 35, "tasks": ["19.1"] },
    { "id": 36, "tasks": ["19.2"] },
    { "id": 37, "tasks": ["20"] }
  ]
}
```
