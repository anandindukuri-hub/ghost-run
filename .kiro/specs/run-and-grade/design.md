# Design Document

## Overview

This design builds the first slice of Ghost Run: turn a TypeScript project into a room pack, run one function safely inside QuickJS in the browser and grade a student's typed prediction by an exact value match. It covers four parts that the tasks build in this order:

1. The engine (`src/engine`): value encoding, the grader, the sandbox and the answer reader. Pure TypeScript shared by the app and the tools.
2. The player (`src/player`): the sandbox Worker, the run client with a watchdog, the function list and the function screen.
3. A hand written pack for `smart`, committed first so the engine and the screens can be built against a fixed pack before the Analyzer exists.
4. The Analyzer (`tools/analyze.ts`): walk the repo, find functions, resolve imports, decide the tier, bundle run functions and write the pack.

Build order matters. The sandbox, the grader, the Worker and the function screen are proven on the hand written pack first. The Analyzer comes last and produces packs of the same shape.

Out of scope for this slice: ghosts, the flip, the mirror, the brief, the MCP server, local mode and hooks. Every Room gets an empty `ghosts` list, as the data contract in structure.md requires.

### Key research findings

- Node 24.20 ships `path.matchesGlob(path, pattern)` as a stable function. It matched `src/**/*.ts` and exact paths in a quick check in this repo. The Analyzer uses it for the `.ghost-run/ignore` globs, so no glob package is needed.
- The demo repo at `../crosscheck-demo` has `tsconfig.json` with `compilerOptions.paths` mapping `@/*` to `./src/*`. Many files import `@/components/kit/typo`. The Analyzer must treat `@/` as the repo's own import so those functions are not marked as using a package.
- `smart` in `src/components/kit/typo.ts` is pure string work (replace calls with regular expressions). It has no imports, so its bundle is a single standalone function. That is why it is the hand written pack.
- `topScores` in `src/lib/leaderboard.ts` is the planted function. Line 1 is `// ghost-run: planted` and line 2 is `export function topScores(scores: number[]) {`. Its recorded `line` must be 2 and its `code` must start at line 2.

## Architecture

```mermaid
flowchart LR
  subgraph tools["tools/ (Node only)"]
    AN["analyze.ts"]
    TS["typescript compiler API"]
    EB["esbuild"]
    NS["node-sandbox.ts<br/>(wasmfile variant)"]
  end
  subgraph engine["src/engine/ (pure)"]
    EC["encode.ts"]
    GR["grade.ts"]
    SB["sandbox.ts"]
    AR["answer.ts"]
    IV["invisible.ts"]
    TY["types.ts"]
  end
  subgraph player["src/player/ (React + Worker)"]
    WK["sandbox.worker.ts<br/>(singlefile browser variant)"]
    RN["runner.ts (watchdog, double run)"]
    FL["FunctionList.tsx"]
    FS["FunctionScreen.tsx"]
    PK["pack.ts"]
    SV["showValue.ts"]
    CP["copy.ts"]
  end
  PACKS[("public/examples/*.json")]
  NT["Node tests<br/>(vitest)"]

  AN --> TS
  AN --> EB
  AN --> TY
  AN -. optional later .-> NS
  NT --> NS
  NS --> SB
  AN --> PACKS
  PK --> PACKS
  WK --> SB
  SB --> EC
  AR --> EC
  GR --> IV
  SV --> IV
  RN --> WK
  FS --> RN
  FS --> GR
  FS --> SV
  FL --> PK
  FS --> CP
```

Boundaries that never bend:

- `src/engine` uses no DOM, no Node APIs and no network. It imports only relative paths (with the `.ts` extension) and `quickjs-emscripten-core`. This keeps the engine shared by the Worker and by Node tests with no change.
- Repo code runs only inside QuickJS. In the browser it runs in the Worker. In Node it runs through the same `sandbox.ts` loaded with the wasmfile variant. Repo code never runs in plain Node.
- The page fetches only `/examples/*.json` from its own origin.
- The Analyzer writes nothing into the analyzed repo. It only reads it.

### Why a Worker and why QuickJS runs there

The Worker keeps QuickJS off the main thread, so a slow or stuck run never freezes the page. The answer reader also runs in the Worker, so the main thread never loads QuickJS at all. The page talks to the Worker by messages and holds a watchdog that can terminate and restart a stuck Worker.

## Components and Interfaces

### src/engine/types.ts

Holds the data contract types from structure.md so the app and the tools share one source: `RoomPack`, `Room`, `Ghost`, `DefenseBug` and `RuleId`. Type only. No logic.

### src/engine/encode.ts

```ts
export const ENC_SNIPPET: string;            // JS source that defines __enc(value) inside the sandbox
export function decode(text: string): unknown;
export const FN_VALUE: unique symbol-like marker; // what decode returns for { "$t": "fn" }
```

- `ENC_SNIPPET` is a string of JavaScript. The sandbox evaluates it, which defines a global `__enc(value)` that returns tagged JSON text. The snippet uses only language built-ins, so it is safe inside QuickJS.
- `decode(text)` runs outside the sandbox and rebuilds a real JavaScript value from the tagged text, including `undefined`, `NaN`, `-0`, `Infinity`, `-Infinity`, array holes, `Map`, `Set`, `Date` and `BigInt`.
- A function decodes to `FN_VALUE`, a single frozen marker the grader recognizes as the function kind.

### src/engine/grade.ts

```ts
export type GradeResult = { equal: boolean; where?: string };
export function grade(expected: unknown, answer: unknown): GradeResult;
```

Compares two decoded values and reports the first path that differs. See Data Models for the walk, the kind check, the number rule and the path format.

### src/engine/invisible.ts

```ts
export function showInvisible(text: string): string;  // replace invisible characters with unique visible markers
```

One table shared by the grader (for `where`) and by the screen (for shown values), so a value looks the same in both places.

### src/engine/sandbox.ts

```ts
import type { QuickJSWASMModule } from "quickjs-emscripten-core";
import { shouldInterruptAfterDeadline } from "quickjs-emscripten-core";

export type RunOptions = {
  bundle: string;
  args: string;          // argument list literal text, for example ["wait..."]
  timeoutMs?: number;    // default 2000
  memoryBytes?: number;  // default 64 * 1024 * 1024
  stackBytes?: number;   // default 96 * 1024
};
export type RunResult =
  | { ok: true; value: string; ms: number }   // value is tagged JSON text
  | { ok: false; kind: "timeout" | "memory" | "error"; message: string };

export function runInSandbox(quickjs: QuickJSWASMModule, opts: RunOptions): RunResult;
```

The caller loads a QuickJS module once from a variant and passes it in. The Worker uses the singlefile browser variant. Node tests load the wasmfile variant through `tools/node-sandbox.ts`. See Data Models for the run sequence and the error mapping.

### src/engine/answer.ts

```ts
export type ReadResult =
  | { ok: true; value: string }   // tagged JSON text for exactly one value
  | { ok: false; message: string };

export function readAnswer(quickjs: QuickJSWASMModule, answer: string): ReadResult;
```

Reads the student's typed text as one value. It evaluates `"[" + answer + "\n]"` in a fresh runtime with no bundle and a 200 ms budget, checks for exactly one element and encodes that element with the same `__enc` a run uses.

### src/player/sandbox.worker.ts

A module Web Worker. It imports `newQuickJSWASMModuleFromVariant` from `quickjs-emscripten-core` and the variant `@jitl/quickjs-singlefile-browser-release-sync`, builds the module once, then posts `{ type: "ready" }`. It handles `run` and `read` messages by calling `runInSandbox` and `readAnswer`, then posts the result back with the same `id`.

### src/player/runner.ts

Owns one Worker, the ready state, a map of pending requests by id, the 3 second watchdog, the restart and the double run rule. See the Worker protocol in Data Models.

### src/player/pack.ts

Loads and validates a pack. Holds the pack name rule, the fetch, the light shape check and the "Could not load" message text.

### src/player/showValue.ts

Turns a decoded value into display text for the screen, using `showInvisible` so invisible characters appear as markers.

### src/player/copy.ts

Holds any marketing words on screen (the app name and one tagline). Kept here per the tech rule so marketing words live in one file.

### src/player/FunctionList.tsx and src/player/FunctionScreen.tsx

The two screens. See Correctness Properties and Error Handling for wording. The quality tokens cover color, type and spacing.

### tools/analyze.ts and helpers

`analyze.ts` is the entry. It is split into small helper modules so each file is named for what it does:

- `tools/walk.ts`: list source files, apply the skip rules and the ignore globs, check real paths.
- `tools/parse.ts`: read a file with `ts.createSourceFile` and find top-level functions with their facts.
- `tools/imports.ts`: read `tsconfig.json` with the compiler API and resolve an import to the repo's own file, a package or "outside the repo".
- `tools/tier.ts`: detect read conditions in a function and propagate them across the call graph.
- `tools/bundle.ts`: bundle a run function with esbuild and the stand-in plugin.
- `tools/pack.ts`: read prepared inputs, assemble the `RoomPack` and write it.
- `tools/node-sandbox.ts`: load the wasmfile variant once with `newQuickJSWASMModuleFromVariant` and `@jitl/quickjs-wasmfile-release-sync`, cache the module and expose helpers that call `runInSandbox` and `readAnswer`. Every Node test that needs QuickJS (the sandbox tests, the answer reader tests including Property 12 and any tool test) loads QuickJS through it. It imports no Node built in module, so a test under `src/engine` that imports it still type checks under `tsconfig.app.json`, which has no Node types. The engine guard in `tools/engine-guard.ts` exempts `.test.ts` files, so an engine test may import it. The Analyzer does not call it in this slice (see the outputs decision in Data Models). Spec 2 reuses it to fill `outputs`.

## Data Models

### The tagged value encoding

Values cross the sandbox boundary as a string of tagged JSON. A finite number that is not `-0`, a string, a boolean and `null` encode as plain JSON. Everything unusual becomes an object with a `$t` tag.

| Value | Encoded form |
| --- | --- |
| `undefined` | `{"$t":"undef"}` |
| `NaN` | `{"$t":"num","v":"NaN"}` |
| `Infinity` | `{"$t":"num","v":"Inf"}` |
| `-Infinity` | `{"$t":"num","v":"-Inf"}` |
| `-0` | `{"$t":"num","v":"-0"}` |
| `BigInt` | `{"$t":"big","v":"123"}` (decimal text) |
| `Date` | `{"$t":"date","v":1767225600000}` or `{"$t":"date","v":"NaN"}` for an invalid date |
| `Map` | `{"$t":"map","v":[[encKey,encVal], ...]}` |
| `Set` | `{"$t":"set","v":[encVal, ...]}` |
| function | `{"$t":"fn"}` |
| array with holes | `{"$t":"arr","len":N,"v":[[index,enc], ...]}` listing present indices only |
| plain object | plain JSON object, each value encoded |
| plain object whose own keys include `"$t"` | `{"$t":"obj","v":{ ...encoded entries }}` |

Notes:

- An array is emitted as plain JSON only when it has no holes. An array with any hole uses the `"$t":"arr"` form, which lists present indices. A hole is then an index that is absent. A present element set to `undefined` appears as `{"$t":"undef"}` at its index. This keeps a hole and an `undefined` element apart.
- A plain object collides with the scheme only when it has an own key named `"$t"`. In that one case it is wrapped as `{"$t":"obj","v":...}`, so decode can tell a tag from real data. Every other plain object stays plain JSON.
- `decode` reverses the table. A `Date` becomes a real `Date`, a `Map` a real `Map`, a `Set` a real `Set`, a `BigInt` a real `bigint` and a function becomes `FN_VALUE`.

### The grader walk

`grade(expected, answer)` returns `{ equal, where }`. `where` is the first path that differs. The path starts empty at the root, appends `[i]` for an array index and `.name` for an object key. Invisible characters in a key go through `showInvisible`.

Kind is one of: number, bigint, string, boolean, null, undefined, array, object (a plain object), map, set, date, function. If the two kinds differ the values are not equal. Then `where` is the current path.

Rules within a kind:

- number: `NaN` equals `NaN`. `-0` equals `0`. When the two numbers are both integers they must be exactly equal. When at least one is not an integer they are equal if they match within one part in a billion, that is `abs(a - b) <= 1e-9 * max(1, abs(a), abs(b))`.
- bigint: exact equal.
- string and boolean: strict equal.
- null and undefined: equal to the same kind only.
- array: same length. A hole is equal only to a hole at the same index. Other elements recurse. Path appends `[i]`.
- object: compare the set of own keys with no regard to order. A missing key differs from a key set to `undefined`. Values recurse. Path appends `.name`.
- map: same size. For every key in `expected`, `answer` has an equal key with an equal value, with no regard to order. If exactly one side is a `Map` the values differ (caught by the kind check).
- set: same size. Every member of `expected` has an equal member in `answer`, with no regard to order. If exactly one side is a `Set` the values differ (caught by the kind check).
- date: compare `getTime()`. Two invalid dates (`NaN` time) are equal.
- function: two `FN_VALUE` markers are equal.

### The invisible marker table

`showInvisible` replaces each invisible character with a unique visible marker. The ordinary space U+0020 is left as is, because a shown value is quoted in a monospace font. The same table serves the grader `where` and the screen, so they always match.

| Character | Marker |
| --- | --- |
| non breaking space U+00A0 | `<NBSP>` |
| tab U+0009 | `<TAB>` |
| line feed U+000A | `<LF>` |
| carriage return U+000D | `<CR>` |
| zero width space U+200B | `<ZWSP>` |
| zero width non joiner U+200C | `<ZWNJ>` |
| zero width joiner U+200D | `<ZWJ>` |
| byte order mark U+FEFF | `<BOM>` |
| any other Unicode space or control character | `<U+XXXX>` with the code point in hex |

The generic `<U+XXXX>` form uses the exact code point, so every invisible character maps to a distinct marker. Two different invisible characters never share a marker.

### The sandbox run sequence

```mermaid
sequenceDiagram
  participant C as caller
  participant S as sandbox.ts
  participant Q as QuickJS runtime
  C->>S: runInSandbox(quickjs, { bundle, args })
  S->>Q: newRuntime, newContext
  S->>Q: setMemoryLimit, setMaxStackSize
  S->>Q: setInterruptHandler(deadline = now + timeoutMs)
  S->>Q: eval prelude (freeze Date, seed Math.random)
  S->>Q: eval ENC_SNIPPET (defines __enc)
  S->>Q: eval bundle (sets globalThis.__room)
  S->>Q: eval __enc(__room.apply(null, <args>))
  alt success
    Q-->>S: tagged JSON string
    S-->>C: { ok: true, value, ms }
  else interrupt, memory or throw
    Q-->>S: error
    S-->>C: { ok: false, kind, message }
  end
  S->>Q: dispose context and runtime
```

Details:

- A fresh runtime and context are made for each run, then disposed in a `finally`, so no handle leaks.
- The deadline interrupt uses `shouldInterruptAfterDeadline(Date.now() + timeoutMs)`. The memory limit and the stack limit are set on the runtime.
- The default stack limit is 96 KB so that QuickJS stops deep recursion before the host's own stack runs out, which in a Chrome Worker is only about 500 KB. Recursion past about 510 levels then stops inside QuickJS with `InternalError: stack overflow` and `kind: "error"`.
- The prelude is plain JavaScript evaluated inside the context. It redefines `Date` so `Date.now()` returns the fixed epoch 1767225600000 (2026-01-01T00:00:00Z) and `new Date()` with no arguments returns a date at that epoch, while `new Date(x)` with arguments keeps the normal behavior. It replaces `Math.random` with a small seeded generator (a fixed seed), so runs are repeatable. The prelude installs no host function.
- `args` is the argument list literal text. It is spliced into the eval string `__enc(__room.apply(null, <args>))`, which is safe because it runs inside QuickJS.
- `value` is the tagged JSON text. The caller decodes it with `decode`. This keeps `decode` outside the sandbox.
- Error mapping: a deadline interrupt becomes `kind: "timeout"`. An out of memory error becomes `kind: "memory"`. Any other throw becomes `kind: "error"`. The message is built as `name + ": " + message`, for example `ReferenceError: 'fetch' is not defined`. The sandbox never installs `fetch`, timers or any host function, so a bundle that calls `fetch` throws a `ReferenceError` that names `fetch`.
- Host failure: the host itself can fail during a run, for example when its own stack runs out on very deep nesting. Then `runInSandbox` throws instead of returning a result. It marks that QuickJS module as broken. It does not dispose the context or the runtime, because freeing the runtime then aborts on the objects the failed run left behind. Every later call with that module throws at once, so the caller must load QuickJS again. In Node, `runBundle` in `tools/node-sandbox.ts` drops its cached module and throws the error again, so the next run loads a fresh QuickJS. The Worker (task 8.2) catches the throw, loads QuickJS again and reports the run as `kind: "error"` with the error's message. The page then gets an answer at once and does not wait for its 3 second watchdog.

### The answer reader

`readAnswer` builds this code and evaluates it in a fresh runtime with no bundle and a 200 ms budget, after the encode snippet:

```
(function () {
  const a = [ <answer>
  ];
  return a.length === 1 ? "1:" + __enc(a[0]) : "n:" + a.length;
})()
```

- A result that starts with `1:` means one value. The reader returns `{ ok: true, value: <rest> }`.
- A result that starts with `n:` means the text was not one value. The reader returns `{ ok: false, message: "Type one value. Use [ ] for a list." }`.
- A syntax error or any throw returns `{ ok: false, message }` with a plain message built from the error name and text.
- Because the whole answer is read as one array element, a value whose text holds commas, such as the string `"10, 9, 2"` or the list `[10, 9, 2]`, reads as one value. The bare text `10, 9, 2` reads as three elements, so it returns the "Type one value" message.

### The Worker protocol and the run client

Messages:

- Worker to page: `{ type: "ready" }` once, after QuickJS has loaded.
- Page to Worker: `{ type: "run", id, bundle, args }` or `{ type: "read", id, answer }`.
- Worker to page: `{ type: "result", id, result }` where `result` is a `RunResult` or a `ReadResult`.

The run client in `runner.ts`:

```mermaid
flowchart TD
  A["runGraded(bundle, args)"] --> B["run #1 with 3s watchdog"]
  B -->|watchdog fires| T1["terminate Worker, start new one, treat as timeout"]
  B -->|result| C{"kind is timeout?"}
  C -->|yes| STOP["show the stop message, grade nothing"]
  C -->|no| D["run #2 with 3s watchdog"]
  D -->|watchdog fires| T1
  D -->|result| E{"run #1 equals run #2?"}
  E -->|no| TWO["show two different answers, grade nothing"]
  E -->|yes| Y["decode result = Y, grade the student answer against Y"]
```

- The 3 second watchdog covers each single run. If the Worker does not answer within 3 seconds the client terminates the Worker, starts a new one and treats that run as a timeout. This catches a Worker that is stuck below the 2 second sandbox deadline, for example a native hang.
- Every graded prediction runs twice. If the first run times out the client skips the second run and shows the stop message.
- Two results are equal when both are `ok` with decoded values that grade equal. They are also equal when both are the same failure kind with the same message. If the two runs differ the client shows "This function gave two different answers. It is not graded." and grades nothing.
- When the two runs agree and are `ok`, the decoded value is the code's result Y. The client reads the student answer with `readAnswer`, then calls `grade(Y, studentValue)`.

### The hand written pack

File: `public/examples/smart.json`. The default pack when `?pack=` is absent or empty is `smart`, so the page loads `/examples/smart.json`.

Shape (matches `RoomPack`):

```json
{
  "repo": "crosscheck-demo",
  "generatedAt": "2026-01-01T00:00:00.000Z",
  "rooms": [
    {
      "id": "src/components/kit/typo.ts#smart",
      "file": "src/components/kit/typo.ts",
      "name": "smart",
      "line": 4,
      "code": "export function smart(s: string): string {\n  return s\n    .replace(/\\.\\.\\./g, \"\\u2026\")\n    .replace(/(\\w)'(\\w)/g, \"$1\\u2019$2\")\n    .replace(/(^|[\\s([{-])'/g, \"$1\\u2018\")\n    .replace(/'/g, \"\\u2019\")\n    .replace(/(^|[\\s([{-])\"/g, \"$1\\u201c\")\n    .replace(/\"/g, \"\\u201d\");\n}",
      "tier": "run",
      "usedBy": 0,
      "params": [{ "name": "s", "type": "string" }],
      "returns": "string",
      "bundle": "(() => { function smart(s){ return s.replace(/\\.\\.\\./g,\"\\u2026\").replace(/(\\w)'(\\w)/g,\"$1\\u2019$2\").replace(/(^|[\\s([{-])'/g,\"$1\\u2018\").replace(/'/g,\"\\u2019\").replace(/(^|[\\s([{-])\"/g,\"$1\\u201c\").replace(/\"/g,\"\\u201d\"); } globalThis.__room = smart; })();",
      "inputs": ["[\"wait...\"]"],
      "ghosts": []
    }
  ]
}
```

- `smart` is pure string work, so its bundle is one standalone function that sets `globalThis.__room`. This matches the shape the Analyzer produces for a run function.
- `outputs` is left unset. The screen runs the bundle twice to get the code's result, so the pack does not need stored outputs.
- `line` is 4 because the `smart` statement starts on line 4 of `typo.ts` (two comment lines then a blank line then the function). The Analyzer records the same line from the Statement start.

### Pack loading and validation

- The pack name must match `^[A-Za-z0-9_-]+$`. An absent or empty `pack` loads the default `smart`.
- A name with any other character shows `Could not load "<name>". Check the name in the address.` with the raw `pack` value as `<name>`. It does not load the default.
- The page fetches `/examples/<name>.json` from its own origin. A failed fetch or a body that does not pass the light shape check shows the same "Could not load" message and does not load the default.
- The light shape check: the body is an object, `repo` is a string, `rooms` is an array and each room has `id`, `file`, `name`, `line`, `code`, `tier`, `params`, `inputs` and `ghosts` of the right basic types.

### The Analyzer pipeline

```mermaid
flowchart TD
  W["walk files<br/>skip rules + ignore globs + real path check"] --> P["parse each file<br/>ts.createSourceFile, find functions"]
  P --> I["resolve imports<br/>tsconfig paths, own vs package vs outside the repo"]
  I --> G["call graph by name across files"]
  G --> TI["decide tier<br/>read conditions + propagation"]
  TI --> PL["planted marker"]
  PL --> B["bundle run functions with esbuild + stand-in plugin"]
  B --> IN["read prepared inputs"]
  IN --> WP["write RoomPack, repo relative paths"]
  WP --> SM["print the summary line"]
```

- Walk: recurse the repo with Node file APIs. Skip `node_modules`, `dist`, `build`, `.next`, `coverage`, test files (names with `.test.` or `.spec.`), config files (for example `tsconfig*.json`, `package.json`, `*.config.*`, `next.config.*`, `vitest.config.*`, dotfiles that end in `rc`), symbolic links (checked with `lstat`) and files over 200 KB. Skip every path that matches a glob in `<repo>/.ghost-run/ignore`, matched with `path.matchesGlob`. Check each file's real path with `fs.realpathSync` and exclude any file whose real path is outside the repo's real root, including through a symbolic link.
- A call into a skipped file counts as a call to the network. The function's reason is the same plain reason used for a network call. The reason never names the skipped file.
- Parse: `ts.createSourceFile` with no type checking. Find function declarations, `const` arrow functions and function expressions assigned to a `const`. For each, record the repo relative file, the name, the line, the code, the params (name and type text) and the return type text (or `"unknown"` when absent).
- Statement start: `line` and `code` begin at the function's own statement. For an exported function the statement starts at the `export` keyword. For a `const` arrow or function expression the statement starts at the `const` statement, with any `export` included. Leading comments are left out. This uses the node's start without leading trivia (`node.getStart(sourceFile)` on the statement node), so the comment `// ghost-run: planted` is not part of `code` and does not shift `line`.
- usedBy: count other top-level functions in the repo that call the function by name, found from call expressions in the AST. Name collisions across files are counted together in this slice, which is a known limit.
- Imports: read `tsconfig.json` with `ts.readConfigFile` then `ts.parseJsonConfigFileContent`, which accepts comments and trailing commas. An import is the repo's own when it is relative or matches a `compilerOptions.paths` pattern (for example `@/*` maps to `src/*`). When there is no `tsconfig.json` only relative imports are the repo's own. Every other bare import and every `node:` import is a package, whether or not `node_modules` exists. An import whose resolved real path lies outside the repo is a package named `"outside the repo"`. The same resolution feeds the call graph and the esbuild bundling.
- Tier: a function is `"read"` with a plain reason when its own body or any repo function it reaches through the call graph across files uses a call into a package, JSX, `async`, `await`, React hooks, state setters, the DOM, `window`, `fetch`, another network call, files, timers, `Intl`, a `toLocale` method, `localeCompare`, `new Date` with arguments, `Date.parse`, `Math.random`, `crypto` or a local time getter from `getMonth`, `getDate`, `getDay`, `getHours` and `getFullYear`. A function whose file calls a package while the file loads is also `"read"`. Otherwise it is `"run"`. The `why` field is written only for `"read"`, in plain words that never name a skipped file. Plain reasons come from a fixed small map, for example "uses a package", "calls the network", "needs a browser", "uses the current time", "uses random", "uses async code" and "uses JSX".
- Planted: when the line directly above the statement holds `// ghost-run: planted`, set `planted` to `true`. Otherwise leave `planted` unset.
- Bundle: for each `"run"` function, bundle with the esbuild Node API using `format: "iife"`, `target: "es2020"` and `platform: "neutral"`, from a small virtual entry that imports the target function and sets `globalThis.__room` to it. An esbuild plugin:
  - replaces every package import and every `node:` import with a stand-in module whose properties are getters that return functions that throw `Error("needs <package>")` only when called,
  - gives imports of skipped files the same stand-in,
  - turns CSS, image and JSON imports into empty modules,
  - appends an export for the target function when its file does not export it,
  - resolves the repo's own imports, including path aliases, to real files.
  A function whose bundle fails becomes `"read"` with the reason `"could not be bundled"`. One failure never stops the Analyzer; the others continue.
- Prepared inputs: when `examples/inputs/<repo folder name>.json` exists in this repo, read the prepared inputs per room and place them first in file order. When it is absent, write no prepared inputs and finish with no error. A room with no inputs gets an empty `inputs` list. The repo folder name is the base name of the analyzed repo path.
- Write: build a `RoomPack` with `repo` set to the repo folder name, `generatedAt` as an ISO time and only repo relative paths. Write an empty `ghosts` list for every room. Write to the `--out` path. Write no absolute path, user name or email. Write nothing from outside the analyzed repo.
- Summary line: one line with the count of files read, functions found, top-level functions, run functions, read functions, run functions with 4 or more lines and the top read reasons. When every count is zero, print each count as 0.

### The outputs decision for this slice

The Analyzer leaves `outputs` unset on every room in this slice. The screen computes the code's result Y by running the bundle twice in the sandbox, so stored outputs are not needed to grade. Filling `outputs` would mean running repo code, which may happen only inside QuickJS, never in plain Node. In this slice the Node tests load QuickJS through `tools/node-sandbox.ts`. The Analyzer does not call it yet. Spec 2 reuses it to fill `outputs` through the same `sandbox.ts` with the wasmfile variant. Keeping outputs out holds this slice in scope and keeps the rule that repo code runs only inside QuickJS.

### Configuration changes

- `vite.config.ts`: add `worker: { format: "es" }` so the module Worker builds as ES.
- `tsconfig.node.json`: set `include` to `["vite.config.ts", "tools", "tests"]` so `tsc -b` checks the tools and the tool tests. Add `"exclude": ["tests/fixtures"]` so the fixture repo and its package import never break `tsc -b`. `tsconfig.app.json` includes only `src`, so it never sees the fixtures.
- `package.json` scripts: add `"analyze": "node tools/analyze.ts"`, `"test": "vitest run"`, `"demo:loop"` that runs the timeout test alone and `"demo:network"` that runs the fetch test alone, both with `vitest run -t "<test name>"`. Keep `dev`, `build`, `lint` and `preview`.
- Tests: vitest picks up `*.test.ts` next to modules under `src` and the tool tests under `tests`. Engine and tool tests run in the Node environment. Those that need QuickJS load it through `tools/node-sandbox.ts`, which uses the wasmfile variant. `.oxlintrc.json` gets `"ignorePatterns": ["tests/fixtures/**"]`. The installed oxlint 1.96.0 supports `ignorePatterns` in the config file, with gitignore style patterns rooted at the folder of the config file. The code stays erasable TypeScript with no enum, namespace or parameter property.

## Correctness Properties

A property is a characteristic or behavior that should hold true across all valid executions of a system, essentially a formal statement about what the system should do. Properties serve as the bridge between human readable specifications and machine verifiable correctness guarantees.

These properties cover the pure engine (encode, decode, grade, the answer reader and the invisible marker) and the pack name rule. Each runs with a property based testing library across many generated inputs. The sandbox kinds, the fetch block and the double run rule are proven by example and edge case tests instead, because they need QuickJS or a Worker and their behavior does not vary usefully across many random inputs (see the Testing Strategy).

### Property 1: Encode round trip

For any value `v` drawn from the full value space, including `undefined`, `NaN`, `-0`, `Infinity`, `-Infinity`, arrays with holes, `Map`, `Set`, `Date`, `BigInt`, nested mixes and plain objects that themselves hold a `"$t"` key, decoding the encoded form gives back a value that grades equal to `v`.

**Validates: Requirements 9.3, 9.5**

### Property 2: Grade is reflexive

For any decoded value `v`, `grade(v, v).equal` is true. This also shows `NaN` equals `NaN`, equal dates compare equal and equal `Map` or `Set` collections compare equal.

**Validates: Requirements 10.1, 10.2, 10.8, 10.11, 10.17**

### Property 3: Grade is symmetric

For any two decoded values `a` and `b`, `grade(a, b).equal` equals `grade(b, a).equal`.

**Validates: Requirements 10.1**

### Property 4: Float tolerance for non integers

For any non integer number `x` and any `delta` with `abs(delta) <= 1e-9 * max(1, abs(x))`, `grade(x, x + delta).equal` is true. For a `delta` clearly larger than that bound it is false.

**Validates: Requirements 10.4**

### Property 5: Plain object key order does not matter

For any plain object `o`, grading `o` against the same object with its keys in a different order is equal.

**Validates: Requirements 10.5**

### Property 6: Missing key differs from an undefined key

For any plain object `o` and any own key `k` of `o`, grading the object with `k` set to `undefined` against the object with `k` removed is not equal.

**Validates: Requirements 10.6**

### Property 7: Array holes differ from undefined

For any array that has at least one hole, grading it against the same array with each hole filled with `undefined` is not equal. Grading it against a copy with the same holes at the same indexes is equal.

**Validates: Requirements 10.7, 10.14**

### Property 8: Map and Set order does not matter

For any `Map`, grading it against the same entries in a different order is equal. For any `Set`, grading it against the same members in a different order is equal.

**Validates: Requirements 10.8, 10.11**

### Property 9: Different kinds are never equal

For any two values whose kinds differ, where a kind is one of number, `BigInt`, string, boolean, `null`, `undefined`, array, plain object, `Map`, `Set`, `Date` or function, `grade(a, b).equal` is false. This includes a `Map` against a non `Map` and a `Set` against a non `Set`.

**Validates: Requirements 10.12, 10.13, 10.16**

### Property 10: Negative zero equals zero

For any position in a value, `-0` grades equal to `0`.

**Validates: Requirements 10.3**

### Property 11: Invisible markers are injective

For any two distinct invisible characters `a` and `b`, `showInvisible(a)` differs from `showInvisible(b)`. `showInvisible` leaves the ordinary space U+0020 unchanged. The same function serves the grader `where` and the screen.

**Validates: Requirements 10.10, 10.15, 19.6, 19.7**

### Property 12: Answer reader single value round trip

For any generated value printed as a single JavaScript literal, reading that text with the answer reader gives exactly one value whose decoded form grades equal to the original.

**Validates: Requirements 12.2, 12.5**

### Property 13: Pack name rejection

For any string that holds a character other than a letter, a digit, a dash or an underscore, loading a pack with that name returns `Could not load "<name>". Check the name in the address.` and does not load the default pack.

**Validates: Requirements 14.7**

## Error Handling

| Where | Condition | Behavior |
| --- | --- | --- |
| Sandbox | run passes the 2 second deadline | return `{ ok: false, kind: "timeout", message }` |
| Sandbox | run passes the memory limit | return `{ ok: false, kind: "memory", message }` |
| Sandbox | bundle throws, for example calls `fetch` | return `{ ok: false, kind: "error", message }` with `name: message`, for example `ReferenceError: 'fetch' is not defined` |
| Sandbox | any outcome | dispose the context and the runtime in a `finally`, leak no handle |
| Sandbox | the host itself fails during a run, for example its own stack runs out | throw instead of returning a result, mark that QuickJS module as broken, do not dispose the context or the runtime. Every later call with that module throws. The Worker loads QuickJS again and reports the run as `kind: "error"` with the error's message |
| Answer reader | text is not exactly one value | return `{ ok: false, message: "Type one value. Use [ ] for a list." }` |
| Answer reader | syntax error or a throw | return `{ ok: false, message }` in plain words from the error name and text |
| Runner | Worker does not answer a single run within 3 seconds | terminate the Worker, start a new one, treat the run as a timeout |
| Runner | first graded run times out | skip the second run, show `Stopped after 2 seconds. This input runs too long or forever.`, grade nothing |
| Runner | the two graded runs differ | show `This function gave two different answers. It is not graded.`, grade nothing |
| Pack loading | name has a character outside the allowed set | show `Could not load "<name>". Check the name in the address.`, do not load the default |
| Pack loading | fetch fails or the body is not a room pack | show `Could not load "<name>". Check the name in the address.`, do not load the default |
| Function screen | run stopped by the deadline | show `Stopped after 2 seconds. This input runs too long or forever.` |
| Analyzer | one function's bundle fails | set that function to `"read"` with the reason `"could not be bundled"`, continue with the rest |
| Analyzer | `examples/inputs/<repo folder name>.json` is absent | write no prepared inputs, finish with no error |
| Analyzer | a file's real path is outside the repo | exclude the file and its content from the pack |

All messages on screen use plain words and no absolute path, user name or email. Results are announced to a screen reader through an `aria-live` region. The screen uses a shape and a word for each state, blue for a right result and orange for a wrong result, never red and green. Every action works from the keyboard with a visible focus ring. No motion plays when the operating system asks for reduced motion.

## Testing Strategy

The slice uses two kinds of automated tests plus a short list of manual acceptance checks. Property tests cover universal laws across many inputs. Unit, example and edge tests cover concrete behavior, security and the pieces that need QuickJS or a Worker. Property tests use a property based testing library and run at least 100 iterations each. Each property test carries a tag comment in this format: `Feature: run-and-grade, Property {number}: {property text}`.

### Property tests (fast-check, 100 or more iterations)

Placed next to their module as `encode.test.ts`, `grade.test.ts`, `answer.test.ts`, `invisible.test.ts` and in `tests/` for the pack name rule when it is tool side, otherwise next to `pack.ts`.

- Property 1 encode round trip: a custom arbitrary builds values that include every special case and plain objects with a `"$t"` key. Assert `grade(decode(encodeHost(v)), v).equal`. A host side encoder mirrors `__enc` so the property needs no sandbox.
- Property 2 grade reflexive, Property 3 grade symmetric: over the same value arbitrary.
- Property 4 float tolerance, Property 5 key order, Property 6 missing vs undefined key, Property 7 holes vs undefined, Property 8 Map and Set order, Property 9 different kinds, Property 10 negative zero: each a focused arbitrary as the property describes.
- Property 11 invisible markers injective: over a set of invisible characters plus random code points.
- Property 12 answer reader round trip: a literal printer prints a generated value, `readAnswer` reads it back. This test loads QuickJS through `tools/node-sandbox.ts`.
- Property 13 pack name rejection: over strings with a character outside the allowed set.

### Unit, example and edge tests

- Encoder: a function encodes to `{"$t":"fn"}` and decodes to `FN_VALUE` (9.4). A plain object with a real `"$t"` key round trips (9.5).
- Grader: known mismatches assert the exact `where` path, including a key with a non breaking space shown through the marker (10.9, 10.10).
- Sandbox (Node, QuickJS loaded through `tools/node-sandbox.ts`): a normal bundle returns `ok` with the expected encoded value (11.5). `while(true){}` returns `kind: "timeout"` within 2.5 seconds (11.6, 20.6). A throwing bundle returns `kind: "error"` with a readable message (11.8). A bundle that calls `fetch` returns `kind: "error"` with a `ReferenceError` that names `fetch` (11.10, 17.4, 20.5). A large allocation returns `kind: "memory"` (11.7).
- Answer reader (Node, QuickJS loaded through `tools/node-sandbox.ts`): `10, 9, 2` returns `Type one value. Use [ ] for a list.` (12.3, 20.7). A broken literal returns a plain message (12.4). The string `"10, 9, 2"` and the list `[10, 9, 2]` each read as one value (12.5).
- Node sandbox loader (`tests/node-sandbox.test.ts`): it loads the module once and reuses it, so two calls get the same module. A small bundle runs to an `ok` result.
- Runner (with a stub Worker): two equal results grade, two different results show the two different answers message and grade nothing, a first timeout skips the second run (13.5, 13.6, 13.7).
- Pack loading: default when absent or empty, a good name fetches, a bad name and a failed fetch show the Could not load message (14.1, 14.2, 14.6, 14.7, 14.8).
- Screens: the result panel renders `Right` with a check mark and `Not quite` with a cross mark and the `You said X. The code returned Y.` line, with an `aria-live` announcement (15.3, 15.4, 19.1, 19.4).
- engine-guard: keep every case in `tests/engine-guard.test.ts` and make them pass (20.8).

### Analyzer tests (a small fixture repo in tests/)

A tiny fixture repo at `tests/fixtures/ghost-run-fixture` drives the Analyzer, never the real `crosscheck-demo`. Some fixture files are made at run time inside a temp copy and are never committed:

- the `.ghost-run/ignore` file and the files under `node_modules`, `dist` and `coverage`, because git drops them,
- the `*.test.ts` and `*.spec.ts` files the walk must skip, because vitest would run them,
- the file over 200 KB.

The committed fixture holds the rest: a run function, a read function that calls a package, a planted function, a function in a file reached through a path alias (with the fixture's `tsconfig.json`) and the source file that the run time `.ghost-run/ignore` glob matches. It still holds no symbolic link.

One test helper, `tests/fixture-copy.ts`, builds the temp copy. It makes a temp folder with `fs.mkdtemp` under `os.tmpdir()` and copies the committed fixture into a subfolder named `ghost-run-fixture` inside the temp folder. The repo folder name then matches the committed fixture's name, which keeps the pack's `repo` field and the `examples/inputs/<repo folder name>.json` lookup stable. The helper writes the run time files listed above into the copy. It also creates a symbolic link in the copy that points to a file in a second temp folder outside the copy. It returns the copy's path and a cleanup that removes both temp folders.

This repo also commits `examples/inputs/ghost-run-fixture.json` in the prepared inputs shape from structure.md, `{ "startHere": [], "inputs": { "<room id>": [argument list literals] } }`, with prepared inputs for one run function in the fixture, keyed by that function's room id (`<repo relative file>#<function name>`). The prepared inputs test reads it through the copy, because the copy keeps the folder name `ghost-run-fixture`.

Every Analyzer test except the zeros summary test (8.2) and the missing inputs file test (7.7, 7.8) runs on a fresh copy from the helper. Each test removes its temp folders when done, for example in `afterEach` or a `finally` block. Tests never import a fixture file, because an import would pull it into `tsc -b` despite the `tests/fixtures` exclude in `tsconfig.node.json`. Tests pass the folder path to the Analyzer, which reads it as data. Tests assert:

- the skip rules and the ignore globs drop the right files (1.1, 1.2, 1.3),
- a call into a skipped file is treated as a network call with a plain reason that names no file (1.4, 1.5, 1.6),
- the Statement start line and code for a planted exported function match the function line, not the comment line (5.1, 24.1 through 24.6),
- a path alias import is the repo's own and does not mark the function as using a package (3.1, 23.2),
- a run function bundles and its bundle sets `globalThis.__room`, a failing bundle becomes read with `"could not be bundled"` (6.1 through 6.7),
- the written pack has only repo relative paths, no absolute path and nothing from outside the fixture, including through the symbolic link (18.1 through 18.4),
- the summary line prints the counts for the copy and zeros for a fresh empty temp folder that the test makes with `fs.mkdtemp` under `os.tmpdir()` and removes when done, used instead of the copy because git cannot commit an empty folder (8.1, 8.2),
- on the copy, the run function named in `examples/inputs/ghost-run-fixture.json` gets those prepared inputs first, in file order, while every other room gets an empty `inputs` list (7.1, 7.2, 7.9),
- on a fresh empty temp folder, no inputs file has that folder's name, so the Analyzer writes the pack with no prepared inputs and finishes with no error (7.7, 7.8).

### Manual acceptance checks

Run by hand per Requirement 23, against the real demo repo at `../crosscheck-demo`:

1. `npm run analyze -- ../crosscheck-demo --out public/examples/local-crosscheck.json` prints the summary line and writes the pack (23.1).
2. A function that imports through `@/` is not marked as using a package (23.2).
3. At `/?pack=local-crosscheck`, the `smart` function with `["wait..."]` and the typed answer `"wait…"` with the ellipsis character grades as `Right` (23.3).
4. The same with the typed answer `"wait..."` with three periods grades as `Not quite` and shows both values (23.4).
5. `npm test`, `npx --no-install tsc -b` and `npm run lint` pass. The shipped code holds no `TODO` (23.5, 23.6).

### Dependencies to confirm before install

The tasks must ask the user before installing each package, with the name, the reason and the size. Sizes are the unpacked size from the npm registry.

| Package | Reason | Approximate unpacked size |
| --- | --- | --- |
| `esbuild` | bundle each run function in `tools/` | about 0.14 MB, plus the platform binary `@esbuild/darwin-arm64` about 10.6 MB |
| `quickjs-emscripten-core` | the sandbox engine, no wasm included | about 0.8 MB |
| `@jitl/quickjs-singlefile-browser-release-sync` | the wasm variant for the browser Worker, wasm inlined | about 3.1 MB |
| `@jitl/quickjs-wasmfile-release-sync` | the wasm variant for Node tests and tools | about 0.65 MB |
| `vitest` | the test runner | about 2.9 MB |
| `fast-check` | the property based testing library | about 1.5 MB |

Package versions at the time of writing: `esbuild` 0.28.2, `quickjs-emscripten-core` 0.32.0, both QuickJS variants 0.32.0, `vitest` 5.1.2 (needs Vite 8, which this repo has) and `fast-check` 4.11.0.
