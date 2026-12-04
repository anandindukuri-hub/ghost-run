# Requirements Document

## Introduction

This feature is the first slice of Ghost Run. The slice turns a TypeScript project into a room pack, runs one function safely inside a QuickJS sandbox in the browser and grades a student's typed prediction by an exact value match. It covers four parts: the Analyzer tool that builds a room pack, the pure engine modules for value encoding, grading and sandbox execution, the first player screens that list functions and check a prediction, plus the tests and scripts that prove the slice works.

The slice does not include ghosts, the flip, the mirror, the brief, the MCP server, the local mode server or hooks. The data contract in structure.md is binding, so the Analyzer writes an empty ghosts list for every function for now. A hand written pack for the `smart` function is part of this slice and comes before the Analyzer in build order, so the sandbox, the grader, the Worker and the function screen can be built against a fixed pack first.

## Glossary

- **Analyzer**: the Node tool at `tools/analyze.ts` that reads a repo and writes a room pack.
- **Encoder**: the engine module at `src/engine/encode.ts` that defines the tagged value encoding and the matching decode.
- **Grader**: the engine module at `src/engine/grade.ts` that compares two decoded values.
- **Sandbox**: the engine module at `src/engine/sandbox.ts` that runs a bundle inside QuickJS.
- **Answer_Reader**: the engine behavior that turns a student's typed answer text into one encoded value.
- **Sandbox_Worker**: the module Web Worker at `src/player/sandbox.worker.ts` that runs the Sandbox with QuickJS in the browser.
- **Function_List**: the player screen that lists the functions in a room pack.
- **Function_Screen**: the player screen that shows one function, takes a prediction and shows the grade.
- **Test_Suite**: the vitest tests and fast-check properties that prove the engine and the Analyzer.
- **Room pack**: the single data shape between tools and the app, the `RoomPack` type defined in structure.md.
- **Room**: the code and data word for one function a student can be asked about, the `Room` type in structure.md. On screen the word is always "function".
- **Tier**: the field on a Room that is `"run"` when the function can run safely or `"read"` when the function cannot.
- **Bundle**: the JavaScript built for a run function that sets `globalThis.__room` to the function.
- **Stand-in**: a replacement module for a package import, a `node:` import or a skipped file, whose properties are functions that throw only when called.
- **Prepared inputs**: argument list literals read from `examples/inputs/<repo folder name>.json`.
- **Argument list literal**: JavaScript literal text for the whole argument array, as defined in structure.md.
- **Hand_Written_Pack**: a committed room pack in `public/examples/` built by hand for the `smart` function before the Analyzer exists.
- **Tagged encoding**: the string encoding that carries `undefined`, `NaN`, `-0`, `Infinity`, `-Infinity`, array holes, `Map`, `Set`, `Date` and `BigInt` across the sandbox boundary.
- **Statement start**: the first line of the top-level statement that holds a function. For an exported function the statement starts at the `export` keyword. For a `const` arrow function or a function expression the statement starts where the whole `const` statement starts, with any `export` keyword included. A comment above the statement is not part of the statement.
- **Invisible character**: any of these characters in a value: the non breaking space, the tab, a line break, a zero width character (such as the zero width space, the zero width joiner, the zero width non joiner and the byte order mark), any other Unicode space character that is not the ordinary space and any control character. The ordinary space (U+0020) is not an Invisible character, because a shown value is quoted in a monospace font.
- **Plain object**: a decoded value that is a non null object and is not an array, a `Map`, a `Set` or a `Date`.
- **Real path**: the path of a file after every symbolic link in the path is followed.

## Requirements

### Requirement 1: Walk the repo and skip the right files

**User Story:** As a student, I want the Analyzer to read only the project's own source files, so that the room pack never leaks files that cannot run or come from outside the project.

#### Acceptance Criteria

1. WHEN the Analyzer runs with a repo folder, THE Analyzer SHALL read every `.ts`, `.tsx`, `.js` and `.jsx` file in the repo folder.
2. THE Analyzer SHALL skip `node_modules`, `dist`, `build`, `.next`, `coverage`, test files, config files, symbolic links and every file over 200 KB.
3. WHERE the repo folder contains a `.ghost-run/ignore` file, THE Analyzer SHALL skip every path that matches a glob listed in that file.
4. WHEN a function calls into a skipped file, THE Analyzer SHALL count that call as a call to the network.
5. THE Analyzer SHALL write every reason without naming a skipped file.
6. WHEN a function reaches a call into a skipped file through the call graph, followed across files, THE Analyzer SHALL set the tier of that function to `"read"` with the same plain reason the Analyzer writes for a call to the network.

### Requirement 2: Find top-level functions with the compiler API

**User Story:** As a student, I want the Analyzer to list the functions in the project with their shape, so that each function becomes one room with the facts the screen needs.

#### Acceptance Criteria

1. THE Analyzer SHALL read each source file with the TypeScript compiler API through `ts.createSourceFile` and SHALL perform no type checking.
2. THE Analyzer SHALL record function declarations, `const` arrow functions and function expressions as top-level functions.
3. FOR each top-level function, THE Analyzer SHALL record the repo relative file path, the function name, the line number, the function source text (both as Requirement 24 defines them), the parameter names with parameter type text and the declared return type text.
4. IF a function has no declared return type, THEN THE Analyzer SHALL record the return type as `"unknown"`.
5. FOR each top-level function, THE Analyzer SHALL record `usedBy` as the count of other functions in the repo that call the function by name.

### Requirement 3: Resolve imports the way the repo does

**User Story:** As a student, I want the Analyzer to tell the project's own code apart from packages, so that a function that stays inside the project is not marked as using a package.

#### Acceptance Criteria

1. WHEN an import is a relative path or matches a `compilerOptions.paths` pattern from `tsconfig.json`, THE Analyzer SHALL treat the import as the repo's own import.
2. WHEN the repo has a `tsconfig.json`, THE Analyzer SHALL read it with both `ts.readConfigFile` and `ts.parseJsonConfigFileContent` and SHALL accept comments and trailing commas in it.
3. WHEN the repo has no `tsconfig.json`, THE Analyzer SHALL use no path aliases and SHALL treat only relative imports as the repo's own.
4. THE Analyzer SHALL treat every other bare import and every `node:` import as a package, whether or not a `node_modules` folder exists.
5. WHEN an import whose resolved real path lies outside the repo folder is found, THE Analyzer SHALL treat that import as a package named `"outside the repo"`.
6. THE Analyzer SHALL use the repo's own imports for both the call graph and the esbuild bundling.

### Requirement 4: Decide the run or read tier

**User Story:** As a student, I want each function marked as one Ghost Run can run or one Ghost Run can only show, so that the list is honest about what is safe to run.

#### Acceptance Criteria

1. WHEN the function body or any repo function reached through the call graph uses a call into a package, JSX, `async`, `await`, React hooks, state setters, the DOM, `window`, `fetch`, another network call, files, timers, `Intl`, a `toLocale` method, `localeCompare`, `new Date` with arguments, `Date.parse`, `Math.random`, `crypto` or a local time getter from the set `getMonth`, `getDate`, `getDay`, `getHours` and `getFullYear`, THE Analyzer SHALL set the tier to `"read"` with a plain reason.
2. IF the file that holds a function calls a package while the file is loading, THEN THE Analyzer SHALL set that function's tier to `"read"`.
3. WHEN no read condition applies, THE Analyzer SHALL set the tier to `"run"`.
4. WHILE the tier is `"read"`, THE Analyzer SHALL write a plain words reason in the `why` field and SHALL omit any skipped file name from the reason.
5. THE Analyzer SHALL write the `why` field only when the tier is `"read"`.

### Requirement 5: Mark planted functions

**User Story:** As a demo host, I want a function with a planted marker flagged, so that the product can later say a bug was planted for the demo.

#### Acceptance Criteria

1. WHEN the line above a function holds the comment `// ghost-run: planted`, THE Analyzer SHALL set `planted` to `true` on that function's Room.
2. WHERE a function has no planted comment on the line above the function, THE Analyzer SHALL leave `planted` unset.

### Requirement 6: Bundle each run function with esbuild

**User Story:** As a student, I want a run function packaged so it runs by itself in the sandbox, so that the function's own imports cannot reach the network, packages or skipped files.

#### Acceptance Criteria

1. FOR each `"run"` function, THE Analyzer SHALL bundle the function with the esbuild Node API using `format: "iife"`, `target: "es2020"` and `platform: "neutral"` from a small virtual entry that imports the function and sets `globalThis.__room` to the function.
2. THE Analyzer SHALL use an esbuild plugin that replaces every package import and every `node:` import with a Stand-in whose properties are functions that throw an `Error` with the message `"needs <package>"` only when called.
3. WHERE the file that holds the target function does not export the function, THE Analyzer SHALL make the plugin append an export for the target function.
4. THE Analyzer SHALL give imports of skipped files the same Stand-in as package imports.
5. THE Analyzer SHALL turn CSS imports, image imports and JSON imports into empty modules.
6. IF a function's bundle fails, THEN THE Analyzer SHALL set that function's tier to `"read"` with the reason `"could not be bundled"`.
7. WHEN one function's bundle fails, THE Analyzer SHALL continue with the remaining functions.

### Requirement 7: Read prepared inputs and write the room pack

**User Story:** As a student, I want the room pack written with repo relative paths and any prepared inputs, so that the pack is safe to commit and ready to grade.

#### Acceptance Criteria

1. WHERE `examples/inputs/<repo folder name>.json` exists, THE Analyzer SHALL read the prepared inputs for each room from that file.
2. THE Analyzer SHALL place prepared inputs first for a room, in file order.
3. THE Analyzer SHALL write a room pack that matches the `RoomPack` type in structure.md.
4. THE Analyzer SHALL write an empty `ghosts` list for every Room in this slice.
5. THE Analyzer SHALL write only repo relative paths in the room pack and SHALL set `repo` to the analyzed repo's folder name.
6. WHEN the output option names a path, THE Analyzer SHALL write the room pack to that path.
7. IF `examples/inputs/<repo folder name>.json` does not exist, THEN THE Analyzer SHALL write the room pack with no prepared inputs.
8. IF `examples/inputs/<repo folder name>.json` does not exist, THEN THE Analyzer SHALL finish the run without an error for the missing file.
9. WHEN no inputs are added for a Room, THE Analyzer SHALL write `inputs` as an empty list for that Room.

### Requirement 8: Print a summary line

**User Story:** As a demo host, I want one summary line after the Analyzer runs, so that I can see at a glance what the project contains.

#### Acceptance Criteria

1. WHEN the Analyzer finishes, THE Analyzer SHALL print one summary line with the count of files read, the count of functions found, the count of top-level functions, the count of run functions, the count of read functions, the count of run functions with 4 or more lines and the top read reasons.
2. WHEN the Analyzer finishes with every count at zero, THE Analyzer SHALL print the summary line with each count shown as 0.

### Requirement 9: Encode values across the sandbox boundary

**User Story:** As a student, I want unusual values carried across the sandbox without loss, so that a grade is never wrong because of how a value was moved.

#### Acceptance Criteria

1. THE Encoder SHALL provide a JavaScript source snippet that defines `__enc(value)` inside the sandbox and returns tagged JSON text.
2. THE Encoder SHALL provide a `decode(text)` function that runs outside the sandbox.
3. THE Encoder SHALL carry `undefined`, `NaN`, `-0`, `Infinity`, `-Infinity`, array holes, `Map`, `Set`, `Date` and `BigInt` through the tagged encoding.
4. THE Encoder SHALL encode a function as the value `{ "$t": "fn" }`.
5. THE Encoder SHALL encode every other value as plain JSON.

### Requirement 10: Grade two decoded values by exact match

**User Story:** As a student, I want my prediction compared to the code's real result exactly, so that the grade shows the true difference in plain terms.

#### Acceptance Criteria

1. THE Grader SHALL provide `grade(expected, answer)` that compares two decoded values and returns an object with `equal` and `where`.
2. THE Grader SHALL treat `NaN` as equal to `NaN`.
3. THE Grader SHALL treat `-0` as equal to `0`.
4. WHEN two numbers are not both integers and the two numbers match within one part in a billion, THE Grader SHALL treat the two numbers as equal.
5. WHEN both values are plain objects, THE Grader SHALL compare the two values without regard to key order.
6. THE Grader SHALL treat a missing key as different from a key set to `undefined`.
7. THE Grader SHALL treat an array hole as different from `undefined`.
8. WHEN both values are `Map` values, THE Grader SHALL compare the two values by entries.
9. WHEN two values differ, THE Grader SHALL set `where` to the first path that differs, in the form `[1]` for an index or `.name` for a key.
10. THE Grader SHALL show invisible characters in `where`, so that a non breaking space appears as a visible marker.
11. WHEN both values are `Set` values, THE Grader SHALL compare the two values by entries.
12. IF exactly one of the two values is a `Map`, THEN THE Grader SHALL treat the two values as different.
13. IF exactly one of the two values is a `Set`, THEN THE Grader SHALL treat the two values as different.
14. WHEN two arrays are compared, THE Grader SHALL treat a hole as equal only to a hole at the same index.
15. THE Grader SHALL mark each Invisible character in `where` with a marker unique to that character, so that two different Invisible characters look different.
16. IF the two values are different kinds, where a kind is one of number, `BigInt`, string, boolean, `null`, `undefined`, array, Plain object, `Map`, `Set`, `Date` or function, THEN THE Grader SHALL treat the two values as different.
17. WHEN both values are `Date` values, THE Grader SHALL compare their times.

### Requirement 11: Run a bundle safely in QuickJS

**User Story:** As a student, I want the project's code to run only inside a locked down sandbox, so that running a function can never reach the host, the network or run forever.

#### Acceptance Criteria

1. THE Sandbox SHALL provide `runInSandbox(quickjsModule, { bundle, args, timeoutMs, memoryBytes, stackBytes })` with a default `timeoutMs` of 2000, a default `memoryBytes` of 64 MB and a default `stackBytes` of 96 KB.
2. THE Sandbox SHALL create a fresh runtime and a fresh context for each run.
3. THE Sandbox SHALL set the deadline interrupt with `shouldInterruptAfterDeadline`, the memory limit and the stack limit for each run.
4. THE Sandbox SHALL freeze `Date.now` and `new Date()` with no arguments at `2026-01-01T00:00:00Z` and SHALL seed `Math.random`.
5. THE Sandbox SHALL evaluate the Encoder snippet, then the bundle, then the argument list literal, SHALL call `__room` with those arguments and SHALL return `{ ok: true, value, ms }` on success.
6. IF a run exceeds the deadline, THEN THE Sandbox SHALL return `{ ok: false, kind: "timeout", message }`.
7. IF a run exceeds the memory limit, THEN THE Sandbox SHALL return `{ ok: false, kind: "memory", message }`.
8. IF a run throws, THEN THE Sandbox SHALL return `{ ok: false, kind: "error", message }`.
9. THE Sandbox SHALL dispose every handle it creates.
10. THE Sandbox SHALL never expose `fetch`, timers or any host function to the sandboxed code.

### Requirement 12: Read the student's typed answer as one value

**User Story:** As a student, I want my typed answer read as a single JavaScript value, so that a bad answer gets a clear message instead of a wrong grade.

#### Acceptance Criteria

1. WHEN a student submits an answer, THE Answer_Reader SHALL evaluate `"[" + answer + "\n]"` in a fresh runtime with no bundle and a 200 ms budget.
2. WHEN the evaluated result holds exactly one element, THE Answer_Reader SHALL encode that element in the same way a result is encoded.
3. IF the evaluated result does not hold exactly one element, THEN THE Answer_Reader SHALL return the message `Type one value. Use [ ] for a list.`
4. IF the answer text has a syntax error, THEN THE Answer_Reader SHALL return a plain message.
5. WHEN a student submits one value whose text holds commas, such as the string literal `"10, 9, 2"` or the list `[10, 9, 2]`, THE Answer_Reader SHALL read the answer as one value.

### Requirement 13: Run every graded run twice behind a watchdog

**User Story:** As a student, I want each run to happen in a Worker with a watchdog and to be checked by running twice, so that a stuck run cannot freeze the page and an unstable function is not graded.

#### Acceptance Criteria

1. THE Sandbox_Worker SHALL be a module Web Worker that runs the Sandbox with `quickjs-emscripten-core` and `@jitl/quickjs-singlefile-browser-release-sync`.
2. WHEN QuickJS has loaded, THE Sandbox_Worker SHALL post a `"ready"` message once.
3. WHILE a single run is in flight, THE Function_Screen SHALL apply a 3 second watchdog.
4. IF the Sandbox_Worker does not answer a single run within 3 seconds, THEN THE Function_Screen SHALL terminate the Sandbox_Worker and start a new Sandbox_Worker.
5. WHEN the first run of a graded prediction times out, THE Function_Screen SHALL skip the second run.
6. THE Function_Screen SHALL run every graded prediction twice.
7. IF the two runs give different results, THEN THE Function_Screen SHALL show `This function gave two different answers. It is not graded.` and SHALL grade nothing.
8. WHEN the first run of a graded prediction times out, THE Function_Screen SHALL show `Stopped after 2 seconds. This input runs too long or forever.` in place of `This function gave two different answers. It is not graded.`
9. WHEN the first run of a graded prediction times out, THE Function_Screen SHALL grade nothing.

### Requirement 14: List the functions in a pack

**User Story:** As a student, I want the functions listed with the runnable ones first, so that I know which functions I can predict and why the others I cannot.

#### Acceptance Criteria

1. WHEN the page loads with `?pack=<name>`, THE Function_List SHALL fetch `/examples/<name>.json` from the page's own origin.
2. WHERE no `pack` value is given, THE Function_List SHALL load the Hand_Written_Pack.
3. THE Function_List SHALL show run functions first, then read functions.
4. FOR each read function, THE Function_List SHALL show the plain reason from the `why` field.
5. THE Function_List SHALL use the word "function" on screen and SHALL never use the word "room" on screen.
6. WHEN the page loads with a `pack` parameter whose value is empty, THE Function_List SHALL load the Hand_Written_Pack.
7. IF the `pack` value holds any character other than letters, digits, dashes and underscores, THEN THE Function_List SHALL show `Could not load "<name>". Check the name in the address.` with the `pack` value as <name> and SHALL not load the Hand_Written_Pack.
8. IF the pack cannot be fetched or cannot be read as a room pack, THEN THE Function_List SHALL show `Could not load "<name>". Check the name in the address.` with the `pack` value as <name> and SHALL not load the Hand_Written_Pack.

### Requirement 15: Predict and check one function

**User Story:** As a student, I want to type what a function returns and see the real answer beside mine, so that I learn the true behavior with the real values.

#### Acceptance Criteria

1. THE Function_Screen SHALL show the function code, the input and an answer box with a Check button.
2. WHEN a student presses Enter in the answer box, THE Function_Screen SHALL check the answer in the same way the Check button checks the answer.
3. WHEN a checked answer matches the code's result, THE Function_Screen SHALL show `Right` with a check mark in the color `#4fa3ff`.
4. WHEN a checked answer does not match the code's result, THE Function_Screen SHALL show `Not quite` with a cross mark in the color `#f5a524` and SHALL show `You said X. The code returned Y.` with the student's value as X and the code's result as Y.
5. WHEN a difference is found, THE Function_Screen SHALL show the Grader's `where`.
6. IF a run is stopped by the deadline, THEN THE Function_Screen SHALL show `Stopped after 2 seconds. This input runs too long or forever.`

### Requirement 16: Ship a hand written pack for smart

**User Story:** As a builder, I want a fixed room pack for the smart function committed first, so that the sandbox, the grader, the Worker and the function screen can be built and checked before the Analyzer exists.

#### Acceptance Criteria

1. THE Hand_Written_Pack SHALL be a committed file in `public/examples/` that matches the `RoomPack` type in structure.md.
2. THE Hand_Written_Pack SHALL include one `"run"` function for `smart` with a bundle that sets `globalThis.__room` to the function.
3. THE Hand_Written_Pack SHALL include the argument list literal `["wait..."]` as an input for the `smart` function.
4. THE Hand_Written_Pack SHALL write an empty `ghosts` list for the `smart` function.
5. THE Hand_Written_Pack SHALL use only repo relative paths.

### Requirement 17: Keep the engine offline and the page same origin

**User Story:** As a maintainer, I want the engine pure and the page limited to its own origin, so that the code cannot reach the network or the host outside the sandbox.

#### Acceptance Criteria

1. THE Encoder, the Grader and the Sandbox SHALL use no DOM, no Node APIs and no network.
2. THE Encoder, the Grader and the Sandbox SHALL import only relative paths and `quickjs-emscripten-core`.
3. THE Function_List and the Function_Screen SHALL fetch only `/examples/*.json` from the page's own origin.
4. THE Sandbox SHALL run repo code only inside QuickJS and SHALL never run repo code in plain Node.

### Requirement 18: Keep private paths out of the pack and the screen

**User Story:** As a student, I want no personal paths or names stored or shown, so that sharing a pack or a screen reveals nothing outside the project.

#### Acceptance Criteria

1. THE Analyzer SHALL write no absolute path, user name or email in the room pack.
2. THE Function_List and the Function_Screen SHALL show no absolute path, user name or email.
3. THE Analyzer SHALL write nothing from outside the analyzed repo folder in the room pack.
4. WHEN a file's Real path lies outside the repo folder, including through a symbolic link, THE Analyzer SHALL exclude that file and the file's content from the room pack.

### Requirement 19: Make results accessible and show invisible characters

**User Story:** As a student using a keyboard or a screen reader, I want results marked by shape and word with full keyboard access, so that I can use the function screen without relying on color.

#### Acceptance Criteria

1. THE Function_Screen SHALL mark a right result with a check mark and the word `Right` and SHALL mark a wrong result with a cross mark and the words `Not quite`.
2. THE Function_Screen SHALL use blue and orange for result states and SHALL never use red and green.
3. THE Function_List and the Function_Screen SHALL allow every action from the keyboard with a visible focus ring.
4. WHEN a result is shown, THE Function_Screen SHALL announce the result to a screen reader.
5. WHILE the operating system requests reduced motion, THE Function_Screen SHALL play no motion.
6. THE Function_Screen SHALL show invisible characters in a shown value, so that a non breaking space appears as a visible marker.
7. THE Function_Screen SHALL mark each Invisible character in a shown value with a marker unique to that character, so that two different Invisible characters look different.

### Requirement 20: Prove the slice with tests and scripts

**User Story:** As a maintainer, I want tests and scripts that prove the engine and the Analyzer, so that the slice is shown correct and stays correct.

#### Acceptance Criteria

1. THE Test_Suite SHALL include vitest tests for the Encoder, the Grader and the Sandbox.
2. THE Test_Suite SHALL include a fast-check property that `decode(encode(v))` equals `v` for generated values.
3. THE Test_Suite SHALL include a fast-check property that `grade(v, v)` is equal.
4. THE Test_Suite SHALL include a fast-check property that `grade` is symmetric.
5. THE Test_Suite SHALL include a test that a bundle calling `fetch` fails with a `ReferenceError` that names `fetch`.
6. THE Test_Suite SHALL include a test that `while(true){}` stops as a timeout within 2.5 seconds.
7. THE Test_Suite SHALL include a test that the answer `10, 9, 2` returns `Type one value. Use [ ] for a list.`
8. THE Test_Suite SHALL keep the existing cases in `tests/engine-guard.test.ts` and SHALL make those cases pass.
9. THE `npm test` script SHALL run `vitest run`.
10. THE package SHALL define an `analyze` script, a `demo:loop` script that runs the timeout test alone and a `demo:network` script that runs the fetch test alone.
11. THE `tsconfig.node.json` include list SHALL add `tools` and `tests` so that `tsc -b` checks those files.

### Requirement 21: Ship the crosscheck demo inputs file

**User Story:** As a demo host, I want a prepared inputs file for the crosscheck demo project, so that the Analyzer writes fixed inputs for the smart function and the topScores function.

#### Acceptance Criteria

1. THE feature SHALL create `examples/inputs/crosscheck-demo.json` with `startHere` set to an empty list and with `inputs` that map `src/components/kit/typo.ts#smart` to the two argument list literals `["wait..."]` and `["it's here"]` then map `src/lib/leaderboard.ts#topScores` to the two argument list literals `[[10, 9, 2]]` and `[[100, 25, 3]]`.

### Requirement 22: Keep dependency additions under the user's control

**User Story:** As a maintainer, I want any new package confirmed first, so that nothing is installed without my say.

#### Acceptance Criteria

1. WHERE a slice task needs esbuild, `quickjs-emscripten-core`, `@jitl/quickjs-singlefile-browser-release-sync`, `@jitl/quickjs-wasmfile-release-sync`, vitest or fast-check, THE feature SHALL ask the user to confirm the install with the package name, the reason and the size before the install.
2. IF a task needs any package outside that list, THEN THE feature SHALL ask the user to confirm the package before the install.

### Requirement 23: Satisfy the slice acceptance checks

**User Story:** As a maintainer, I want the stated end to end checks to pass, so that the slice is done.

#### Acceptance Criteria

1. WHEN `npm run analyze -- ../crosscheck-demo --out public/examples/local-crosscheck.json` runs, THE Analyzer SHALL print the summary line and SHALL write the room pack.
2. THE Analyzer SHALL not mark a function that imports through `"@/"` as using a package.
3. WHEN the page runs at `/?pack=local-crosscheck` with the `smart` function and the argument list `["wait..."]` and the student types the answer `"wait…"` including the double quotes with the ellipsis character U+2026 inside the quotes, THE Function_Screen SHALL grade the answer as `Right`.
4. WHEN the page runs at `/?pack=local-crosscheck` with the `smart` function and the argument list `["wait..."]` and the student types the answer `"wait..."` including the double quotes with three periods inside the quotes, THE Function_Screen SHALL grade the answer as `Not quite` and SHALL show both values.
5. THE slice SHALL pass `npm test`, `npx --no-install tsc -b` and `npm run lint`.
6. THE shipped code SHALL contain no `TODO`.

### Requirement 24: Record where each function starts

**User Story:** As a student, I want each function's line number and code to begin at the function's own statement, so that the line numbers I see match the lines in the file.

#### Acceptance Criteria

1. WHEN the Analyzer records a function, THE Analyzer SHALL set `line` to the file line, counted from 1, of the function's Statement start.
2. WHEN one or more comments sit above a function, including the comment `// ghost-run: planted`, THE Analyzer SHALL set `line` to the line of the Statement start below those comments.
3. WHEN the Analyzer records a function, THE Analyzer SHALL start `code` on the line of the Statement start, so that the first line of `code` is the first line of the statement.
4. WHEN one or more comments sit above a function, THE Analyzer SHALL leave those comments out of `code`.
5. WHEN the Analyzer records `topScores` from `src/lib/leaderboard.ts` in the crosscheck-demo repo, where line 1 is `// ghost-run: planted` and line 2 is `export function topScores(scores: number[]) {`, THE Analyzer SHALL set `line` to 2.
6. WHEN the Analyzer records `topScores` from `src/lib/leaderboard.ts` in the crosscheck-demo repo, THE Analyzer SHALL write `code` whose first line is `export function topScores(scores: number[]) {`.
