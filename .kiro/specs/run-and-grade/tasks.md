# Implementation Plan: Run and Grade

## Overview

The tasks build the slice in the order design.md gives. First come the test setup and the config changes. Then the pure engine in `src/engine` gets built with its tests, using `tools/node-sandbox.ts` to load QuickJS in Node. Next the hand written pack for `smart` is committed and the player is built on it: the sandbox Worker, the run client, pack loading and the two screens. The user checks `smart` by hand on that pack. After that the Analyzer is built in `tools/` against a small fixture repo. The crosscheck demo inputs file and the npm scripts come next. The acceptance checks from Requirement 23 close the slice.

Rules for every task:

- Create and edit files only with the file tools (fs_write and str_replace). Never change files with shell commands. `npm install` may update `package.json` and `package-lock.json` in the install tasks.
- Erasable TypeScript only: no enums, no namespaces and no parameter properties. Relative imports spell out `.ts` or `.tsx`. Type only imports use `import type`.
- `src/engine` imports only relative paths and `quickjs-emscripten-core`. It uses no DOM, no Node APIs and no network. The engine guard hook blocks a write to a non test file in `src/engine` whose text holds `fetch(`, `XMLHttpRequest`, `WebSocket`, `http://` or `https://`. It also blocks text that looks like an import of anything else, such as `from "x"` in a comment.
- Repo code runs only inside QuickJS, in the Worker or through `tools/node-sandbox.ts`. Never run a bundle or a fixture file in plain Node with eval, `new Function`, `vm` or an import.
- Ask the user before any install. Name the package, why it is needed and its size from the table in design.md. Install nothing outside that table without asking.
- Tests may make temp folders with `fs.mkdtemp` under `os.tmpdir()` and must delete them. Tests never import a fixture file.
- The Analyzer only reads the repo it analyzes and writes nothing into it. Packs built while working go to `public/examples/local-*.json`.
- Words on screen and in docs follow quality.md: plain words and short sentences. Use no em dashes and no en dashes. Put no comma directly before "and" or "or". Say "function" on screen, never "room".
- Leave no TODO in shipped code. Never commit, push or deploy.

## Tasks

- [x] 1. Set up the project for tests and the Worker
  - [x] 1.1 Ask the user to confirm all six packages, then install them
    - Ask about all six packages in one question before installing anything. Name each package, why it is needed and its size from design.md:
      - `quickjs-emscripten-core`: the sandbox engine with no wasm included, about 0.8 MB
      - `@jitl/quickjs-singlefile-browser-release-sync`: the QuickJS variant with the wasm inlined, for the browser Worker, about 3.1 MB
      - `@jitl/quickjs-wasmfile-release-sync`: the QuickJS variant for Node tests and tools, about 0.65 MB
      - `vitest`: the test runner, about 2.9 MB
      - `fast-check`: the property based testing library, about 1.5 MB
      - `esbuild`: bundles each run function in `tools/`, about 0.14 MB plus the platform binary `@esbuild/darwin-arm64` at about 10.6 MB
    - Install only after the user says yes. Use the versions in design.md and keep `quickjs-emscripten-core` and every QuickJS variant on the same version.
    - `quickjs-emscripten-core` and `@jitl/quickjs-singlefile-browser-release-sync` go in `dependencies`. The other four go in `devDependencies`.
    - _Requirements: 22.1, 22.2_

  - [x] 1.2 Update the config files for tests, type checks, lint and the Worker
    - `package.json`: add `"test": "vitest run"`. Keep `dev`, `build`, `lint` and `preview`.
    - `tsconfig.node.json`: set `include` to `["vite.config.ts", "tools", "tests"]` and add `"exclude": ["tests/fixtures"]`.
    - `.oxlintrc.json`: add `"ignorePatterns": ["tests/fixtures/**"]`.
    - `vite.config.ts`: add `worker: { format: "es" }`.
    - _Requirements: 13.1, 20.9, 20.11_

  - [x] 1.3 Make the engine-guard tests pass with every case kept
    - Run `npm test`. Make the four cases in `tests/engine-guard.test.ts` pass without changing what they check.
    - Run `npx --no-install tsc -b` and `npm run lint`, which now cover `tools` and `tests`. Fix any error they report in `tools/engine-guard.ts` or its test.
    - Required, not optional, because Requirement 20.8 names these cases.
    - _Requirements: 20.8, 20.9, 20.11_

- [x] 2. Build the shared types and the invisible markers
  - [x] 2.1 Create `src/engine/types.ts` with the data contract
    - Write `RoomPack`, `Room`, `Ghost`, `DefenseBug` and `RuleId` exactly as structure.md defines them. `RuleId` is a union of the rule id strings.
    - Types only, no logic.
    - _Requirements: 7.3, 16.1_

  - [x] 2.2 Create `src/engine/invisible.ts` with `showInvisible(text)`
    - Use the invisible marker table in design.md: `<NBSP>`, `<TAB>`, `<LF>`, `<CR>`, `<ZWSP>`, `<ZWNJ>`, `<ZWJ>`, `<BOM>` and `<U+XXXX>` with the exact code point in hex for any other invisible character.
    - Other invisible characters are every other Unicode space or separator, every control character and every zero width format character. Leave the ordinary space U+0020 unchanged.
    - The grader and the screen both use this one table.
    - _Requirements: 10.10, 10.15, 19.6, 19.7_

  - [x] 2.3 Write unit tests for `showInvisible` in `src/engine/invisible.test.ts`
    - Check each named marker in the table.
    - Check the `<U+XXXX>` form for another space and a control character, for example U+2009 and U+0007.
    - Check that the ordinary space and plain text stay as they are.
    - Required, because tech.md says every module in `src/engine` has tests.
    - _Requirements: 10.10, 10.15, 19.6, 19.7_

  - [x] 2.4 Write a property test for the invisible markers
    - **Property 11: Invisible markers are injective**
    - In `src/engine/invisible.test.ts`. Generate pairs of distinct invisible characters from the table plus random Unicode space and control code points. Assert the markers differ and the ordinary space is unchanged.
    - **Validates: Requirements 10.10, 10.15, 19.6, 19.7**

- [x] 3. Build the value encoding
  - [x] 3.1 Create `src/engine/encode.ts` with `ENC_SNIPPET`, `decode` and `FN_VALUE`
    - `ENC_SNIPPET` is JavaScript source that defines `__enc(value)` inside the sandbox and returns tagged JSON text. Follow the encoding table in design.md, including the `"$t":"arr"` form for an array with holes and the `"$t":"obj"` wrap for a plain object with an own `"$t"` key.
    - `decode(text)` rebuilds real values outside the sandbox. A function decodes to the frozen `FN_VALUE` marker.
    - Also export a host side `encode(value)` with the same logic as `__enc`, for the round trip property in design.md. One way to keep the two from drifting is to build `ENC_SNIPPET` from the source of the same self contained function.
    - The snippet uses only language built ins.
    - _Requirements: 9.1, 9.2, 9.3, 9.4, 9.5_

  - [ ]* 3.2 Write unit tests for the encoding in `src/engine/encode.test.ts`
    - A function encodes to `{"$t":"fn"}` and decodes to `FN_VALUE`.
    - A plain object with a real `"$t"` key round trips.
    - `-0` decodes to `-0`, checked with `Object.is`, because the grader treats `-0` as `0`.
    - A hole and an `undefined` element encode differently. An invalid `Date` round trips.
    - _Requirements: 9.3, 9.4, 9.5_

- [x] 4. Build the grader
  - [x] 4.1 Create `src/engine/grade.ts` with `grade(expected, answer)`
    - Return `{ equal, where }`. Follow the grader walk in design.md: the kind check first, then the rule for each kind.
    - Numbers: `NaN` equals `NaN` and `-0` equals `0`. Two integers must match exactly. When one number is not an integer use `abs(a - b) <= 1e-9 * max(1, abs(a), abs(b))`.
    - A hole equals only a hole at the same index. A missing key differs from a key set to `undefined`. `Map` and `Set` compare by entries with no regard to order. Dates compare by time.
    - `where` is the first path that differs: `[i]` for an index and `.name` for a key, with keys passed through `showInvisible`. It is empty when the whole value differs.
    - Treat `FN_VALUE` from `encode.ts` as the function kind.
    - _Requirements: 10.1, 10.2, 10.3, 10.4, 10.5, 10.6, 10.7, 10.8, 10.9, 10.10, 10.11, 10.12, 10.13, 10.14, 10.15, 10.16, 10.17_

  - [x] 4.2 Write the property test for the encode round trip
    - **Property 1: Encode round trip**
    - Put the shared fast-check value arbitrary in `tests/value-arb.ts`. It cannot live in `src/engine`, because the engine guard blocks a `fast-check` import in an engine file that is not a test. It covers `undefined`, `NaN`, `-0`, `Infinity`, `-Infinity`, arrays with holes, `Map`, `Set`, `Date`, `BigInt`, nested mixes and plain objects with a `"$t"` key. It leaves out functions, which the unit test in 3.2 covers.
    - In `src/engine/encode.test.ts`, assert `grade(decode(encode(v)), v).equal`. The test sits after the grader because it compares with `grade`.
    - Required, not optional, because Requirement 20.2 names it.
    - **Validates: Requirements 9.3, 9.5**

  - [x] 4.3 Write the property test that grade is reflexive
    - **Property 2: Grade is reflexive**
    - In `src/engine/grade.test.ts`, over the arbitrary in `tests/value-arb.ts`, assert `grade(v, v).equal`.
    - Required, not optional, because Requirement 20.3 names it.
    - **Validates: Requirements 10.1, 10.2, 10.8, 10.11, 10.17**

  - [x] 4.4 Write the property test that grade is symmetric
    - **Property 3: Grade is symmetric**
    - In `src/engine/grade.test.ts`, over pairs from the same arbitrary, assert `grade(a, b).equal` equals `grade(b, a).equal`.
    - Required, not optional, because Requirement 20.4 names it.
    - **Validates: Requirements 10.1**

  - [x] 4.5 Write the property test for the float tolerance
    - **Property 4: Float tolerance for non integers**
    - In `src/engine/grade.test.ts`. A `delta` within the bound grades equal. A `delta` clearly larger than the bound does not.
    - **Validates: Requirements 10.4**

  - [x] 4.6 Write the property test for key order
    - **Property 5: Plain object key order does not matter**
    - In `src/engine/grade.test.ts`, grade an object against the same entries in a shuffled key order.
    - **Validates: Requirements 10.5**

  - [x] 4.7 Write the property test for a missing key
    - **Property 6: Missing key differs from an undefined key**
    - In `src/engine/grade.test.ts`, grade an object with key `k` set to `undefined` against the same object with `k` removed.
    - **Validates: Requirements 10.6**

  - [x] 4.8 Write the property test for array holes
    - **Property 7: Array holes differ from undefined**
    - In `src/engine/grade.test.ts`. An array with holes differs from the copy with each hole filled with `undefined`. It equals a copy with the same holes.
    - **Validates: Requirements 10.7, 10.14**

  - [x] 4.9 Write the property test for Map and Set order
    - **Property 8: Map and Set order does not matter**
    - In `src/engine/grade.test.ts`, grade a `Map` and a `Set` against the same entries in a shuffled order.
    - **Validates: Requirements 10.8, 10.11**

  - [x] 4.10 Write the property test for different kinds
    - **Property 9: Different kinds are never equal**
    - In `src/engine/grade.test.ts`, over pairs of values whose kinds differ, including a `Map` against a non `Map` and a `Set` against a non `Set`.
    - **Validates: Requirements 10.12, 10.13, 10.16**

  - [x] 4.11 Write the property test for negative zero
    - **Property 10: Negative zero equals zero**
    - In `src/engine/grade.test.ts`, put `-0` and `0` at the same position inside generated values and assert they grade equal.
    - **Validates: Requirements 10.3**

  - [ ]* 4.12 Write unit tests for `where` in `src/engine/grade.test.ts`
    - Known mismatches give the exact path, such as `[1]`, `.name` and `.scores[2]`.
    - A key with a non breaking space shows `<NBSP>` in `where`.
    - A kind mismatch at the top gives an empty `where`.
    - _Requirements: 10.9, 10.10_

- [x] 5. Build the sandbox and the answer reader
  - [x] 5.1 Create `tools/node-sandbox.ts` that loads QuickJS in Node once
    - Load the module with `newQuickJSWASMModuleFromVariant` and `@jitl/quickjs-wasmfile-release-sync`. Cache it and return the same module on every call.
    - Import no Node built in module, so an engine test that imports this file still type checks under `tsconfig.app.json`.
    - Every Node test that needs QuickJS loads it through this file.
    - _Requirements: 17.4_

  - [x] 5.2 Create `src/engine/sandbox.ts` with `runInSandbox(quickjs, options)`
    - Follow the run sequence in design.md. Make a fresh runtime and context for each run. Set the memory limit (default 64 MB), the stack limit (default 96 KB) and `shouldInterruptAfterDeadline` (default 2000 ms).
    - Evaluate the prelude that freezes `Date.now` and `new Date()` with no arguments at 2026-01-01T00:00:00Z and seeds `Math.random`. Then evaluate `ENC_SNIPPET`, the bundle and `__enc(__room.apply(null, <args>))`.
    - Return `{ ok: true, value, ms }` or `{ ok: false, kind, message }`. `kind` is `"timeout"`, `"memory"` or `"error"`. The message reads `name: message`.
    - Dispose the context and the runtime in a `finally`. Install no host function and no timers.
    - Add a run helper to `tools/node-sandbox.ts` that calls `runInSandbox` with the cached module.
    - _Requirements: 11.1, 11.2, 11.3, 11.4, 11.5, 11.6, 11.7, 11.8, 11.9, 11.10, 17.1, 17.2, 17.4_

  - [x] 5.3 Write the required sandbox safety tests in `src/engine/sandbox.test.ts`
    - A bundle that calls `fetch` returns `kind: "error"` with a `ReferenceError` message that names `fetch`.
    - A bundle that runs `while(true){}` returns `kind: "timeout"` and the call ends within 2.5 seconds.
    - Load QuickJS through `tools/node-sandbox.ts`.
    - Give the two tests names with no regex characters, such as `fetch is not defined in the sandbox` and `an endless loop stops as a timeout`, so `vitest -t` can pick each one alone in task 19.
    - Required, not optional, because Requirements 20.5 and 20.6 name them.
    - _Requirements: 11.6, 11.8, 11.10, 17.4, 20.1, 20.5, 20.6_

  - [ ]* 5.4 Write more sandbox unit tests in `src/engine/sandbox.test.ts`
    - A normal bundle returns `ok` with the expected encoded value. A throwing bundle returns `kind: "error"` with a readable message. A large allocation returns `kind: "memory"`.
    - `Date.now()` and `new Date()` give 2026-01-01T00:00:00Z. `Math.random()` gives the same numbers in two runs. `setTimeout` is not defined.
    - `__enc` inside the sandbox gives the same text as the host `encode` for each special value.
    - _Requirements: 9.1, 11.4, 11.5, 11.7, 11.8, 11.10_

  - [x] 5.5 Write tests for the Node loader in `tests/node-sandbox.test.ts`
    - Two calls return the same module.
    - A small bundle runs to an `ok` result.
    - _Requirements: 17.4_

  - [x] 5.6 Create `src/engine/answer.ts` with `readAnswer(quickjs, answer)`
    - Evaluate the wrapper from design.md, which reads `"[" + answer + "\n]"` as an array. Use a fresh runtime with no bundle and a 200 ms budget, after `ENC_SNIPPET`.
    - Exactly one element returns `{ ok: true, value }`, encoded the same way a result is.
    - Any other count returns the message `Type one value. Use [ ] for a list.`
    - A syntax error or a throw returns a plain message built from the error name and text.
    - Add a read helper to `tools/node-sandbox.ts` that calls `readAnswer` with the cached module.
    - _Requirements: 12.1, 12.2, 12.3, 12.4, 12.5_

  - [x] 5.7 Write the required answer test in `src/engine/answer.test.ts`
    - The answer `10, 9, 2` returns `Type one value. Use [ ] for a list.`
    - Load QuickJS through `tools/node-sandbox.ts`.
    - Required, not optional, because Requirement 20.7 names it.
    - _Requirements: 12.3, 20.7_

  - [x] 5.8 Write a property test for the answer reader
    - **Property 12: Answer reader single value round trip**
    - In `src/engine/answer.test.ts`. Print values from `tests/value-arb.ts` as JavaScript literals with a small printer in the test. Read each one with `readAnswer` and assert the decoded result grades equal to the original.
    - **Validates: Requirements 12.2, 12.5**

  - [ ]* 5.9 Write unit tests for the answer reader in `src/engine/answer.test.ts`
    - A broken literal returns a plain message.
    - The string `"10, 9, 2"` and the list `[10, 9, 2]` each read as one value.
    - _Requirements: 12.4, 12.5_

- [x] 6. Checkpoint: the engine works
  - Run `npm test`, `npx --no-install tsc -b` and `npm run lint`. Fix what fails.
  - Ensure all tests pass, ask the user if questions arise.

- [x] 7. Create the hand written pack for `smart`
  - [x] 7.1 Create `public/examples/smart.json`
    - Follow the shape and the fields in design.md: `repo` is `"crosscheck-demo"`, with one `"run"` room whose id is `src/components/kit/typo.ts#smart` and whose `line` is 4. It has `params`, `returns: "string"`, a hand written bundle that sets `globalThis.__room` to `smart`, `inputs: ["[\"wait...\"]"]` and `ghosts: []`. Leave `outputs` unset.
    - Set `code` to the `smart` statement in `src/components/kit/typo.ts` of `../crosscheck-demo` (lines 4 to 12), exactly as written there with its real `…` and curly quote characters. Only read that repo.
    - Use only repo relative paths.
    - _Requirements: 16.1, 16.2, 16.3, 16.4, 16.5, 18.1_

  - [ ]* 7.2 Write a test for the hand written pack in `tests/smart-pack.test.ts`
    - Read `public/examples/smart.json` as data and check the `RoomPack` fields.
    - Run its bundle with its input through the run helper in `tools/node-sandbox.ts`. Check that the decoded result is `"wait…"`.
    - _Requirements: 16.1, 16.2, 16.3, 16.4_

- [x] 8. Build the sandbox Worker and the run client
  - [x] 8.1 Check that the browser QuickJS variant is in `package.json`
    - Check that `@jitl/quickjs-singlefile-browser-release-sync` is already in `package.json` `dependencies`, on the same version as `quickjs-emscripten-core`. Task 1.1 installs it.
    - This task installs nothing. If the package is missing, stop and ask the user instead of installing it.
    - _Requirements: 22.1_

  - [x] 8.2 Create `src/player/sandbox.worker.ts`
    - Build the QuickJS module once with `newQuickJSWASMModuleFromVariant` and the singlefile browser variant. Then post `{ type: "ready" }` once.
    - Handle `{ type: "run", id, bundle, args }` with `runInSandbox` and `{ type: "read", id, answer }` with `readAnswer`.
    - Post `{ type: "result", id, result }` with the same id.
    - _Requirements: 11.10, 13.1, 13.2, 17.4_

  - [x] 8.3 Create `src/player/runner.ts` with the watchdog and the double run
    - Own one Worker made with `new Worker(new URL("./sandbox.worker.ts", import.meta.url), { type: "module" })`, its ready state and the pending requests by id. Take the Worker factory as an argument so tests can pass a stub.
    - Give every request a 3 second watchdog. When it fires, terminate the Worker, start a new one and treat the request as a timeout. The new Worker is not ready until it posts `ready`.
    - Check a prediction as the run client flowchart in design.md shows. Run the bundle twice and skip the second run when the first is a timeout. Two results agree when both are `ok` and grade equal or when both fail with the same kind and message. Then read the answer through the Worker and `grade` it against the decoded result.
    - Return outcomes the screen can show: graded (with `equal`, `where` and both values), a timeout, two different answers, an unreadable answer with its message and a run that failed the same way twice with its message.
    - _Requirements: 12.1, 13.3, 13.4, 13.5, 13.6, 13.7, 13.8, 13.9_

  - [ ]* 8.4 Write unit tests for the runner in `src/player/runner.test.ts`
    - Use a stub Worker and vitest fake timers. No real Worker.
    - Two equal results grade.
    - Two different results give the two different answers outcome and grade nothing.
    - A first timeout skips the second run and grades nothing.
    - A stub that never answers is terminated after 3 seconds and a new one is started.
    - _Requirements: 13.3, 13.4, 13.5, 13.6, 13.7, 13.8, 13.9_

- [x] 9. Build pack loading and value display
  - [x] 9.1 Create `src/player/pack.ts`
    - Read the `pack` value from the address. An absent or empty value loads the default `smart`.
    - A value with any character outside `^[A-Za-z0-9_-]+$` returns `Could not load "<name>". Check the name in the address.` with the raw value as the name. It loads nothing.
    - Fetch `/examples/<name>.json` from the page's own origin and nothing else. Take the fetch function as an argument so tests can stub it.
    - Run the light shape check from design.md. A failed fetch or a body that fails the check returns the same Could not load message. Never fall back to the default.
    - _Requirements: 14.1, 14.2, 14.6, 14.7, 14.8, 17.3_

  - [x] 9.2 Write a property test for the pack name rule
    - **Property 13: Pack name rejection**
    - In `src/player/pack.test.ts`, over strings that hold at least one character outside the allowed set. Assert the Could not load message and that the stub fetch was never called.
    - **Validates: Requirements 14.7**

  - [ ]* 9.3 Write unit tests for pack loading in `src/player/pack.test.ts`
    - An absent and an empty `pack` value fetch `/examples/smart.json`.
    - A good name fetches `/examples/<name>.json`.
    - A failed fetch and a body that is not a room pack give the Could not load message.
    - _Requirements: 14.1, 14.2, 14.6, 14.8_

  - [x] 9.4 Create `src/player/showValue.ts`
    - Turn a decoded value into display text written like a JavaScript value. Strings sit in double quotes. `undefined`, `NaN`, `-0`, `Infinity` and `10n` show as written. Show a hole as an empty slot, as in `[1, , 3]`. Show `Map`, `Set`, `Date` and `FN_VALUE` in a readable form such as `new Map([["a", 1]])`.
    - Pass string text and keys through `showInvisible`, so the screen and the grader's `where` show the same markers.
    - _Requirements: 15.4, 19.6, 19.7_

  - [ ]* 9.5 Write unit tests for `showValue` in `src/player/showValue.test.ts`
    - Check strings, special numbers, `BigInt`, holes, `Map`, `Set`, `Date` and nested values.
    - Check that a non breaking space inside a string shows as `<NBSP>`.
    - _Requirements: 19.6, 19.7_

- [x] 10. Build the two screens and wire the app
  - [x] 10.1 Create `src/player/FunctionList.tsx` and `src/player/copy.ts`
    - Show run functions first, then read functions. Within each group put the higher `usedBy` first, as product.md says.
    - Each read function shows its `why` in plain words. Run functions open the function screen from a button. Read functions show their reason and are not buttons.
    - Show the Could not load message when loading fails. The list scrolls inside itself.
    - Say "function" on screen, never "room".
    - Put the app name the header shows in `src/player/copy.ts`. Add a tagline there only if a screen shows one. Marketing words live only in that file.
    - _Requirements: 14.3, 14.4, 14.5, 14.7, 14.8, 18.2, 19.3_

  - [x] 10.2 Create `src/player/FunctionScreen.tsx`
    - Lay it out top to bottom as quality.md says. First the function's name and file, with a "Functions" button beside the name that opens the function list. Then the code. Then the question row.
    - Show the code in `ui-monospace` at 16 px with line height 1.5. Use one color, muted line numbers counted from `Room.line` and no wrapping. Show up to 12 lines, then scroll inside the code box.
    - Ask the input as a call, like `What does smart("wait...") return?`. Put the answer box and Check on one row, with the result and the grader's `where` on one line below. Enter in the answer box checks the same way Check does.
    - Until the Worker says ready, Check is disabled and reads `Starting the sandbox…`. A check that takes longer than half a second shows `Running…` until it ends.
    - A right answer shows `Right` with a check mark in `#4fa3ff` and the real value. A wrong answer shows `Not quite` with a cross mark in `#f5a524` and `You said X. The code returned Y.`, with both values from `showValue`.
    - The other outcomes show `Stopped after 2 seconds. This input runs too long or forever.`, `This function gave two different answers. It is not graded.`, the answer reader's message or the code's own error message when it fails the same way twice. Announce every result in an `aria-live` region.
    - Export the result line as its own component from this file so a test can render each outcome.
    - Leave out the mirror, the rule card and the flip, which later specs add. Leave out the Next button too, because this slice's requirements do not include it. Show no empty boxes and no placeholders.
    - A run function with no inputs shows its code and one plain line saying there is no input to ask yet, with no answer box.
    - _Requirements: 13.7, 13.8, 15.1, 15.2, 15.3, 15.4, 15.5, 15.6, 18.2, 19.1, 19.2, 19.3, 19.4, 19.5, 19.6, 19.7_

  - [ ]* 10.3 Write screen tests in `src/player/FunctionList.test.tsx` and `src/player/FunctionScreen.test.tsx`
    - Render with `renderToStaticMarkup` from `react-dom/server` in the Node environment, so no DOM package is needed.
    - The list puts run functions first and shows each read function's `why`. Neither screen shows the word "room".
    - The result line renders `Right` with a check mark, `Not quite` with a cross mark and the `You said X. The code returned Y.` line, inside an `aria-live` region.
    - _Requirements: 14.3, 14.4, 14.5, 15.3, 15.4, 19.1, 19.4_

  - [x] 10.4 Wire the app and style it with the quality.md tokens
    - Replace the Vite template content in `src/App.tsx`. It loads the pack with `src/player/pack.ts`, shows the function list and opens the function screen for a run function. Keep `src/main.tsx` rendering `App`.
    - Create one runner for the page and terminate its Worker on unmount. StrictMode runs effects twice in development, so guard against a second Worker.
    - Replace the template styles in `src/index.css` and `src/App.css` with plain CSS that uses only the quality.md tokens: the colors, the system UI font, `ui-monospace` for code, sizes 16, 20, 28 and 48 px, spacing 8, 16, 24 and 40 px and an 8 px radius.
    - On the function screen use 16 px between parts and 8 px inside them. Content sits at the top. The screen fits a 1152 by 720 window with no page scrolling. Never hide overflow or shrink type to make it fit.
    - Give every control a visible focus ring. Play no motion under `prefers-reduced-motion`.
    - The page fetches only `/examples/*.json` from its own origin.
    - Ask the user before deleting template files that nothing uses any more, such as `src/assets` and `public/icons.svg`.
    - _Requirements: 14.1, 14.2, 17.3, 18.2, 19.2, 19.3, 19.5_

- [x] 11. Checkpoint: check `smart` by hand on the hand written pack
  - Run `npm test`, `npx --no-install tsc -b` and `npm run lint`. Fix what fails.
  - Ask the user to run `npm run dev` in their own terminal. The agent never starts the dev server. The user checks at `/`:
    - Check is disabled and reads `Starting the sandbox…` until the sandbox is ready.
    - For `smart` with `["wait..."]`, the answer `"wait…"` with the ellipsis character grades as `Right`.
    - The answer `"wait..."` with three periods grades as `Not quite` and shows both values.
    - The answer `10, 9, 2` shows `Type one value. Use [ ] for a list.`
    - `/?pack=a.b` and `/?pack=missing` show the Could not load message.
    - Every action works from the keyboard with a visible focus ring.
  - Ensure all tests pass, ask the user if questions arise.

- [x] 12. Prepare the Analyzer
  - [x] 12.1 Check that esbuild is in `package.json`
    - Check that `esbuild` is already in `package.json` `devDependencies`. Task 1.1 installs it.
    - This task installs nothing. If the package is missing, stop and ask the user instead of installing it.
    - _Requirements: 22.1_

  - [x] 12.2 Create the fixture repo, the copy helper and the fixture inputs file
    - Create `tests/fixtures/ghost-run-fixture` with no symbolic link. Its `tsconfig.json` maps `@/*` to `./src/*` and holds a comment and a trailing comma.
    - The fixture holds a run function, a read function that calls a package and a planted function. The planted file's line 1 is `// ghost-run: planted` and its line 2 is the `export function` line.
    - It also holds a function reached through the `@/` alias, a function its file does not export, a run function whose file imports a `.css` and a `.json` file and a config file such as `app.config.ts`.
    - It also holds the source file that the run time ignore glob matches and a chain of calls across two files that reaches that file.
    - Create `tests/fixture-copy.ts`. It makes a temp folder with `fs.mkdtemp` under `os.tmpdir()` and copies the fixture into a subfolder named `ghost-run-fixture`.
    - The helper then writes the run time files: `.ghost-run/ignore`, files under `node_modules`, `dist`, `build`, `.next` and `coverage`, a `*.test.ts` file, a `*.spec.ts` file and a file over 200 KB. Design.md names `node_modules`, `dist` and `coverage`. `build` and `.next` are added so every folder in Requirement 1.2 is covered.
    - It adds a symbolic link to a file in a second temp folder outside the copy. It returns the copy's path and a cleanup that removes both temp folders.
    - Create `examples/inputs/ghost-run-fixture.json` with `startHere` empty and prepared inputs for one run function, keyed by its room id.
    - Tests never import a fixture file. Every Analyzer test below needs this sub-task.
    - _Requirements: 1.1, 1.2, 1.3, 3.1, 5.1, 7.1, 18.4, 24.1_

- [x] 13. Read the repo: walk the files and find the functions
  - [x] 13.1 Create `tools/walk.ts`
    - List the `.ts`, `.tsx`, `.js` and `.jsx` files with Node file APIs.
    - Skip `node_modules`, `dist`, `build`, `.next`, `coverage`, test files (`.test.` or `.spec.` in the name), the config files design.md lists, symbolic links found with `lstat` and files over 200 KB.
    - Read `<repo>/.ghost-run/ignore` when it exists. Skip every path that matches one of its globs, using `path.matchesGlob`.
    - Exclude any file whose real path from `fs.realpathSync` lies outside the real path of the repo root. On macOS the temp folder sits behind a symbolic link, so compare real paths on both sides.
    - Return the files read and the skipped files as repo relative paths, so later steps can treat a call into a skipped file as a network call.
    - _Requirements: 1.1, 1.2, 1.3, 18.3, 18.4_

  - [x] 13.2 Write walk tests in `tests/walk.test.ts`
    - On a fresh fixture copy, the skip rules and the ignore glob drop the right files.
    - The symbolic link to the outside file is excluded.
    - Clean up the temp folders after each test.
    - _Requirements: 1.1, 1.2, 1.3, 18.4_

  - [x] 13.3 Create `tools/parse.ts`
    - Read each file with `ts.createSourceFile` and do no type checking. Find top-level function declarations, `const` arrow functions and function expressions.
    - Record the repo relative file, the name, `line` and `code` from the Statement start. Use the statement node's `getStart(sourceFile)`, so leading comments are left out of both.
    - Record each parameter name with its type text (`"unknown"` when it has none) and the return type text or `"unknown"`.
    - Set `planted: true` when the line directly above the statement holds `// ghost-run: planted`. Leave it unset otherwise.
    - Collect the names each function calls, for `usedBy` and the call graph. Count every function found, nested ones too, for the summary line.
    - _Requirements: 2.1, 2.2, 2.3, 2.4, 5.1, 5.2, 24.1, 24.2, 24.3, 24.4_

  - [x] 13.4 Write parse tests in `tests/parse.test.ts`
    - On a fresh fixture copy, the planted function has `planted: true`, `line` 2 and `code` that starts with its `export function` line.
    - A function with no return type records `"unknown"`.
    - Arrow functions and function expressions are found with their params.
    - _Requirements: 2.2, 2.3, 2.4, 5.1, 5.2, 24.1, 24.2, 24.3, 24.4, 24.5, 24.6_

- [x] 14. Resolve imports and decide the tier
  - [x] 14.1 Create `tools/imports.ts`
    - Read `tsconfig.json` with `ts.readConfigFile` and `ts.parseJsonConfigFileContent`, which accept comments and trailing commas. With no `tsconfig.json`, use no path aliases.
    - An import is the repo's own when it is relative or matches a `compilerOptions.paths` pattern such as `@/*`. Resolve it to the repo file.
    - Every other bare import and every `node:` import is a package, whether or not `node_modules` exists.
    - An import whose resolved real path lies outside the repo is the package `"outside the repo"`.
    - Export one resolver that the call graph and the bundler both use.
    - _Requirements: 3.1, 3.2, 3.3, 3.4, 3.5, 3.6_

  - [x] 14.2 Write import tests in `tests/imports.test.ts`
    - On a fresh fixture copy, an `@/` import resolves to the repo's own file. A bare import and a `node:` import are packages.
    - The fixture's `tsconfig.json` with a comment and a trailing comma still reads.
    - With the `tsconfig.json` removed from the copy, only relative imports are the repo's own.
    - _Requirements: 3.1, 3.2, 3.3, 3.4, 23.2_

  - [x] 14.3 Create `tools/tier.ts`
    - Find the read conditions from Requirement 4.1 in a function body. They are package calls, JSX, `async`, `await`, React hooks, state setters, the DOM, `window`, `fetch` and other network calls, files, timers, `Intl`, `toLocale` methods, `localeCompare`, `new Date` with arguments, `Date.parse`, `Math.random`, `crypto` and the local time getters.
    - A call into a skipped file counts as a network call.
    - Follow the call graph across files with the resolver from `tools/imports.ts`, so a function that reaches a read condition is read too.
    - A file that calls a package while it loads makes all of its functions read.
    - Write `why` only for read functions, from a fixed small map of plain reasons that starts from the examples in design.md. A reason never names a skipped file.
    - _Requirements: 1.4, 1.5, 1.6, 4.1, 4.2, 4.3, 4.4, 4.5_

  - [x] 14.4 Write tier tests in `tests/tier.test.ts`
    - On a fresh fixture copy, the function that calls a package is read with `uses a package`.
    - The function reached through the `@/` alias stays run.
    - The call chain into the ignored file makes both functions read with the network reason. No reason names that file.
    - A run function has no `why`.
    - _Requirements: 1.4, 1.5, 1.6, 3.1, 4.1, 4.3, 4.4, 4.5, 23.2_

- [x] 15. Bundle each run function
  - [x] 15.1 Create `tools/bundle.ts`
    - Bundle with the esbuild Node API: `bundle: true`, `format: "iife"`, `target: "es2020"`, `platform: "neutral"` and `write: false`. Start from a virtual entry that imports the target function and sets `globalThis.__room` to it.
    - Set `absWorkingDir` to the repo root, so path comments in the output stay repo relative.
    - One plugin resolves the repo's own imports with the resolver from `tools/imports.ts`, path aliases included.
    - The plugin gives every package import, every `node:` import and every skipped file import a stand-in. Its properties are functions that throw `Error("needs <package>")` only when called. esbuild needs every imported name to exist, so build each stand-in with the names its importing file uses. The stand-in for a skipped file names no file.
    - The plugin turns CSS, image and JSON imports into empty modules. It appends an export for the target function when its file does not export it.
    - A failed bundle sets that function to read with the reason `could not be bundled`. The other functions go on.
    - _Requirements: 3.6, 6.1, 6.2, 6.3, 6.4, 6.5, 6.6, 6.7_

  - [x] 15.2 Write bundle tests in `tests/bundle.test.ts`
    - On a fresh fixture copy, a run function's bundle runs through the run helper in `tools/node-sandbox.ts`, sets `globalThis.__room` and returns the right value. Never run a bundle in plain Node.
    - A file that imports a package the function does not call still bundles and runs, because the stand-in throws only when called.
    - A function its file does not export still bundles. A CSS or JSON import becomes an empty module.
    - Make the failing case inside the temp copy, for example a file with a syntax error that the TypeScript parser still reads. That function becomes read with `could not be bundled` and the other functions still bundle.
    - _Requirements: 6.1, 6.2, 6.3, 6.4, 6.5, 6.6, 6.7_

- [x] 16. Write the room pack and the summary line
  - [x] 16.1 Create `tools/pack.ts`
    - Read `examples/inputs/<repo folder name>.json` from this repo when it exists. Put its inputs first for each room, in file order.
    - When that file does not exist, write no prepared inputs and finish with no error. A room with no inputs gets `inputs: []`.
    - Build a `RoomPack` with `repo` set to the repo folder name and `generatedAt` as an ISO time. Use only repo relative paths. Every room gets `ghosts: []`, `why` appears only on read rooms and `outputs` stays unset, per the outputs decision in design.md.
    - Write the pack only to the `--out` path. Write no absolute path, user name or email and nothing from outside the analyzed repo.
    - _Requirements: 7.1, 7.2, 7.3, 7.4, 7.5, 7.6, 7.7, 7.8, 7.9, 18.1, 18.3_

  - [x] 16.2 Create `tools/analyze.ts`, the entry point
    - Take `<repo folder>` and `--out <path>`. Run the walk, the parse, the import resolution, the tier and the bundle steps.
    - Count `usedBy` as the number of other functions that call each function by name. Write the pack with `tools/pack.ts`.
    - Print one summary line with the files read, the functions found, the top-level functions, the run functions, the read functions, the run functions with 4 or more lines and the top read reasons. Every count shows 0 when nothing is found.
    - Export the analyze function for tests. Run `main` only when the file is run directly, the same way `tools/engine-guard.ts` does, so `node tools/analyze.ts` works on Node 24.
    - Only read the analyzed repo. Write nothing into it.
    - _Requirements: 2.5, 7.6, 8.1, 8.2, 18.1, 18.3, 23.1_

  - [x] 16.3 Write pack tests in `tests/pack.test.ts`
    - On a fresh fixture copy, the run function named in `examples/inputs/ghost-run-fixture.json` gets those inputs first, in file order. Every other room gets `inputs: []`.
    - The written pack text holds no absolute path: neither the temp folder nor the home folder. It holds nothing from the outside file behind the symbolic link.
    - `repo` is `ghost-run-fixture` and every room has `ghosts: []`.
    - Write the pack to a temp folder outside the copy, never into the copy.
    - _Requirements: 7.1, 7.2, 7.3, 7.4, 7.5, 7.9, 18.1, 18.3, 18.4_

  - [x] 16.4 Write summary and missing inputs tests in `tests/analyze.test.ts`
    - On a fresh fixture copy, the summary line shows the right counts.
    - On a fresh empty temp folder made with `fs.mkdtemp`, the summary line shows every count as 0. No inputs file matches that folder's name, so the run finishes with no error and writes a pack with no prepared inputs.
    - Remove every temp folder when done.
    - _Requirements: 7.7, 7.8, 8.1, 8.2_

- [x] 17. Checkpoint: the Analyzer works
  - Run `npm test`, `npx --no-install tsc -b` and `npm run lint`. Fix what fails.
  - Ensure all tests pass, ask the user if questions arise.

- [x] 18. Create `examples/inputs/crosscheck-demo.json`
  - Write exactly this content: `{ "startHere": [], "inputs": { "src/components/kit/typo.ts#smart": ["[\"wait...\"]", "[\"it's here\"]"], "src/lib/leaderboard.ts#topScores": ["[[10, 9, 2]]", "[[100, 25, 3]]"] } }`
  - _Requirements: 7.1, 7.2, 21.1_

- [x] 19. Add the `analyze`, `demo:loop` and `demo:network` scripts to `package.json`
  - Add `"analyze": "node tools/analyze.ts"`.
  - `demo:loop` runs only the endless loop test from 5.3, as `vitest run src/engine/sandbox.test.ts -t "<test name>"`.
  - `demo:network` runs only the fetch test from 5.3 the same way.
  - Keep every other script. Run each demo script once and check that it runs exactly one test.
  - _Requirements: 20.10_

- [x] 20. Final checkpoint: run every check and the acceptance checks
  - Run `npm test`, `npx --no-install tsc -b` and `npm run lint`. Search `src`, `tools`, `tests`, `public/examples` and `examples` for `TODO` and remove any.
  - Run `npm run analyze -- ../crosscheck-demo --out public/examples/local-crosscheck.json`. It prints the summary line and writes the pack. It only reads `../crosscheck-demo`.
  - In the written pack, check that a function whose file imports through `@/` is not marked `uses a package`. Check that `topScores` has `line` 2 and `code` whose first line is `export function topScores(scores: number[]) {`. Check that the pack holds no absolute path.
  - Ask the user to run `npm run dev` in their own terminal and check at `/?pack=local-crosscheck`. For `smart` with `["wait..."]`, the answer `"wait…"` with the ellipsis character grades as `Right`. The answer `"wait..."` with three periods grades as `Not quite` and shows both values.
  - Ensure all tests pass, ask the user if questions arise.
  - _Requirements: 18.1, 23.1, 23.2, 23.3, 23.4, 23.5, 23.6, 24.5, 24.6_

## Notes

- Sub-tasks marked with `*` are optional and can be skipped for a faster first pass.
- These test sub-tasks are required and carry no `*`: every property test sub-task, 1.3, 2.3, 5.3, 5.5, 5.7, 12.2 and the Analyzer tests 13.2, 13.4, 14.2, 14.4, 15.2, 16.3 and 16.4. Requirement 20 names 1.3, 4.2, 4.3, 4.4, 5.3 and 5.7. Task 2.3 is required because tech.md says every module in `src/engine` has tests.
- `src/engine/types.ts` holds only types, so `tsc -b` checks it and it has no test file.
- Each property test runs at least 100 iterations and carries the tag comment `Feature: run-and-grade, Property {number}: {property text}`.
- Every Analyzer test needs the fixture, the copy helper and the inputs file from 12.2.
- The agent never starts `npm run dev`. The user runs it for the hand checks in 11 and 20.
- Each task lists the requirements it covers. Checkpoints run `npm test`, `npx --no-install tsc -b` and `npm run lint`.

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1"] },
    { "id": 1, "tasks": ["1.2"] },
    { "id": 2, "tasks": ["1.3"] },
    { "id": 3, "tasks": ["2.1", "2.2"] },
    { "id": 4, "tasks": ["2.3", "3.1"] },
    { "id": 5, "tasks": ["2.4", "3.2", "4.1", "5.1"] },
    { "id": 6, "tasks": ["4.2", "5.2"] },
    { "id": 7, "tasks": ["4.3", "5.3", "5.5"] },
    { "id": 8, "tasks": ["4.4", "5.4", "5.6"] },
    { "id": 9, "tasks": ["4.5", "5.7"] },
    { "id": 10, "tasks": ["4.6", "5.8"] },
    { "id": 11, "tasks": ["4.7", "5.9"] },
    { "id": 12, "tasks": ["4.8"] },
    { "id": 13, "tasks": ["4.9"] },
    { "id": 14, "tasks": ["4.10"] },
    { "id": 15, "tasks": ["4.11"] },
    { "id": 16, "tasks": ["4.12"] },
    { "id": 17, "tasks": ["6"] },
    { "id": 18, "tasks": ["7.1", "8.1"] },
    { "id": 19, "tasks": ["7.2", "8.2", "9.1", "9.4"] },
    { "id": 20, "tasks": ["8.3", "9.2", "9.5"] },
    { "id": 21, "tasks": ["8.4", "9.3", "10.1"] },
    { "id": 22, "tasks": ["10.2"] },
    { "id": 23, "tasks": ["10.3", "10.4"] },
    { "id": 24, "tasks": ["11"] },
    { "id": 25, "tasks": ["12.1", "12.2"] },
    { "id": 26, "tasks": ["13.1", "13.3", "14.1"] },
    { "id": 27, "tasks": ["13.2", "13.4", "14.2", "14.3"] },
    { "id": 28, "tasks": ["14.4", "15.1"] },
    { "id": 29, "tasks": ["15.2", "16.1"] },
    { "id": 30, "tasks": ["16.2"] },
    { "id": 31, "tasks": ["16.3", "16.4"] },
    { "id": 32, "tasks": ["17"] },
    { "id": 33, "tasks": ["18", "19"] },
    { "id": 34, "tasks": ["20"] }
  ]
}
```
