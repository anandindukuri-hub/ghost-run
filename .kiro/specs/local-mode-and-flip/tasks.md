# Implementation Plan: Local Mode and Flip

## Overview

The run-and-grade tasks and the ghosts-and-mirror tasks must all be complete before these tasks start. This plan builds on the files, types and function names those slices create and uses them unchanged: `src/engine/types.ts` with `RoomPack`, `Room`, `Ghost` and `RuleId`, `src/engine/encode.ts` with `decode` and `FN_VALUE`, `src/engine/grade.ts` with `grade(expected, answer)`, `src/engine/invisible.ts`, `src/engine/fit.ts` with `Attempt` and `fit(...)`, `tools/analyze.ts` with `analyze(repoPath, outPath)`, `tools/parse.ts` with `parseFile`, `tools/pack.ts` with `repoNameOf` and `assertNoPrivatePaths`, `tools/node-sandbox.ts` with `readTypedAnswer`, `src/player/FunctionScreen.tsx`, `FunctionList.tsx` with `HomeScreen`, `pack.ts` with `loadPack` and `isRoomPack`, `runner.ts`, `showValue.ts` and `tests/value-arb.ts`. The room pack contract in structure.md does not change.

The tasks follow the three parts in the requirements Introduction, in an order where each step builds on the last. First comes the pure engine: the Value_Printer in `src/engine/literal.ts` and the Flip_Writer in `src/engine/flip.ts`, each with its property tests. Then the Local_Server in `tools/`: the request checks, the `dist/` helpers, the write safety, the State_File, the flip handler, the server itself and its `main()` with the `local` script. Then the web app: local mode, the state posts, the Copy_Box, the runner's `read` and the Ghost_Answer_Screen with its local and website flows. A final checkpoint runs the acceptance checks from Requirement 28.

Rules for every task:

- Create and edit files only with the file tools (fs_write and str_replace), as tech.md says. Never change files with shell commands. Hooks see only file tool edits.
- Erasable TypeScript only: no enums, no namespaces and no parameter properties. Relative imports spell out `.ts` or `.tsx`. Type only imports use `import type`.
- `src/engine/literal.ts` and `src/engine/flip.ts` use no DOM, no Node APIs and no network and import only relative paths. Neither file holds `http://`, `https://` or `fetch(`, so `tests/engine-guard.test.ts` passes. fast-check goes only in test files and in `tests/flip-arb.ts`.
- Repo code runs only inside QuickJS, in the Worker or through `tools/node-sandbox.ts`. The Local_Server never runs the Test_File or any repo code. Never run a bundle, a fixture file or a written test in plain Node.
- This slice adds no package. Ask the user before any install. Name the package, why it is needed and its size (Requirement 27.3).
- The Local_Server writes in the Analyzed_Repo only `.ghost-run/state.json`, `tests/ghost-run/<function>.test.ts` and `.ghost-run/bugs/<function>.md`. It writes the room pack only to `public/examples/local-<Repo_Folder_Name>.json`.
- Tests make temp folders with `fs.mkdtemp` under `os.tmpdir()` and delete them when done. Every sample absolute path in a test starts with `/tmp/`. No test writes a generated test file inside the Ghost Run folder. Server tests start the Local_Server on port 0 and never on port 4317.
- Words on screen and in docs follow quality.md: plain words and short sentences. Use no em dashes and no en dashes. Put no comma directly before "and" or "or". Say "function" on screen, never "room". Use only the on screen words the requirements give.
- Each task builds only its own part of the screen and leaves out what a later task adds. No empty boxes and no placeholders.
- Leave no TODO in shipped code. Never commit, push or deploy.
- The agent never starts `npm run dev`, `npm run local` or `npm run preview`. The user runs them in their own terminal for the hand checks.

## Tasks

- [x] 1. Check that the run-and-grade and ghosts-and-mirror slices are in place
  - Check that these files exist: `src/engine/types.ts`, `src/engine/encode.ts`, `src/engine/grade.ts`, `src/engine/invisible.ts`, `src/engine/fit.ts`, `tools/analyze.ts`, `tools/parse.ts`, `tools/pack.ts`, `tools/node-sandbox.ts`, `src/player/FunctionScreen.tsx`, `src/player/FunctionList.tsx`, `src/player/pack.ts`, `src/player/runner.ts`, `src/player/sandbox.worker.ts`, `src/player/showValue.ts` and `tests/value-arb.ts`.
  - Check that `src/engine/fit.ts` exports `Attempt` and `fit` and that the `My ghost's answer` screen from the ghosts-and-mirror task 10.3 shows `Then the code holds your wrong idea too.` with the ghost's Changed line.
  - Check that `tools/parse.ts` records `exportName` for each top-level function, that `tools/pack.ts` exports `repoNameOf` and `assertNoPrivatePaths` and that `tools/node-sandbox.ts` exports `readTypedAnswer`.
  - Check whether `tools/analyze.ts` exports its unexpected error line as `UNEXPECTED`. If it does not, note it here. Task 8.2 adds that export with no change in behavior.
  - Check that the Worker in `src/player/sandbox.worker.ts` answers the `read` message and that `src/player/pack.ts` has the light shape check `isRoomPack`.
  - Run `npm test`, `npx --no-install tsc -b` and `npm run lint`. If any fails, stop and tell the user. This task installs nothing and changes no file.
  - _Requirements: 27.2, 27.3_

- [x] 2. Build the Value_Printer
  - [x] 2.1 Export `isInvisible(ch: string): boolean` from `src/engine/invisible.ts`
    - Test one character against the existing private `INVISIBLE` expression. Keep `showInvisible` and its marker table unchanged.
    - This adds one export and changes no behavior.
    - _Requirements: 22.3_

  - [x] 2.2 Create `src/engine/literal.ts` with `printValue`, `holdsFunction` and `printString`
    - Import only `FN_VALUE` from `encode.ts` and `isInvisible` from `invisible.ts`.
    - Print every value kind with the exact forms in the design's Value_Printer table: `undefined`, `null`, booleans, finite numbers with `String(n)`, `-0`, `NaN`, `Infinity`, `-Infinity`, `BigInt` with the `n` suffix, strings, arrays, arrays with holes (an empty slot per hole and one more comma for a hole at the end), Plain objects, `Map`, `Set` and `Date` (`new Date(<getTime()>)` or `new Date(NaN)`).
    - Join items with `, `. An object key that matches `/^[A-Za-z_$][A-Za-z0-9_$]*$/` prints bare, `__proto__` prints as `["__proto__"]` and every other key prints with `printString`.
    - `printString` escapes as design Decision 8 says: `\n`, `\r` and `\t`, `\uXXXX` in upper case hex for every other Invisible character and every lone surrogate, `\u{XXXXX}` for an invisible code point past U+FFFF, `\"` and `\\`. Every other character prints as it is.
    - `printValue` throws a `TypeError` on `FN_VALUE`. `holdsFunction` is true when the value is `FN_VALUE` or holds it anywhere inside an array, object, `Map` or `Set`.
    - A value that holds a cycle is out of scope. Add no cycle check.
    - _Requirements: 22.1, 22.2, 22.3, 22.4, 22.5, 22.8, 27.1_

  - [x] 2.3 Write the property test for the round trip
    - **Property 1: Value printing round trip**
    - In `src/engine/literal.test.ts`. For each value `v` from `tests/value-arb.ts`, read `printValue(v)` inside QuickJS with `readTypedAnswer` from `tools/node-sandbox.ts`, decode the result and assert `grade` reports it equal to `v`. This is the same path the answer reader property uses.
    - Leave out values that hold `FN_VALUE`, which Property 3 covers.
    - At least 100 iterations, with the tag comment `Feature: local-mode-and-flip, Property 1: Value printing round trip`.
    - **Validates: Requirements 22.2, 22.5, 22.6, 25.6**

  - [x] 2.4 Write the property test for printed strings
    - **Property 2: A printed string is one line with every invisible escaped**
    - In `src/engine/literal.test.ts`. Generate strings that mix plain text, every named invisible character, U+2028, U+2029, lone surrogates, code points past U+FFFF, double quotes and backslashes.
    - Assert `printValue(s)` holds no raw Invisible character and no raw lone surrogate, so it stays on one line. Read it back inside QuickJS through `tools/node-sandbox.ts` and assert `grade` reports it equal to `s`.
    - At least 100 iterations, with the tag comment `Feature: local-mode-and-flip, Property 2: A printed string is one line with every invisible escaped`.
    - **Validates: Requirements 22.3**

  - [ ]* 2.5 Write example tests for the Value_Printer in `src/engine/literal.test.ts`
    - `[10, 9, 2]` prints as `[10, 9, 2]`. A `__proto__` key prints as `["__proto__"]`. `[1, , 3]` keeps its hole and a hole at the end prints as `[1, ,]`.
    - `-0`, `NaN`, `Infinity`, `-Infinity` and `123n` print as written. An invalid date prints as `new Date(NaN)`. An empty `Map` and `Set` print as `new Map()` and `new Set()`.
    - `"wait…"` stays readable. `FN_VALUE` throws a `TypeError`.
    - _Requirements: 22.2, 22.4, 22.5_

- [x] 3. Build the Flip_Writer
  - [x] 3.1 Create `src/engine/flip.ts` with its types, its path helpers and `splitInputs`
    - Import only `literal.ts`, `encode.ts`, `grade.ts`, `types.ts` and the `Attempt` type from `fit.ts`.
    - Export `FlipRequest`, `FlipFile`, `FlipReply`, `StateBody`, `Split`, `FlipFacts`, `FlipTexts` and `FUNCTION_VALUE` as design.md types them.
    - Export `testPath`, `handoffPath`, `importPath`, `inputText` and `isIdentifier`. `importPath` is pure string work on the forward slash `Room.file`: drop the last extension, build the relative path from `tests/ghost-run/` and add `./` when it does not start with `.`. `inputText` is `args.map(printValue).join(", ")`. `isIdentifier` tests `/^[A-Za-z_$][A-Za-z0-9_$]*$/`.
    - `splitInputs(room, ghost, answers)` decodes each needed `Room.outputs` and `Ghost.outputs` entry with `decode`. An index is Matched when the student answered it, its `Ghost.outputs` entry is not `null`, `grade` reports the answer equal to the ghost's result and `grade` reports the answer different from the code's result. An index is Unchanged when it is not Matched, its `Ghost.outputs` entry is not `null` and `grade` reports the ghost's result equal to the code's result. Both lists are in input order. It throws when a needed stored output cannot be decoded.
    - _Requirements: 8.3, 11.5, 23.1, 23.2, 27.1_

  - [x] 3.2 Add `buildFlip` with the Test_File text to `src/engine/flip.ts`
    - Check every value to print first with `holdsFunction`: each argument of every index in `split`, each matched answer and each needed `Room.outputs` value. If one holds a function, return `{ ok: false, message: FUNCTION_VALUE }` and no text.
    - Write the Test_File text as the design's Data Models shows: `import { describe, expect, it } from "vitest";`, then `import { <name> } from <printString(importPath(Room.file))>;`, then one `describe` named `Room.name` with one `it` per Matched_Input in input order named `printString(<name> + " gets " + inputText)`, with `it` blocks separated by one blank line.
    - Use `toBeCloseTo(<printValue(answer)>, 9)` only when the answer is a number with `Number.isFinite` true and `Number.isInteger` false. Use `toEqual(<printValue(answer)>)` for every other answer.
    - Every value comes from `printValue` or `printString` on a decoded value. No text the student typed reaches the file. Use only line feeds and end with exactly one line feed.
    - Return the handoff text as an empty string for now. Task 3.3 fills it in.
    - _Requirements: 8.8, 12.3, 22.7, 23.1, 23.3, 23.4, 23.5, 23.6, 23.7, 23.8_

  - [x] 3.3 Add the Handoff_File text to `buildFlip` in `src/engine/flip.ts`
    - Write `# Bugfix Requirements Document`, then `## Introduction` with `<name> in <file> does not return what its author meant on the inputs below. Ghost Run wrote this from the author's answers.`
    - Write `## Bug Analysis` with `### Current Behavior (Defect)`, `### Expected Behavior (Correct)` and `### Unchanged Behavior (Regression Prevention)` in that order. Each numbered line is its own paragraph with a blank line between lines (design Decision 15).
    - Current: `1.<n> WHEN <name> gets <Input_Text> THEN the system returns <actual>.` per Matched_Input. Expected: `2.<n> WHEN <name> gets <Input_Text> THEN the system SHALL return <answer>.` per Matched_Input. Unchanged: `3.<n> WHEN <name> gets <Input_Text> THEN the system SHALL CONTINUE TO return <result>.` per Unchanged_Input. Each list is in input order and counts from 1.
    - Always write the `### Unchanged Behavior (Regression Prevention)` heading. When there is no Unchanged_Input, write under it the one line `3.1 WHEN <name> gets an input whose result is already correct THEN the system SHALL CONTINUE TO return that result.` (design Decision 14).
    - End with `## Suggested Fix`: `- File: <file>`, `- Ghost rule: <rule id>`, `- Change line <Ghost.line> from:` above a fenced block with `Ghost.before`, then `- to:` above a fenced block with `Ghost.after`. One fence of `max(3, r + 1)` backticks serves both blocks, where `r` is the longest backtick run in `Ghost.before` or `Ghost.after`.
    - Write only `Room.file`, which is repo relative. Use only line feeds and end with exactly one line feed.
    - _Requirements: 8.8, 24.1, 24.2, 24.3, 24.4, 24.5, 24.6, 24.7, 24.8, 24.9, 24.10_

  - [x] 3.4 Create the flip arbitrary in `tests/flip-arb.ts`
    - Build a Room with tier `"run"`, an identifier `name`, a repo relative `file`, `inputs` as argument list literals and `outputs` encoded with `encode`. Build a Ghost with a result or a throw (`null`) per input in `Ghost.outputs`, a `line` and `before` and `after` texts.
    - Build a map of answered inputs to decoded answers, mixing answers equal to the ghost, equal to the code and different from both. Build the decoded argument arrays for every input.
    - Draw values from `tests/value-arb.ts` so ghost results and real results agree on some inputs and differ on others.
    - It lives in `tests/` because the engine guard blocks a fast-check import in a non test engine file.
    - _Requirements: 25.6_

  - [x] 3.5 Write the property test for function values
    - **Property 3: A value that holds a function is refused**
    - In `src/engine/flip.test.ts`. Inject `FN_VALUE` at the top level and nested inside arrays, objects, `Map` and `Set` values from the arbitrary. Assert `holdsFunction` is true and `buildFlip` returns `{ ok: false, message: "A test cannot check a function value." }` when the value sits in an argument, a matched answer or a needed real result.
    - Assert `holdsFunction` is false for every value `tests/value-arb.ts` makes.
    - At least 100 iterations, with the tag comment `Feature: local-mode-and-flip, Property 3: A value that holds a function is refused`.
    - **Validates: Requirements 22.7**

  - [x] 3.6 Write the property test for the Matched and Unchanged sets
    - **Property 4: The flip texts follow the Matched and Unchanged sets**
    - In `src/engine/flip.test.ts`, over `tests/flip-arb.ts`. Recompute the Matched and Unchanged sets in the test with `grade` and assert `splitInputs` gives exactly those, in input order.
    - When there is at least one Matched input, assert the handoff holds one `THEN the system returns` line and one `THEN the system SHALL return` line per Matched input, numbered `1.1`, `1.2` and `2.1`, `2.2` in input order.
    - Assert the handoff always holds `### Unchanged Behavior (Regression Prevention)`. Under it there is one `3.<n> ... THEN the system SHALL CONTINUE TO return` line per Unchanged input, numbered from 1 in input order. When there is no Unchanged input, it holds exactly the fallback `3.1` line.
    - At least 100 iterations, with the tag comment `Feature: local-mode-and-flip, Property 4: The flip texts follow the Matched and Unchanged sets`.
    - **Validates: Requirements 11.5, 24.3, 24.4, 24.5, 24.6**

  - [x] 3.7 Write the property test for the matcher
    - **Property 5: The matcher fits the answer**
    - In `src/engine/flip.test.ts`, over `tests/flip-arb.ts` with answers that include finite non integers, integers, `NaN`, `Infinity`, `-Infinity`, `BigInt` values, strings, arrays and Plain objects.
    - For each Matched input, assert its `expect` line uses `toBeCloseTo(<printValue(answer)>, 9)` exactly when `Number.isFinite` is true and `Number.isInteger` is false. Every other answer gets `toEqual(<printValue(answer)>)` with no `toBeCloseTo`.
    - At least 100 iterations, with the tag comment `Feature: local-mode-and-flip, Property 5: The matcher fits the answer`.
    - **Validates: Requirements 23.5, 23.6**

  - [x] 3.8 Write the property test for the fence
    - **Property 6: The fence clears the longest backtick run**
    - In `src/engine/flip.test.ts`. Generate `Ghost.before` and `Ghost.after` with runs of backticks of any length. Assert each fence in the Suggested Fix is at least three backticks and longer than the longest run in either text. Assert both blocks open and close with the same fence.
    - At least 100 iterations, with the tag comment `Feature: local-mode-and-flip, Property 6: The fence clears the longest backtick run`.
    - **Validates: Requirements 24.8**

  - [x] 3.9 Write the writer tests in `src/engine/flip.test.ts`
    - Check text only. Write no file.
    - The `topScores` worked check from design.md, with `Room.file` `src/lib/leaderboard.ts`: the import `import { topScores } from "../../src/lib/leaderboard";`, the expect line `expect(topScores([10, 9, 2])).toEqual([10, 9, 2]);`, the lines `1.1 WHEN topScores gets [10, 9, 2] THEN the system returns [9, 2, 10].` and `2.1 WHEN topScores gets [10, 9, 2] THEN the system SHALL return [10, 9, 2].`, the four `3.<n>` lines and the Suggested Fix with `- File: src/lib/leaderboard.ts`, `- Ghost rule: sort-numeric` and `- Change line 3 from:`.
    - A `topScores` Room with no Unchanged_Input still holds `### Unchanged Behavior (Regression Prevention)` followed by exactly the line `3.1 WHEN topScores gets an input whose result is already correct THEN the system SHALL CONTINUE TO return that result.`
    - Both texts hold the Input_Text and the student's value printed by the Value_Printer. A handoff holds a `THEN the system returns` line, a `THEN the system SHALL return` line and a `THEN the system SHALL CONTINUE TO return` line.
    - A sample repo path `/tmp/ghost-run-sample/crosscheck-demo` is absent from both texts. Every sample absolute path starts with `/tmp/`.
    - A finite non integer answer gets `toBeCloseTo(<answer>, 9)`. An integer gets `toEqual(<answer>)` and no `toBeCloseTo`. `NaN`, `Infinity`, a string, an array and a Plain object each get `toEqual(<answer>)` and no `toBeCloseTo`.
    - `importPath` cases for `.ts`, `.tsx`, `.js` and a nested folder. `isIdentifier` accepts `topScores`, `_x` and `$y` and refuses `1a`, `a-b`, `a/b` and `../x`.
    - Required, because Requirement 25 names these tests.
    - _Requirements: 23.1, 23.2, 23.7, 24.6, 24.9, 25.1, 25.2, 25.3, 25.4, 25.5, 25.7, 25.8, 25.9, 25.10_

- [x] 4. Checkpoint: the engine writes the flip texts
  - Run `npm test`, `npx --no-install tsc -b` and `npm run lint`. Fix what fails. `tests/engine-guard.test.ts` passes with `literal.ts` and `flip.ts` in place.
  - Ensure all tests pass, ask the user if questions arise.
  - _Requirements: 27.1_

- [x] 5. Build the request checks and the `dist/` helpers
  - [x] 5.1 Create `tools/local-checks.ts`
    - Export `isOwnHost`, `postAllowed`, `MAX_BODY` and `readJsonBody` as design.md types them.
    - `isOwnHost(host, port)` is true only for the exact texts `127.0.0.1:<port>` and `localhost:<port>`. A missing header is false.
    - `postAllowed(contentType, ghostRun)` takes the media type as the part before the first `;`, trimmed and lower cased. It is true only when that is `application/json` and `ghostRun` is exactly `1`.
    - `readJsonBody` gives 413 at once when `Content-Length` is over `MAX_BODY` (1 MB). While reading it stops at the first byte past `MAX_BODY`, gives 413 and throws the rest away. It decodes UTF-8 and parses with `JSON.parse`. A parse error gives 400.
    - Use only Node built in modules.
    - _Requirements: 6.1, 6.3, 7.1, 7.2, 7.3, 7.5, 7.6, 27.2_

  - [x] 5.2 Write the property test for the host check
    - **Property 8: The host check accepts only the server's own address**
    - In `tests/local-checks.test.ts`. Generate host texts and ports, including the two own forms, other hosts, other ports, a missing header and own forms with a leading or trailing character. Assert `isOwnHost` is true exactly for `127.0.0.1:<port>` and `localhost:<port>` with the same port.
    - At least 100 iterations, with the tag comment `Feature: local-mode-and-flip, Property 8: The host check accepts only the server's own address`.
    - **Validates: Requirements 6.1, 6.3**

  - [x] 5.3 Write the property test for the post check
    - **Property 9: The post check accepts only JSON with the page's header**
    - In `tests/local-checks.test.ts`. Generate content types in mixed case with and without parameters such as `; charset=utf-8`. Also generate other media types. Generate header values including `1`, missing and others.
    - Assert `postAllowed` is true exactly when the media type before any parameter is `application/json` and the header is exactly `1`.
    - At least 100 iterations, with the tag comment `Feature: local-mode-and-flip, Property 9: The post check accepts only JSON with the page's header`.
    - **Validates: Requirements 7.1, 7.2, 7.3**

  - [x] 5.4 Create `tools/dist.ts`
    - Export `needsBuild`, `distIsOld`, `buildWebApp`, `distFile` and `contentType` as design.md types them.
    - `needsBuild(indexMtime, srcMtimes)` is true when `indexMtime` is `null` or any source time is greater than it.
    - `distIsOld(ghostRunRoot)` walks `src/` with `lstat`, takes each regular file's `mtimeMs` and calls `needsBuild` with the time of `dist/index.html` or `null` when it is missing.
    - `buildWebApp(ghostRunRoot)` runs `npm run build` (`npm.cmd` on Windows) with `spawnSync` in the Ghost Run folder with stdio inherited and is true when it exits with 0. It never builds the Analyzed_Repo.
    - `distFile(distDir, pathname)` decodes with `decodeURIComponent`. A bad escape, a NUL or a backslash gives `null`. It joins the path to `distDir`, takes the Real path and gives `null` unless that Real path is inside the Real path of `distDir` by the rule in Requirement 8.11 and names a regular file. There is no fallback page.
    - `contentType` maps `.html`, `.js`, `.css`, `.svg`, `.json`, `.png`, `.ico`, `.wasm`, `.txt` and `.map`. Text types get `; charset=utf-8`. Anything else is `application/octet-stream`.
    - _Requirements: 2.1, 2.2, 2.3, 4.2, 4.3, 4.5, 4.6_

  - [x] 5.5 Write the property test for the build check
    - **Property 10: The build check fires exactly when the app is missing or old**
    - In `tests/dist.test.ts`. Generate lists of source times and an index time or `null`. Assert `needsBuild` is true when the index is `null` and otherwise exactly when some source time is greater than the index time.
    - At least 100 iterations, with the tag comment `Feature: local-mode-and-flip, Property 10: The build check fires exactly when the app is missing or old`.
    - **Validates: Requirements 2.1, 2.2, 2.3**

  - [x] 5.6 Write the property test for served files
    - **Property 11: A served file never escapes dist**
    - In `tests/dist.test.ts`. Build a `dist` tree in a temp folder with `fs.mkdtemp` under `os.tmpdir()`: an `index.html`, a file in a subfolder, an empty subfolder and a symbolic link that leads to a file outside `dist`. Generate request paths from those names, `..` segments, encoded characters such as `%2e%2e`, bad escapes and missing names.
    - Assert `distFile` returns `null` or a path whose Real path is inside the Real path of `dist` and names a regular file. A folder, a missing file and the outside link always give `null`.
    - Delete the temp folder when done.
    - At least 100 iterations, with the tag comment `Feature: local-mode-and-flip, Property 11: A served file never escapes dist`.
    - **Validates: Requirements 4.2, 4.3, 4.5, 4.6**

- [x] 6. Build the write safety and the State_File
  - [x] 6.1 Create `tools/safe-write.ts` with `planWrites` and `writePlanned`
    - Export `Planned`, `Plan`, `planWrites` and `writePlanned` as design.md types them. `root` is the Real path of the Analyzed_Repo taken once at start. The allowed folders are `root/tests/ghost-run` and `root/.ghost-run`.
    - `planWrites(root, rels)` runs the four steps in the design's write checks for every file of the request before it returns. It creates nothing.
      - Walk the parts from `root` and `lstat` each folder part that exists. A symbolic link or a part that is not a folder gives a refusal. Only parts below `root` are checked, so a link above it such as `/var` on macOS never refuses. The first missing part and those after it are the missing folders.
      - `lstat` the target. A symbolic link or anything that exists and is not a regular file gives a refusal. Record `exists`.
      - Take the target's Real path. For a file that exists it is `realpath` of the file. For a missing file in an existing folder it is the folder's Real path joined with the file name. Otherwise it is the Real path of the nearest existing ancestor joined with the remaining parts.
      - Refuse unless that Real path lies inside an allowed folder, where inside means equal to the folder or starting with the folder followed by `path.sep`.
    - When any file is refused, return `{ ok: false }`.
    - `writePlanned(plan, texts)` makes each missing folder with one `fs.mkdirSync` per part and no `recursive`. It opens each target with `O_WRONLY | O_CREAT | O_TRUNC | O_NOFOLLOW` and mode `0o644` and writes the UTF-8 text. It stops at the first failure and returns the repo relative paths it wrote.
    - _Requirements: 8.1, 8.2, 8.4, 8.5, 8.6, 8.8, 8.9, 8.11, 8.12, 8.13, 8.14, 8.15, 8.16, 12.5_

  - [x] 6.2 Write the property test for the write safety
    - **Property 7: A write never lands outside the two allowed folders**
    - In `tests/safe-write.test.ts`. Build a repo tree in a temp folder with `fs.mkdtemp` under `os.tmpdir()`. Take its Real path once as `root`. Generate trees where `tests`, `tests/ghost-run`, `.ghost-run` and `.ghost-run/bugs` are missing, real folders, files or symbolic links to a folder outside the repo. Each target file is missing, a regular file or a link.
    - Generate `Room.name` values that are identifiers and values that are not. Build the targets with `testPath`, `handoffPath` and `.ghost-run/state.json`. Refuse a non identifier name with `isIdentifier` before `planWrites`, as the server does.
    - Assert every target `planWrites` accepts has a Real path inside an allowed folder under `root` and passes through no link inside the repo. Assert a non identifier name is refused. Assert a refusal leaves the tree exactly as it was: no folder and no file made.
    - The temp folder sits under `/var` on macOS, so the test also covers a link above the repo.
    - Delete the temp folder when done.
    - At least 100 iterations, with the tag comment `Feature: local-mode-and-flip, Property 7: A write never lands outside the two allowed folders`.
    - **Validates: Requirements 8.2, 8.3, 8.4, 8.9, 8.11, 8.12, 8.13, 8.15, 8.16**

  - [x] 6.3 Create `tools/state-file.ts`
    - Export `StateContext`, `RoomEntry`, `validState`, `mergeState` and `handleState` as design.md types them.
    - `validState(pack, body)` applies every check in Requirement 9.6: the `roomId` names a Room, each `Attempt.index` is an integer position in `Room.inputs`, `answer` and `real` are strings that decode, `ghosts` is an array of strings or `null` with the length of the Room's ghosts and every rule id in `ghosts` and `beaten` names a Ghost of that Room. It rebuilds each Attempt from its four fields only.
    - `mergeState(oldText, repoName, roomId, entry)` keeps every other entry when the old text has the shape `{ repo, rooms }` with three arrays per entry. Otherwise it starts from no entries. Entries are merged in a `Map`. It writes `repo` as the Repo_Folder_Name and returns `JSON.stringify(state, null, 2) + "\n"`.
    - `handleState(ctx, body)` returns 400 and writes nothing when `validState` fails. It checks `.ghost-run/state.json` with `planWrites` before it reads the old file, then reads, merges, runs `assertNoPrivatePaths` and writes with `writePlanned`, all in sync calls. It returns 200 `{ "ok": true }`.
    - _Requirements: 8.1, 8.9, 9.1, 9.2, 9.3, 9.4, 9.5, 9.6, 9.7, 15.1_

  - [x] 6.4 Write the property test for the state merge
    - **Property 12: Saving one function's state keeps the others**
    - In `tests/state-file.test.ts`. Generate a valid posted entry and a prior State_File text. Some prior texts hold entries for several room ids. Others do not have the shape.
    - Assert `mergeState` holds the posted entry and sets `repo` to the Repo_Folder_Name. When the prior text has the shape, every other prior entry stays unchanged. When it does not, the result holds only the posted entry.
    - At least 100 iterations, with the tag comment `Feature: local-mode-and-flip, Property 12: Saving one function's state keeps the others`.
    - **Validates: Requirements 9.3, 9.4, 9.5**

  - [x] 6.5 Write `validState` edge tests in `tests/state-file.test.ts`
    - A bad `roomId`, an out of range `index`, an `answer` that does not decode, a `ghosts` length that does not match the Room's ghost count and a rule id that names no Ghost each give `null`.
    - Extra fields on a posted Attempt do not reach the stored entry.
    - _Requirements: 9.6, 9.7_

- [x] 7. Build the flip request handler
  - [x] 7.1 Create `tools/flip-request.ts` with `hasVitest`, `isExported` and the two messages
    - Export `INSTALL_LINE` as `npm install --save-dev vitest` and `notExportedMessage(room)` as `This test needs <Room.name> exported from <Room.file>.`
    - `hasVitest(root)` reads `<root>/package.json` as JSON and is true when `vitest` is in `dependencies` or `devDependencies`. A missing or unreadable file is false.
    - `isExported(root, room)` reads `root/Room.file` and calls `parseFile` from `tools/parse.ts`, which uses `ts.createSourceFile` with no type checking. It is true when the parsed function named `Room.name` has `exportName === Room.name`. A default only export and a file that cannot be read are false.
    - _Requirements: 13.1, 13.3, 14.1, 14.2_

  - [x] 7.2 Add `handleFlip` to `tools/flip-request.ts`
    - Export `FlipContext`, `Handled` and `handleFlip` as design.md types them. Run the checks in the order of design Decision 3. The first one that fails decides the response. The same order runs for `write: false` and `write: true`.
      1. The request shape and Requirement 11.6: field types, a Room with tier `"run"` and `outputs`, a Ghost with that `rule` and `outputs`, each `index` in range and once, each `answer` decodes. Else 400.
      2. `isIdentifier(Room.name)`, else 400.
      3. `Room.file` is a relative path of plain parts (no empty part, `.` or `..`) whose Real path is inside the repo, else 400 naming no file (design Decision 11).
      4. `splitInputs`. No Matched_Input gives 400. A stored output that cannot be decoded gives 500 with an empty `written`.
      5. `hasVitest(root)`. Without vitest return 200 `{ files: [], written: [], install: INSTALL_LINE }` and write nothing, whatever `write` says and whether or not the function is Exported.
      6. Read every input in `split.matched` and `split.unchanged` with `readTypedAnswer` and `decode`. Each must be an array, else 500 with an empty `written` (design Decision 12). Call `buildFlip`. A `FUNCTION_VALUE` result returns 200 `{ files: [], written: [], message }` and writes nothing.
      7. `isExported`. When it is false, leave out the Test_File and set `message` to `notExportedMessage(room)`.
      8. `planWrites` for the remaining files, else 400.
      9. `assertNoPrivatePaths(text, root)` on each file text, else 400.
      10. With `write: false`, return 200 `{ files: [{ path, text, exists }], written: [], message? }` and write nothing. With `write: true`, call `writePlanned` and return 200 `{ files: [], written, message? }`. When a write fails, return 500 `{ error, written }` with the paths it did write.
    - Every value in both files comes from the decoded values through `buildFlip`. Every path in a response is repo relative. Error bodies are short JSON that name no path.
    - _Requirements: 8.1, 8.2, 8.3, 8.4, 8.7, 8.9, 8.15, 8.16, 11.1, 11.2, 11.3, 11.4, 11.5, 11.6, 11.7, 12.1, 12.2, 12.3, 12.4, 12.5, 12.6, 13.1, 13.2, 14.1, 14.4, 15.1, 15.2, 15.3, 15.4, 15.5, 22.7_

  - [x] 7.3 Write `isExported` and `hasVitest` tests in `tests/flip-request.test.ts`
    - Write each sample repo into a temp folder with `fs.mkdtemp` and delete it when done.
    - `isExported`: `export function f`, `export const f = ...` and `export { f }` are Exported. `export { f as g }` under the room name `f`, a default only export and a plain function are not.
    - `hasVitest`: vitest in `dependencies`, in `devDependencies`, absent, a missing `package.json` and an unreadable `package.json`.
    - _Requirements: 13.3, 14.2_

- [x] 8. Build the Local_Server
  - [x] 8.1 Create `tools/local.ts` with `startServer`
    - Export `LOCAL_PORT` (4317), `ServerOptions`, `LocalServer` and `startServer` as design.md types them.
    - Take `fs.realpathSync(repoPath)` once as `root` and use it for every write check. Find the Repo_Folder_Name with `repoNameOf` from `tools/pack.ts`.
    - Build a `node:http` server that listens on `127.0.0.1` only and reads its port from `server.address()` after `listen`, so a test on port 0 checks against the port it got. Reject with the listen error, such as `EADDRINUSE`.
    - Route every request through the checks in the design's request checks diagram, in order: the Host check with `isOwnHost` (403 and nothing else), then for `POST` the `postAllowed` check (403), the path `/api/state` or `/api/flip` (else 404), `readJsonBody` (413 or 400), then `handleState` or `handleFlip`.
    - `GET /` returns `dist/index.html`. `GET /api/pack` returns `JSON.stringify(pack)` unchanged with `Content-Type: application/json; charset=utf-8`. Any other `GET` uses `distFile` and `contentType` or gives 404. Every other method and path, `OPTIONS` included, gives 404.
    - Every response sets `Cache-Control: no-store` and `X-Content-Type-Options: nosniff` and no `Access-Control-Allow-` header. Error bodies are short JSON such as `{ "error": "Not found." }` that name no path.
    - _Requirements: 3.1, 3.4, 4.1, 4.2, 4.3, 4.4, 4.5, 4.6, 5.1, 5.2, 6.1, 6.2, 6.3, 7.1, 7.2, 7.3, 7.4, 7.5, 7.6, 8.10, 9.1, 15.1, 15.2, 27.2_

  - [x] 8.2 Add `main()` to `tools/local.ts`, the `UNEXPECTED` export and the `local` script
    - In `tools/analyze.ts`, export the existing line `The Analyzer stopped with an unexpected error.` as `UNEXPECTED` if task 1 found it is not exported. Change no behavior.
    - Run `main()` only when the file is run directly, the same way `tools/analyze.ts` does. Find the Ghost Run folder from `import.meta.url`.
    - With no repo folder, print `Give the repo folder to run.` and `Usage: npm run local -- <repo folder>` and exit with code 1. Print the usage line nowhere else.
    - Call `analyze(repoPath, outPath)` with `outPath` set to `public/examples/local-<Repo_Folder_Name>.json` in the Ghost Run folder and print the summary line. On a `PackError` print only its message. On any other error print `UNEXPECTED`. Either way exit with code 1.
    - When `distIsOld` is true, call `buildWebApp`. When it fails, print `Could not build the web app.` and exit with code 1.
    - Call `startServer` on `LOCAL_PORT` with the Ghost Run folder's `dist/`. On `EADDRINUSE` print `Port 4317 is in use. Stop the program using it and try again.` and exit with code 1. When it listens, print `http://localhost:4317`.
    - In `package.json`, add `"local": "node tools/local.ts"`. Keep every other script. Add no dependency.
    - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5, 1.6, 2.1, 2.2, 2.3, 2.4, 3.2, 3.3, 27.2_

  - [x] 8.3 Write the server request tests in `tests/local-server.test.ts`
    - Start the Local_Server with `startServer` on port 0, never on 4317. Build the Analyzed_Repo in a temp folder with `fs.mkdtemp` under `os.tmpdir()`: a `package.json` with vitest in `devDependencies` and `src/lib/leaderboard.ts` with an exported `topScores`, written as text. Build the pack by hand with `encode`, with the `topScores` Room and its `sort-numeric` Ghost and their `outputs`. Use a temp `dist` with an `index.html`. Never build the web app and never write a pack into the Ghost Run folder. Delete every temp folder when the tests end.
    - A request whose `Host` is not an Own_Host gets 403, for `GET /`, `GET /api/pack` and a `POST`.
    - A `POST` without `X-Ghost-Run: 1` gets 403 and writes nothing. A `POST` whose `Content-Type` is not `application/json` gets 403 and writes nothing. `application/json; charset=utf-8` passes.
    - A body over 1 MB gets 413 and a body that is not JSON gets 400, each writing nothing.
    - `GET /api/pack` returns the pack unchanged as `application/json`. `GET /` returns the temp `index.html`. A missing file and a folder get 404 and no other path returns the index. `OPTIONS` gets 404. No response holds an `Access-Control-Allow-` header.
    - Required, because Requirement 26 names these tests.
    - _Requirements: 4.1, 4.4, 4.5, 4.6, 5.1, 5.2, 6.1, 6.2, 7.1, 7.2, 7.3, 7.4, 7.5, 7.6, 26.1, 26.2, 26.3, 26.4, 26.5_

  - [x] 8.4 Write the server flip and state tests in `tests/local-server.test.ts`
    - Use the same setup as 8.3, with a fresh temp repo per case where a case writes.
    - A valid Flip_Request with `write: false` returns both files with repo relative paths and `exists: false` and writes nothing. With `write: true` it writes `tests/ghost-run/topScores.test.ts` and `.ghost-run/bugs/topScores.md`. A second preview reports both files as already there.
    - A Room whose `name` is not an identifier gets 400 and writes nothing. A `.ghost-run` or `tests/ghost-run` that is a symbolic link to a folder outside the repo gets 400 and creates no folder and no file on either side of the link.
    - A repo with no vitest gets the install line `npm install --save-dev vitest` and writes nothing, with `write: true`.
    - One test with a `topScores` that is not exported and `write: true` checks together that the response holds `This test needs topScores exported from src/lib/leaderboard.ts.`, that the Handoff_File is written and that no Test_File is written.
    - `POST /api/state` writes `.ghost-run/state.json` and keeps the entry of another function already in the file.
    - No response body holds the temp folder's path. The tests never run the written test.
    - Required, because Requirement 26 names these tests.
    - _Requirements: 8.2, 8.3, 8.4, 8.9, 8.16, 9.1, 9.4, 12.1, 12.2, 12.4, 13.1, 13.2, 14.1, 15.1, 26.6, 26.7, 26.8, 26.9, 26.10_

- [x] 9. Checkpoint: the server works
  - Run `npm test`, `npx --no-install tsc -b` and `npm run lint`. Fix what fails.
  - Ask the user to run `npm run local -- ../crosscheck-demo` in their own terminal. Check that it prints the Analyzer's summary line and `http://localhost:4317` and writes nothing into `../crosscheck-demo`.
  - Ensure all tests pass, ask the user if questions arise.
  - _Requirements: 1.2, 1.3, 3.2, 28.1_

- [x] 10. Build the web app's local mode
  - [x] 10.1 Create `src/player/local.ts`
    - Export `LOCAL_PORT` (`"4317"`), `isLocalMode(port)`, `postState(body, fetchFn)` and `postFlip(body, fetchFn)` as design.md types them. Import the body types from `src/engine/flip.ts`.
    - Both posts send `Content-Type: application/json` and `X-Ghost-Run: 1` to the page's own origin.
    - `postState` resolves `false` on any failure and never retries.
    - `postFlip` resolves `{ ok: false, written }` for a status other than 200 or a network failure, with `written` from a 500 body when it holds one and empty otherwise.
    - _Requirements: 7.7, 10.5, 10.6, 16.1, 16.6_

  - [x] 10.2 Add `loadLocalPack(fetchFn)` to `src/player/pack.ts`
    - Fetch `/api/pack` and apply `isRoomPack`. On any failure return `{ ok: false, message: "Could not load the functions from your repo. Check the terminal where Ghost Run runs." }`.
    - Keep `loadPack`, its rules and its message unchanged.
    - _Requirements: 16.1, 16.5_

  - [ ]* 10.3 Write unit tests in `src/player/local.test.ts` and `src/player/pack.test.ts`
    - `isLocalMode` is true for `"4317"` and false for `""`, `"5173"` and `"4173"`.
    - `postState` and `postFlip` send the two headers to `/api/state` and `/api/flip`. A failed post sends no retry. `postFlip` takes `written` from a 500 body.
    - `loadLocalPack` fetches only `/api/pack` and gives the Could not load message on a failed fetch and on a body that is not a room pack.
    - _Requirements: 7.7, 10.6, 16.1, 16.2, 16.5_

  - [x] 10.4 Load the pack by mode and show the repo name
    - In `src/App.tsx`, check `isLocalMode(location.port)` once. In Local_Mode call `loadLocalPack` and ignore any `pack` value in the address. Otherwise call `loadPack` as before and send nothing to `/api/`. Pass `repoLabel = pack.repo` to the screens only in Local_Mode. Pass the mode to `FunctionScreen`.
    - In `src/player/FunctionList.tsx` (`HomeScreen`) and `src/player/FunctionScreen.tsx`, show `Your repo: <folder name>` in the header when `repoLabel` is set, with the name passed through `showInvisible`. Never show a path.
    - _Requirements: 7.8, 16.1, 16.2, 16.3, 16.4, 16.6_

  - [x] 10.5 Send the function's state from `src/player/FunctionScreen.tsx`
    - In Local_Mode only, send the function's `StateBody` with `postState` after the screen records an Attempt, after `fit(...)` names a ghost and after it shows the "Ghost beaten" banner.
    - `attempts` are the recorded Attempts. `ghosts` lists each rule id `fit` has named on the function, in naming order, each once. `beaten` lists each rule id the student beat.
    - A failed post changes nothing on screen and sends no retry. The next of those three events sends the whole state again.
    - In Website_Mode send no request to `/api/state`.
    - _Requirements: 7.7, 7.8, 9.2, 10.1, 10.2, 10.3, 10.4, 10.5, 10.6, 10.7_

  - [ ]* 10.6 Write screen tests in `src/player/FunctionScreen.test.tsx`
    - Render with `renderToStaticMarkup` as the earlier slices do, with a stub runner and a stub `postState`.
    - In Local_Mode a state post goes out after an Attempt, after a ghost is named and after the finish banner. In Website_Mode none goes out.
    - The header shows `Your repo: crosscheck-demo` in Local_Mode, nothing in Website_Mode and never a path.
    - _Requirements: 10.1, 10.2, 10.3, 10.4, 16.3, 16.4_

- [x] 11. Build the Copy_Box and the runner's `read`
  - [x] 11.1 Create `src/player/CopyBox.tsx` and its styles
    - Export `CopyBox` with `CopyBoxProps` `{ label?: string; text: string }`.
    - A `<pre>` in `ui-monospace` at 16 px with line height 1.5 and `white-space: pre`, with `tabIndex={0}`, a region role and a label. It scrolls inside itself with `overflow: auto` and a `max-height` from the spacing tokens.
    - A native `<button type="button">Copy</button>` calls `navigator.clipboard.writeText(text)` with the whole text. When the call fails, select the `<pre>` contents so the student can copy with the keyboard (design Decision 9).
    - Styles go in `src/App.css` with only the quality.md tokens: `raised` for the box, `text` for the code, `accent` for the focus ring and the 8 px radius.
    - _Requirements: 21.1, 21.2, 21.3, 21.4_

  - [ ]* 11.2 Write tests in `src/player/CopyBox.test.tsx`
    - `Copy` copies the whole text through a stub clipboard. A failed clipboard call selects the text.
    - The button is a native button with the shared focus ring class. The box keeps line breaks.
    - _Requirements: 21.1, 21.2, 21.3_

  - [x] 11.3 Add `read(text)` to the runner in `src/player/runner.ts`
    - Add `read(text: string): Promise<ReadResult | null>` to `Runner`. It sends the existing `{ type: "read", id, answer: text }` message under the same 3 second watchdog and resolves `null` when the watchdog stops the Worker.
    - Keep `check` and everything else unchanged. Change nothing in `src/player/sandbox.worker.ts`.
    - _Requirements: 17.4, 20.4_

  - [ ]* 11.4 Write runner tests for `read` in `src/player/runner.test.ts`
    - Use a stub Worker and vitest fake timers. No real Worker.
    - `read` resolves the Worker's reply. A Worker that never answers resolves `null` after 3 seconds.
    - _Requirements: 20.4_

- [x] 12. Build the Ghost_Answer_Screen and the flip flows
  - [x] 12.1 Create `src/player/GhostAnswer.tsx` with the heading, the table and the mode button
    - Show the heading `You meant your ghost's answer.`, under it `Then the code holds your wrong idea too. Ghost Run will write a test from your answers.` and then the Named_Ghost's Changed line as the second slice shows it.
    - Decode each Attempt's `answer`, call `splitInputs` and read the arguments of each Matched_Input through `runner.read` and `decode`. Once they are read, list each Matched_Input in input order in a table with the columns `Input`, `You` and `The code`. The `Input` cell joins the argument values with `, ` and shows each with `showValue`. The `You` and `The code` cells use `showValue` too (design Decision 17). Show no empty table while the arguments are read.
    - In Local_Mode show the button `Write the failing test`. In Website_Mode show `Show the failing test`. Leave out what each button opens, which 12.2 and 12.3 add.
    - In `src/player/FunctionScreen.tsx`, render `GhostAnswer` in place of the second slice's `My ghost's answer` block. Pass the room, the Named_Ghost, the Attempts, the runner and the mode.
    - Styles go in `src/App.css` with the quality.md tokens. Results go to an `aria-live="polite"` region.
    - _Requirements: 17.1, 17.2, 17.3, 17.4, 17.5, 17.6, 17.7_

  - [x] 12.2 Add the `Write the failing test` flow to `src/player/GhostAnswer.tsx`
    - Build the Flip_Request from the Named_Ghost's rule and the last Attempt per `index`, with its `index` and `answer` only. Send no file text and no path.
    - `Write the failing test` sends it with `postFlip` and `write: false`. After 500 ms the button reads `Running…` until the reply comes. A failed preview shows `Could not write the files.` and opens no Write_Preview (design Decision 4).
    - The Write_Preview shows, in this order: the reply's `message` when it has one; for each file its repo relative path, then `A file is already there. Writing replaces it.` when `exists` is true, then a Copy_Box with its text; in the no vitest case `This repo has no vitest yet. Install it, then try again:` above a Copy_Box with `npm install --save-dev vitest`; `Write the files` only when at least one file is listed (design Decision 5); then `Cancel`. Opening it moves focus to its first heading.
    - `Cancel` closes the Write_Preview, returns to the Ghost_Answer_Screen, gives focus back to `Write the failing test` and sends nothing.
    - `Write the files` sends the same body with `write: true`. When it works, list each written path in the code font in the live region. When `written` holds the Handoff_File path, show the Next_Step_Line `In Kiro chat, pick Bug Fix, attach .ghost-run/bugs/<function>.md with # and ask for the bugfix spec.` in a Copy_Box. When `written` is empty, show no Next_Step_Line. When it fails, show `Could not write the files.` with each path the server reports it did write.
    - Keep the page state in the design's `FlipView` shape.
    - _Requirements: 13.1, 14.3, 18.1, 18.2, 18.3, 18.4, 18.5, 18.6, 18.7, 18.8, 18.9, 18.10, 19.1, 19.2_

  - [x] 12.3 Add the `Show the failing test` flow to `src/player/GhostAnswer.tsx`
    - In Website_Mode, `Show the failing test` shows `The website can't save these files. Run Ghost Run on your own repo to save them.`
    - Read every input in `split.matched` and `split.unchanged` through `runner.read` and `decode`, then call `buildFlip` in the browser with the decoded values from the room pack and the Attempts.
    - Under the line, show two Copy_Boxes, one labeled `tests/ghost-run/<function>.test.ts` with the Test_File text and one labeled `.ghost-run/bugs/<function>.md` with the Handoff_File text. When `buildFlip` returns `A test cannot check a function value.`, show that message in place of the two boxes.
    - Send no request to `/api/flip` and write no file.
    - _Requirements: 20.1, 20.2, 20.3, 20.4, 20.5, 22.7, 28.9, 28.10_

  - [ ]* 12.4 Write tests in `src/player/GhostAnswer.test.tsx`
    - Render with a stub runner and a stub `postFlip`.
    - The heading, the replaced line, the Changed line, the three column table through `showValue` and the button for each mode.
    - The Write_Preview branches: the already there line, the not exported message, the no vitest Copy_Box with no `Write the files` and the function value message.
    - `Cancel` returns and sends no `write: true`. The written list, the Next_Step_Line only when the Handoff_File was written and `Could not write the files.` on a failed write and a failed preview.
    - In Website_Mode, the line, the two labeled Copy_Boxes with the `buildFlip` texts and no request.
    - _Requirements: 13.1, 14.3, 17.1, 17.2, 17.3, 17.4, 17.5, 17.6, 17.7, 18.1, 18.2, 18.3, 18.4, 18.5, 18.6, 18.7, 18.8, 18.9, 19.1, 19.2, 20.1, 20.2, 20.5_

- [x] 13. Final checkpoint: run every check and the acceptance checks
  - Run `npm test`, `npx --no-install tsc -b` and `npm run lint` in the Ghost Run folder. Search `src`, `tools`, `tests`, `public/examples` and `examples` for `TODO` and remove any.
  - Ask the user to run `npm run local -- ../crosscheck-demo` in their own terminal and check at `http://localhost:4317`:
    - The page shows `Your repo: crosscheck-demo` and the web app is served at `http://localhost:4317`.
    - On `topScores`, two answers like the `sort-numeric` ghost (`[10, 9, 2]` then `[100, 25, 3]`) open the Mirror.
    - Picking `My ghost's answer`, then `Write the failing test`, then `Write the files` creates `tests/ghost-run/topScores.test.ts` and `.ghost-run/bugs/topScores.md` in crosscheck-demo.
    - `.ghost-run/bugs/topScores.md` holds at least one `THEN the system returns` line, at least one `THEN the system SHALL return` line and at least one `THEN the system SHALL CONTINUE TO return` line.
  - Ask the user to run `npm test` in `../crosscheck-demo` in their own terminal. The written test fails on `topScores`. The agent never runs the written test or any repo code.
  - Ask the user to stop the Local_Server, then run `npm run build` and `npm run preview` in the Ghost Run folder in their own terminal. On `topScores`, after the same two answers and `My ghost's answer`, the Ghost_Answer_Screen offers `Show the failing test`. Pressing it shows the Test_File text and the Handoff_File text, each in its own Copy_Box. No file is written in crosscheck-demo or in the Ghost Run folder.
  - Ensure all tests pass, ask the user if questions arise.
  - _Requirements: 28.1, 28.2, 28.3, 28.4, 28.5, 28.6, 28.7, 28.8, 28.9, 28.10_

## Notes

- Sub-tasks marked with `*` are optional and can be skipped for a faster first pass. They are the example tests for the Value_Printer (2.5) and the page tests (10.3, 10.6, 11.2, 11.4 and 12.4).
- These test sub-tasks are required and carry no `*`: every property test sub-task (2.3, 2.4, 3.5, 3.6, 3.7, 3.8, 5.2, 5.3, 5.5, 5.6, 6.2 and 6.4), the writer tests 3.9, the tool tests 6.5 and 7.3, the server tests 8.3 and 8.4 and the test infrastructure in 3.4. Requirement 25 names 2.3 and 3.9. Requirement 26 names 8.3 and 8.4. tech.md says every module in `src/engine` has tests.
- Each property test runs at least 100 iterations and carries the tag comment `Feature: local-mode-and-flip, Property {number}: {property text}`.
- `tests/flip-arb.ts` holds the Room, Ghost and answers arbitrary for Properties 3 to 6. It sits in `tests/` because the engine guard blocks a fast-check import in a non test engine file.
- The server tests start the Local_Server on port 0 against a temp repo, never build the web app, never write a pack into the Ghost Run folder and never run a written test.
- The agent never starts `npm run dev`, `npm run local` or `npm run preview`. The user runs them for the hand checks in 9 and 13.
- Each task lists the requirements it covers. Checkpoints run `npm test`, `npx --no-install tsc -b` and `npm run lint`.

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1"] },
    { "id": 1, "tasks": ["2.1"] },
    { "id": 2, "tasks": ["2.2"] },
    { "id": 3, "tasks": ["2.3", "3.1"] },
    { "id": 4, "tasks": ["2.4", "3.2"] },
    { "id": 5, "tasks": ["2.5", "3.3", "3.4"] },
    { "id": 6, "tasks": ["3.5"] },
    { "id": 7, "tasks": ["3.6"] },
    { "id": 8, "tasks": ["3.7"] },
    { "id": 9, "tasks": ["3.8"] },
    { "id": 10, "tasks": ["3.9"] },
    { "id": 11, "tasks": ["4"] },
    { "id": 12, "tasks": ["5.1", "5.4", "6.1"] },
    { "id": 13, "tasks": ["5.2", "5.5", "6.2", "6.3"] },
    { "id": 14, "tasks": ["5.3", "5.6", "6.4", "7.1"] },
    { "id": 15, "tasks": ["6.5", "7.2"] },
    { "id": 16, "tasks": ["7.3", "8.1"] },
    { "id": 17, "tasks": ["8.2"] },
    { "id": 18, "tasks": ["8.3"] },
    { "id": 19, "tasks": ["8.4"] },
    { "id": 20, "tasks": ["9"] },
    { "id": 21, "tasks": ["10.1", "10.2", "11.1", "11.3"] },
    { "id": 22, "tasks": ["10.3", "10.4", "11.2", "11.4"] },
    { "id": 23, "tasks": ["10.5"] },
    { "id": 24, "tasks": ["10.6", "12.1"] },
    { "id": 25, "tasks": ["12.2"] },
    { "id": 26, "tasks": ["12.3"] },
    { "id": 27, "tasks": ["12.4"] },
    { "id": 28, "tasks": ["13"] }
  ]
}
```
