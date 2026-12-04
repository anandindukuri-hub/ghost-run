# Design Document

## Overview

This design builds the third slice of Ghost Run: local mode and the flip. It lets the student run Ghost Run on their own repo with one command. When they pick `My ghost's answer`, it writes a failing vitest test from their answers and a handoff file in Kiro's Bugfix form.

It builds on the first slice `run-and-grade` and the second slice `ghosts-and-mirror`. Every file, type and name they define stays as it is: `src/engine/types.ts` with `RoomPack`, `Room`, `Ghost` and `RuleId`, `src/engine/encode.ts` with `decode`, `src/engine/grade.ts` with `grade(expected, answer)`, `src/engine/fit.ts` with `Attempt` and `fit(...)`, `tools/analyze.ts` with `analyze(repoPath, outPath)`, `tools/node-sandbox.ts` and `src/player/FunctionScreen.tsx`. The room pack contract in structure.md does not change. No field is added to or removed from `RoomPack`, `Room` or `Ghost`.

The slice has three parts, in the order the requirements set:

1. Part A, local mode. `tools/local.ts` is started with `npm run local -- <repo folder>`. It builds the room pack with the Analyzer, builds the web app when `dist/` is missing or older than `src/` and serves both at `http://localhost:4317`, bound to `127.0.0.1` only. The page knows it is in Local_Mode when it is served from port 4317.
2. Part B, the flip. Two pure engine modules do the work. The Value_Printer `src/engine/literal.ts` prints a decoded value as JavaScript source. The Flip_Writer `src/engine/flip.ts` builds the Test_File text and the Handoff_File text. The Local_Server uses them to preview and write the two files. The website uses them in the browser to show the two texts without writing anything.
3. Part C, proof. The writer tests check text only. The server tests start the Local_Server on port 0 against a temp repo and attack its checks.

Out of scope for this slice: the brief, the mock defense, the MCP server, hooks, running the written test, reading `state.json` back into the page, printing a value that holds a cycle and any change to the function under test.

### Research findings

- **Kiro's Bugfix form.** A sample handoff for `topScores` was checked with Kiro's own spec format check. The heading `# Bugfix Requirements Document`, `## Introduction`, `## Bug Analysis` with the three subsections and the numbered `1.1 WHEN ... THEN ...` lines passed, with or without blank lines between the numbered lines. An extra `## Suggested Fix` section at the end passed too. Without `### Unchanged Behavior (Regression Prevention)` the check reports an error, `Missing required section`. Requirement 24.6 keeps that subsection in a handoff for a function with no Unchanged_Input, with one fallback line, so every handoff the Flip_Writer writes passes the check. See Decision 14.
- **What vitest's matchers do.** These were run against the vitest in `../crosscheck-demo` (vitest 4.1), the repo the acceptance checks use:
  - `expect(0).toEqual(-0)` fails.
  - `expect([0.1 + 0.2]).toEqual([0.3])` fails.
  - `expect({ a: undefined }).toEqual({})` passes.
  - `expect([, 1]).toEqual([undefined, 1])` passes.
  - `expect(NaN).toEqual(NaN)` passes.
  - Two `Map` values with the same entries in a different order are equal under `toEqual`.
  - `expect(NaN).toBeCloseTo(NaN, 9)` fails.
  - `expect(0.1 + 0.2).toBeCloseTo(0.3, 9)` passes.

  The requirements already note the two looser cases (Assumption 12). The stricter cases (`-0` and a non integer inside a container) are new. They never make a test pass by mistake. They can keep a test failing after the bug is fixed, for example when the student typed `[0.3]` and the fixed code returns `[0.1 + 0.2]`. See Decision 13.
- **The Grader's "Invisible character".** The first slice defines it in `src/engine/invisible.ts` as any character in `\p{Z}`, `\p{Cc}` or `\p{Cf}` except the ordinary space. That set holds the line feed, the carriage return, U+2028 and U+2029. The Value_Printer escapes every character in that set, so a printed string never breaks a line (Requirement 22.3).
- **A literal reads as one value.** `readAnswer` in `src/engine/answer.ts` evaluates `[ <text> ]` inside QuickJS and needs exactly one element. An Argument list literal such as `[[10, 9, 2]]` is one element, the argument array. So the first slice's answer reader already reads an input into its argument values inside QuickJS. In Node this goes through `readTypedAnswer` in `tools/node-sandbox.ts` and in the browser through the Worker's existing `read` message. No new sandbox code is needed (Requirements 11.4, 20.4).
- **The export check already exists.** `parseFile(file, text)` in `tools/parse.ts` reads a file with `ts.createSourceFile` and records `exportName` for each top-level function. It records the function's own name for `export function f`, `export const f = ...` and `export { f }`, the new name for `export { f as g }`, `"default"` for a default export and `null` when the function is not exported. A function is Exported when its `exportName` equals `Room.name` (Requirements 13.3, Assumption 6).
- **The private path check already exists.** `assertNoPrivatePaths(text, repoPath)` in `tools/pack.ts` throws when a text holds the repo root, the home folder or the user name as a path part. The Analyzer runs it before it writes a pack. The Local_Server runs it on every file text and every response body it builds (Requirement 15).
- **The demo repo has vitest.** `../crosscheck-demo/package.json` lists `vitest` in `devDependencies`. Its `vitest.config.mts` sets no `include`, so vitest's default pattern picks up `tests/ghost-run/topScores.test.ts` (Requirement 28.5).
- **macOS temp folders sit behind a link.** `os.tmpdir()` on macOS is under `/var/folders/...` and `/var` is a symbolic link to `/private/var`. A server test repo made with `fs.mkdtemp` sits behind that link. Requirement 8.14 keeps that link from causing a refusal. The server tests run there, so they cover this case on macOS.
- **Opening a file without following a link.** Node's `fs.constants.O_NOFOLLOW` is set on macOS (value 256 on this machine) and on Linux. Opening the target with it fails when the last part of the path is a symbolic link, which closes the gap between the check in Requirement 8.9 and the write.

## Decisions

These settle the points the requirements leave to design. Each one fits the requirements. Where a point touches on-screen words, the design uses only the words the requirements give.

1. **Reading inputs.** Both sides read an Argument list literal with the first slice's answer reader, as the research found. The Local_Server calls `readTypedAnswer(literal)` from `tools/node-sandbox.ts`. The page calls a new `read(text)` method on the first slice's runner, which sends the existing `read` message to the Worker. The result is decoded with `decode`. It must be an array, which is the argument list.
2. **One classifier.** `splitInputs` in `src/engine/flip.ts` finds the Matched_Inputs and the Unchanged_Inputs with `grade`. The Local_Server (Requirement 11.5), the Ghost_Answer_Screen table (Requirement 17.4) and the website flow (Requirement 20.3) all call it, so the three always agree.
3. **The order of the flip checks.** The Local_Server runs the checks in this order. The first one that fails decides the response:
   1. the request shape and Requirement 11.6 (400);
   2. the name check in Requirement 8.3 (400);
   3. the file check in Decision 11 (400);
   4. Requirement 11.7, no Matched_Input (400);
   5. Has_Vitest, Requirement 14 (200 with the install line, nothing written);
   6. reading the inputs and building the texts, including the function value case in Decision 6;
   7. the Exported check, Requirement 13;
   8. the write checks in Requirement 8 for every file of the request;
   9. the private path check (400);
   10. the preview or the write.

   The same order runs for `write: false` and `write: true`, so the preview shows exactly what the write would do (Assumption 4).
4. **A failed preview.** A preview request that fails is a refused path, a private path hit, a network failure or a stopped server. The page then shows `Could not write the files.` and opens no Write_Preview. That line is true because nothing was written. A preview can never fail for lack of a Matched_Input: `fit` names a ghost only when it matches at least two wrong answers, and each of those is a Matched_Input.
5. **The `Write the files` button.** The Write_Preview shows `Write the files` only when it lists at least one file. It lists none in the no vitest case (Requirement 14.3) and in the function value case (Decision 6). This follows quality.md's "No dead buttons". In every other case it shows `Write the files` and `Cancel`, as Requirement 18.5 asks. `Cancel` always shows.
6. **A function value.** `printValue` throws a `TypeError` when it meets the decoded function marker `FN_VALUE`. The Flip_Writer checks every value it will print with `holdsFunction` before it prints anything. If one holds a function, it returns `A test cannot check a function value.` and no file text (Requirement 22.7). The Local_Server then answers 200 with that message and no files and writes nothing. The website shows the message in place of the two Copy_Boxes.
7. **How a Date prints.** A valid date prints as `new Date(<milliseconds>)` and an invalid one as `new Date(NaN)`. The millisecond number gives back the exact time in any JavaScript engine. The first slice's answer reader test prints dates the same way.
8. **How a string escapes.** The line feed, the carriage return and the tab print as `\n`, `\r` and `\t`. Every other Invisible character and every lone surrogate prints as `\uXXXX` in upper case hex. A code point past U+FFFF prints as `\u{XXXXX}`. A double quote prints as `\"` and a backslash as `\\`. Every other character prints as it is, so `"wait…"` stays readable.
9. **The written list and the copy feedback.** The requirements give no label for the list of written files (Requirement 18.8) and no word for a done copy. So the page shows the written paths as a list in the code font with no label, inside the live region so a screen reader reads them. The `Copy` button keeps its one word. If the clipboard call fails, the Copy_Box selects its whole text so the student can copy it with the keyboard.
10. **The page sends one answer per input.** The page builds the Flip_Request from its Attempts and keeps the last Attempt for each `index`. The second slice never asks one input twice, so this is only a guard against the duplicate check in Requirement 11.6.
11. **The function's own file.** The Local_Server reads `Room.file` for the export check. If `Room.file` is not a relative path made of plain parts (no empty part, `.` or `..`), or its Real path lies outside the Analyzed_Repo, the Local_Server returns 400 and writes nothing. That response names no file (Requirements 15.4, 15.5). The Analyzer never puts such a file in a pack, so this is a guard.
12. **The server's own data.** The Room's stored outputs and inputs come from the pack the Local_Server built. If a needed `Room.outputs` or `Ghost.outputs` entry cannot be decoded, or an input literal cannot be read as an array, the Local_Server returns 500 with an empty `written` list and writes nothing. These are faults in its own pack, not in the request.
13. **toEqual limits.** The Flip_Writer uses `toEqual` and `toBeCloseTo` exactly as Requirement 23 asks. Two kinds of rare mismatch remain. In the looser kind (Assumption 12), a written test can pass on the code. In the stricter kind (`-0`, or a non integer inside a container), a test can keep failing after the fix. This design adds no matcher of its own.
14. **The Unchanged section.** The Flip_Writer always writes `### Unchanged Behavior (Regression Prevention)` (Requirement 24.2). When there is at least one Unchanged_Input, the subsection holds one `3.<n>` line per Unchanged_Input (Requirement 24.5). When there is none, it holds the one line `3.1 WHEN <function> gets an input whose result is already correct THEN the system SHALL CONTINUE TO return that result.` with `<function>` as `Room.name` (Requirement 24.6). Every handoff then has all three subsections, so it passes Kiro's Bugfix format check (see the research findings).
15. **Blank lines in the handoff.** Each numbered line in the three subsections is its own paragraph, with a blank line between lines. Markdown would otherwise join lines that touch into one paragraph when Kiro shows the file. Kiro's format check accepts both layouts.
16. **A server a test can start.** `startServer(options)` in `tools/local.ts` takes the repo path, the pack, the port and the `dist` folder. `main()` runs the Analyzer, the build check and then `startServer` on port 4317. Tests call `startServer` with port 0, a pack they build by hand and a temp `dist` folder. A test never builds the web app and never writes a pack into the Ghost Run folder (Requirements 3.4, 26.1, 26.2).
17. **The Input cell on screen.** Requirement 17.4 asks for the Input_Text in the `Input` column. Requirement 17.5 asks for every value through `showValue`. The `Input` cell joins the argument values with `, ` like Input_Text but shows each one with `showValue`. Invisible characters then show as the Grader's markers, not as escapes. The page reads the arguments in QuickJS through the runner's `read` (Decision 1) when the Ghost_Answer_Screen opens. The table shows once they are read, so it never shows an empty box.

## Architecture

```mermaid
flowchart LR
  subgraph tools["tools/ (Node only)"]
    LO["local.ts (new)\nentry, startServer, routes"]
    LC["local-checks.ts (new)\nHost, POST headers, body"]
    DI["dist.ts (new)\nbuild check, static files"]
    SW["safe-write.ts (new)\nRequirement 8 checks and writes"]
    FR["flip-request.ts (new)"]
    SF["state-file.ts (new)"]
    AN["analyze.ts (slices 1, 2)"]
    PA["parse.ts (slice 1)"]
    PK["pack.ts (slice 1)\nassertNoPrivatePaths"]
    NS["node-sandbox.ts (slice 1)"]
  end
  subgraph engine["src/engine/ (pure)"]
    LI["literal.ts (new)\nValue_Printer"]
    FL["flip.ts (new)\nFlip_Writer"]
    EC["encode.ts (slice 1)"]
    GR["grade.ts (slice 1)"]
    FI["fit.ts (slice 2)"]
    TY["types.ts (unchanged)"]
  end
  subgraph player["src/player/ (React + Worker)"]
    APP["App.tsx (extended)"]
    PP["pack.ts (extended)"]
    LM["local.ts (new)\nmode and api calls"]
    LS["FunctionList.tsx (extended)"]
    FS["FunctionScreen.tsx (extended)"]
    GA["GhostAnswer.tsx (new)"]
    CB["CopyBox.tsx (new)"]
    RN["runner.ts (extended: read)"]
    WK["sandbox.worker.ts (slice 1)"]
  end
  REPO[("Analyzed_Repo\ntests/ghost-run, .ghost-run")]
  DIST[("dist/")]

  LO --> AN
  LO --> LC
  LO --> DI
  LO --> FR
  LO --> SF
  FR --> FL
  FR --> PA
  FR --> NS
  FR --> SW
  FR --> PK
  SF --> SW
  SF --> PK
  SW --> REPO
  DI --> DIST
  FL --> LI
  FL --> GR
  FL --> EC
  APP --> PP
  APP --> LM
  FS --> GA
  FS --> LM
  FS --> FI
  GA --> FL
  GA --> CB
  GA --> RN
  GA --> LM
  RN --> WK
  LS --> PP
```

Boundaries that never bend, carried from the earlier slices:

- `src/engine` uses no DOM, no Node APIs and no network. `literal.ts` imports only `encode.ts` (for `FN_VALUE`) and `invisible.ts`. `flip.ts` imports only `literal.ts`, `encode.ts`, `grade.ts` and `types.ts`. Neither file holds the text `http://`, `https://` or `fetch(`, so `tests/engine-guard.test.ts` passes (Requirement 27.1).
- Repo code runs only inside QuickJS. The Local_Server never runs the Test_File or any repo code (Requirement 8.7). It only reads input literals inside QuickJS through `tools/node-sandbox.ts`. The page reads them inside the Worker.
- The Local_Server writes only the State_File, the Test_File and the Handoff_File in the Analyzed_Repo (Requirement 8.1). It writes the room pack only to `public/examples/local-<Repo_Folder_Name>.json` in the Ghost Run folder, which git ignores.
- The page fetches only from its own origin. In Website_Mode that means `/examples/*.json`. In Local_Mode it means `/api/pack`, `/api/state` and `/api/flip` (Requirement 16.6).
- The Local_Server uses only Node built in modules and packages `package.json` already lists. This slice adds no dependency (Requirement 27.2).

### Startup

```mermaid
sequenceDiagram
  participant U as student
  participant M as tools/local.ts main()
  participant A as analyze()
  participant B as npm run build
  participant S as startServer()
  U->>M: npm run local -- ../crosscheck-demo
  alt no repo folder
    M-->>U: Give the repo folder to run. + usage line, exit 1
  end
  M->>A: analyze(repo, public/examples/local-<name>.json)
  alt PackError or other error
    M-->>U: only the Analyzer's message, exit 1
  end
  A-->>M: { pack, summary }
  M-->>U: summary line
  M->>M: needsBuild(dist/index.html mtime, src/ mtimes)
  opt missing or older
    M->>B: npm run build
    alt build fails
      M-->>U: Could not build the web app. exit 1
    end
  end
  M->>S: startServer({ repoPath, pack, port: 4317, distDir })
  alt EADDRINUSE
    M-->>U: Port 4317 is in use. Stop the program using it and try again. exit 1
  end
  S-->>M: { port }
  M-->>U: http://localhost:4317
```

### Request checks

Every request passes these checks in order. The first one that fails decides the response.

```mermaid
flowchart TD
  R["request"] --> H{"Host is an Own_Host?"}
  H -->|no| F403a["403"]
  H -->|yes| P{"method is POST?"}
  P -->|yes| CT{"media type is application/json\nand X-Ghost-Run is 1?"}
  CT -->|no| F403b["403, nothing written"]
  CT -->|yes| RP{"path is /api/state or /api/flip?"}
  RP -->|no| N404a["404"]
  RP -->|yes| SZ{"body at most 1 MB?"}
  SZ -->|no| F413["413, nothing written"]
  SZ -->|yes| JS{"body is JSON?"}
  JS -->|no| F400["400, nothing written"]
  JS -->|yes| HD["handler"]
  P -->|no| G{"method is GET?"}
  G -->|no| N404b["404"]
  G -->|yes| GP{"path"}
  GP -->|"/"| IDX["dist/index.html"]
  GP -->|"/api/pack"| PKR["the pack as JSON"]
  GP -->|other| ST{"names a file whose Real path\nis inside dist/?"}
  ST -->|yes| FILE["the file with its content type"]
  ST -->|no| N404c["404"]
```

The Host check stops DNS rebinding. A page on another site that renames its own address to `127.0.0.1` still sends its own name in `Host`, so it gets 403 (Requirement 6). The POST checks stop a cross site write. A browser sends a `POST` with `Content-Type: application/json` or with the header `X-Ghost-Run` across origins only after a preflight `OPTIONS` request. The Local_Server answers `OPTIONS` with 404 and sends no `Access-Control-Allow-` header on any response, so the preflight fails and the browser never sends the `POST` (Requirement 7). A `POST` sent without those headers gets 403.

### The flip, local mode

```mermaid
sequenceDiagram
  participant P as Ghost_Answer_Screen
  participant S as Local_Server
  participant Q as QuickJS (node-sandbox)
  participant R as Analyzed_Repo
  P->>S: POST /api/flip { roomId, rule, answers, write: false }
  S->>S: checks 1 to 4 (Decision 3), splitInputs with grade
  S->>R: read package.json (Has_Vitest)
  S->>Q: read each needed input literal
  S->>S: buildFlip (Value_Printer)
  S->>R: read Room.file, parseFile (Exported)
  S->>R: lstat the path parts (Requirement 8 checks), no folder made
  S-->>P: { files: [{ path, text, exists }], message?, install? }
  P->>P: Write_Preview
  alt Cancel
    P->>P: back to the Ghost_Answer_Screen, no request
  else Write the files
    P->>S: the same body with write: true
    S->>S: the same checks again
    S->>R: make missing folders, write each file (O_NOFOLLOW)
    S-->>P: { written: [paths], message? }
    P->>P: list the paths, Next_Step_Line when the Handoff_File was written
  end
```

On the website the Ghost_Answer_Screen runs `splitInputs`, reads the needed inputs through the Worker and calls `buildFlip` in the browser. It shows the two texts and sends nothing (Requirement 20).

## Components and Interfaces

Types are TypeScript. Every type from the earlier slices (`Room`, `Ghost`, `RuleId`, `RoomPack`, `Attempt`, `ReadResult` and the rest) is imported from its home module and never redefined.

### Part B engine: src/engine/literal.ts (new, the Value_Printer)

```ts
// JavaScript literal source text that builds the value. Throws a TypeError for FN_VALUE.
// A value that holds a cycle is out of scope (Requirement 22.8).
export function printValue(value: unknown): string;

// True when the value is FN_VALUE or holds it anywhere inside.
export function holdsFunction(value: unknown): boolean;

// A string in double quotes with the escapes in Decision 8. printValue uses it for strings and keys.
export function printString(text: string): string;
```

- It handles every value kind `decode` can return (Requirement 22.2): `undefined`, `null`, booleans, numbers (including `NaN`, `-0`, `Infinity` and `-Infinity`), `BigInt` values with the `n` suffix, strings, arrays with holes, Plain objects, `Map`, `Set` and `Date`. The exact forms are in Data Models.
- Items are joined with `, ` (Requirement 22.4). An object key `__proto__` prints as the computed key `["__proto__"]` (Requirement 22.5).
- It is pure. It imports `FN_VALUE` from `encode.ts` and the `INVISIBLE` test from `invisible.ts`. The first slice keeps that regular expression private, so this slice exports it as `isInvisible(ch: string): boolean`, which adds an export and changes no behavior.

### Part B engine: src/engine/flip.ts (new, the Flip_Writer)

```ts
import type { Ghost, Room, RuleId } from "./types.ts";
import type { Attempt } from "./fit.ts";

// The bodies the page sends. Shared by the page and the Local_Server.
export type FlipRequest = {
  roomId: string;
  rule: string;
  answers: { index: number; answer: string }[]; // answer in the Tagged encoding
  write: boolean;
};
export type FlipFile = { path: string; text: string; exists: boolean };
export type FlipReply = {
  files: FlipFile[];   // write false: each file it would write. write true: empty
  written: string[];   // write true: each file it wrote, repo relative
  message?: string;    // "This test needs ... exported from ...." or the function value message
  install?: string;    // "npm install --save-dev vitest"
};
export type StateBody = { roomId: string; attempts: Attempt[]; ghosts: RuleId[]; beaten: RuleId[] };

export const FUNCTION_VALUE = "A test cannot check a function value.";

// Matched_Inputs and Unchanged_Inputs, each in input order. answers maps an input index to the
// student's decoded answer. Throws when a needed stored output cannot be decoded.
export type Split = { matched: number[]; unchanged: number[] };
export function splitInputs(room: Room, ghost: Ghost, answers: Map<number, unknown>): Split;

export type FlipFacts = {
  room: Room;
  ghost: Ghost;
  answers: Map<number, unknown>;  // decoded, by input index
  args: Map<number, unknown[]>;   // decoded argument arrays for every index in split
  split: Split;
};
export type FlipTexts = { ok: true; test: string; handoff: string } | { ok: false; message: string };
export function buildFlip(facts: FlipFacts): FlipTexts;

export function testPath(name: string): string;     // "tests/ghost-run/<name>.test.ts"
export function handoffPath(name: string): string;  // ".ghost-run/bugs/<name>.md"
export function importPath(file: string): string;   // "../../src/lib/leaderboard"
export function inputText(args: unknown[]): string; // the Input_Text
export function isIdentifier(name: string): boolean; // /^[A-Za-z_$][A-Za-z0-9_$]*$/
```

- `splitInputs` reads `Room.outputs` and `Ghost.outputs` and decodes each entry it needs with `decode`. An index is a Matched_Input when the student answered it, its `Ghost.outputs` entry is not `null`, `grade` reports the answer equal to the ghost's result and `grade` reports the answer different from the code's result. An index is an Unchanged_Input when it is not a Matched_Input, its `Ghost.outputs` entry is not `null` and `grade` reports the ghost's result equal to the code's result. Both lists are in input order.
- `buildFlip` first checks every value it will print with `holdsFunction`. That means each argument of every index in `split`, each matched answer and each needed `Room.outputs` value. If one holds a function, it returns `{ ok: false, message: FUNCTION_VALUE }` (Decision 6). Otherwise it builds both texts as Data Models shows, ends each with exactly one line feed and uses only line feeds (Requirement 8.8). The preview and the written file are then the same text.
- Every value in both texts comes from `printValue` on a decoded value. That includes the import path and the `describe` and `it` names, which print with `printString`. No text the student typed reaches either file (Requirement 12.3).
- `importPath` is pure string work on the forward slash path `Room.file`, so the engine needs no `node:path`. It drops the last extension, builds the relative path from `tests/ghost-run/` and adds `./` when the path does not start with `.` (Assumption 8, Requirements 23.1, 23.2).
- The texts hold only `Room.file`, which is repo relative, so they hold no absolute path (Requirements 23.8, 24.10).

### Part A tools: tools/local.ts (new)

```ts
import type { RoomPack } from "../src/engine/types.ts";

export const LOCAL_PORT = 4317;

export type ServerOptions = {
  repoPath: string;   // the Analyzed_Repo as given; its Real path is taken once here (Requirement 8.10)
  pack: RoomPack;     // the pack analyze() built, served without change
  port: number;       // 4317 from main, 0 from tests
  distDir: string;    // the Ghost Run folder's dist/, or a temp folder in tests
};
export type LocalServer = { port: number; close(): Promise<void> };

// Listens on 127.0.0.1 only. Rejects with the listen error, such as EADDRINUSE.
export function startServer(options: ServerOptions): Promise<LocalServer>;
```

- `main()` follows the startup sequence. The repo folder is the first command line argument. With none, it prints `Give the repo folder to run.` and `Usage: npm run local -- <repo folder>` and exits with code 1 (Requirement 1.4). The usage line prints nowhere else (Requirement 1.6).
- It calls `analyze(repoPath, outPath)` with `outPath` set to `public/examples/local-<Repo_Folder_Name>.json` under the Ghost Run folder. The Ghost Run folder is found from `import.meta.url`. The Repo_Folder_Name comes from `repoNameOf` in `tools/pack.ts` (Requirement 1.2). It prints the returned summary line (Requirement 1.3). On a `PackError` it prints only that message. On any other error it prints the Analyzer's own line `The Analyzer stopped with an unexpected error.`, which `tools/analyze.ts` now exports as `UNEXPECTED`. Either way it exits with code 1 (Requirement 1.5).
- It calls `needsBuild` and `buildWebApp` from `tools/dist.ts`. If the build fails, it prints `Could not build the web app.` and exits with code 1 (Requirement 2).
- It calls `startServer` on `LOCAL_PORT`. If the error code is `EADDRINUSE`, it prints `Port 4317 is in use. Stop the program using it and try again.` and exits with code 1. When the server is listening, it prints `http://localhost:4317` (Requirement 3).
- `startServer` builds a `node:http` server, listens on `127.0.0.1` and reads its port from `server.address()`. It routes each request through the checks in the request checks diagram. It reads the port after `listen`, so a test on port 0 checks the Host header against the port it got (Requirements 3.1, 3.4, 6.3).
- `GET /api/pack` returns `JSON.stringify(pack)` with `Content-Type: application/json; charset=utf-8` (Requirement 5).
- Every response sets `Cache-Control: no-store` and `X-Content-Type-Options: nosniff` and no `Access-Control-Allow-` header (Requirement 7.4). Error bodies are short JSON such as `{ "error": "Not found." }` and never name a path.

### Part A tools: tools/local-checks.ts (new)

```ts
export function isOwnHost(host: string | undefined, port: number): boolean;
export function postAllowed(contentType: string | undefined, ghostRun: string | undefined): boolean;
export const MAX_BODY = 1024 * 1024;
// Resolves the parsed JSON, or the status to send: 413 when too large, 400 when not JSON.
export function readJsonBody(req: IncomingMessage): Promise<{ ok: true; body: unknown } | { ok: false; status: 400 | 413 }>;
```

- `isOwnHost` is true only for the exact texts `127.0.0.1:<port>` and `localhost:<port>`. A missing header is false (Requirement 6).
- `postAllowed` takes the media type as the part before the first `;`, trimmed and lower cased. It is true only when that is `application/json` and `X-Ghost-Run` is exactly `1` (Requirements 7.1, 7.2, 7.3).
- `readJsonBody` answers 413 at once when `Content-Length` is over `MAX_BODY`. While reading, it stops at the first byte past `MAX_BODY`, answers 413 with `Connection: close` and throws the rest away. It decodes the bytes as UTF-8 and parses them with `JSON.parse`. A parse error gives 400 (Requirements 7.5, 7.6).

### Part A tools: tools/dist.ts (new)

```ts
// True when index.html is missing (null) or any src/ file is newer (Requirements 2.1 to 2.3).
export function needsBuild(indexMtime: number | null, srcMtimes: number[]): boolean;
// Reads the times from disk under the Ghost Run folder and calls needsBuild.
export function distIsOld(ghostRunRoot: string): boolean;
// Runs npm run build in the Ghost Run folder with stdio inherited. True when it exits with 0.
export function buildWebApp(ghostRunRoot: string): boolean;
// The real file for a request path, or null for 404 (Requirements 4.2, 4.3, 4.5, 4.6).
export function distFile(distDir: string, pathname: string): string | null;
export function contentType(file: string): string;
```

- `distIsOld` walks `src/` with `lstat`, takes each regular file's `mtimeMs` and compares with `dist/index.html`.
- `buildWebApp` runs `npm run build` (`npm.cmd` on Windows) with `spawnSync`. That script is `tsc -b && vite build`. It builds Ghost Run's own app, never the Analyzed_Repo.
- `distFile` is used only for paths other than `/` and `/api/pack`. It decodes the path with `decodeURIComponent`. A bad escape, a NUL or a backslash gives null. It joins the path to `distDir`, takes the Real path and gives null unless that Real path is inside the Real path of `distDir` by the rule in Requirement 8.11 and is a regular file. A folder, a missing file and a link that leads outside all give 404. There is no fallback page (Requirement 4.6).
- `contentType` maps `.html`, `.js`, `.css`, `.svg`, `.json`, `.png`, `.ico`, `.wasm`, `.txt` and `.map` to their types. Text types get `; charset=utf-8`. Anything else is `application/octet-stream`.

### Part A tools: tools/safe-write.ts (new, Requirement 8)

```ts
export type Planned = { rel: string; target: string; exists: boolean; missingDirs: string[] };
export type Plan = { ok: true; files: Planned[] } | { ok: false };

// Runs every check in Requirements 8.2, 8.4, 8.9 and 8.11 to 8.14 for all files of one request.
// Creates nothing. root is the Real path taken once at start.
export function planWrites(root: string, rels: string[]): Plan;
// Creates the missing folders, then writes each file with O_NOFOLLOW. Stops at the first failure.
export function writePlanned(plan: Planned[], texts: string[]): { written: string[]; ok: boolean };
```

The steps are in Data Models. The name check in Requirement 8.3 runs before `planWrites`, through `isIdentifier` from `src/engine/flip.ts`, because the name decides the target paths.

### Part B tools: tools/flip-request.ts (new)

```ts
export type FlipContext = { root: string; repoName: string; pack: RoomPack };
export type Handled = { status: number; body: FlipReply | { error: string; written?: string[] } };
export function handleFlip(ctx: FlipContext, body: unknown): Promise<Handled>;
export function hasVitest(root: string): boolean;                       // Requirement 14.2
export function isExported(root: string, room: Room): boolean;          // Requirement 13.3
export const INSTALL_LINE = "npm install --save-dev vitest";
export function notExportedMessage(room: Room): string; // "This test needs <name> exported from <file>."
```

`handleFlip` runs the checks in the order of Decision 3:

1. Shape and Requirement 11.6: `roomId` and `rule` are strings and `write` is a boolean. `answers` is an array of `{ index, answer }` where `index` is an integer and `answer` is a string. The Room exists with tier `"run"` and an `outputs` array. The Ghost with that `rule` exists with an `outputs` array. Each `index` is a position in `Room.inputs` and appears once. Each `answer` decodes with `decode`. Any failure gives 400.
2. `isIdentifier(room.name)`, else 400 (Requirement 8.3).
3. Decision 11 on `Room.file`, else 400.
4. `splitInputs`. With no Matched_Input it gives 400 (Requirement 11.7). A stored output that cannot be decoded gives 500 (Decision 12).
5. `hasVitest(root)`. Without vitest it returns 200 `{ files: [], written: [], install: INSTALL_LINE }` and writes nothing, whatever `write` says and whether or not the function is Exported (Requirements 14.1, 14.4).
6. It reads every input in `split.matched` and `split.unchanged` with `readTypedAnswer` and decodes each one, which must be an array (Requirement 11.4). A failure gives 500 (Decision 12). Then it calls `buildFlip`. A `FUNCTION_VALUE` result returns 200 `{ files: [], written: [], message }` and writes nothing.
7. `isExported(root, room)` reads the file at `root/Room.file` and calls `parseFile` from `tools/parse.ts`. The function is Exported when the parsed function named `Room.name` has `exportName === Room.name`. A file that cannot be read counts as not Exported. When the function is not Exported, the Test_File is left out and the message is `notExportedMessage(room)` (Requirements 13.1, 13.2).
8. `planWrites(root, rels)` for the files that remain, else 400 (Requirements 8.2, 8.4, 8.9, 8.15, 8.16).
9. `assertNoPrivatePaths(text, root)` from `tools/pack.ts` on each file text, else 400 (Requirement 15).
10. With `write: false` it returns 200 `{ files: [{ path, text, exists }], written: [], message? }` and writes nothing (Requirements 12.1, 12.4). With `write: true` it calls `writePlanned` and returns 200 `{ files: [], written, message? }` (Requirements 12.2, 12.5). If a write fails, it returns 500 `{ error, written }` with the paths it did write (Requirement 12.6).

### Part A tools: tools/state-file.ts (new, Requirement 9)

```ts
export type StateContext = { root: string; repoName: string; pack: RoomPack };
export function handleState(ctx: StateContext, body: unknown): Handled;
// Pure: checks a posted body against the pack. Returns the entry to store or null.
export function validState(pack: RoomPack, body: unknown): { roomId: string; entry: RoomEntry } | null;
// Pure: the new State_File text from the old text (or null when absent) and one entry.
export function mergeState(oldText: string | null, repoName: string, roomId: string, entry: RoomEntry): string;
export type RoomEntry = { attempts: Attempt[]; ghosts: RuleId[]; beaten: RuleId[] };
```

- `validState` applies Requirement 9.6. The `roomId` names a Room. Every Attempt has an integer `index` that is a position in `Room.inputs`. Its `answer` and `real` are strings that decode. Its `ghosts` is an array of strings or `null` whose length equals the count of the Room's ghosts. Every rule id in `ghosts` and `beaten` names a Ghost of that Room. It rebuilds each Attempt from these four fields only, so no other field the page sends reaches the file (Requirement 9.7).
- `mergeState` parses the old text. When the old text has the shape `{ repo: string, rooms: object }` and each entry has the three arrays, it keeps every other entry and replaces the posted one (Requirement 9.4). Otherwise it starts from no entries (Requirement 9.5). It always writes `repo` as the Repo_Folder_Name and returns `JSON.stringify(state, null, 2) + "\n"` (Requirements 9.3, 8.8). Entries are kept in a `Map` while merging, so no key acts on a prototype.
- `handleState` checks `.ghost-run/state.json` with `planWrites` before it reads the old file, so a linked State_File is refused before it is read (Requirement 8.9). Then it reads the old file, merges, runs `assertNoPrivatePaths` and writes with `writePlanned`. The success response is 200 `{ "ok": true }` (Requirement 9.1). Reading, merging and writing run as one block of sync calls, so two posts in a row never mix up the file.

### Part A player: src/player/local.ts (new)

```ts
export const LOCAL_PORT = "4317";
export function isLocalMode(port: string): boolean; // port === "4317" (Requirement 16.1)
export function postState(body: StateBody, fetchFn: PostFn): Promise<boolean>;
export function postFlip(body: FlipRequest, fetchFn: PostFn): Promise<{ ok: true; status: number; reply: FlipReply } | { ok: false; written: string[] }>;
```

- Both posts send `Content-Type: application/json` and `X-Ghost-Run: 1` (Requirement 7.7). The page calls them only in Local_Mode (Requirements 7.8, 10.4, 20.5).
- `postState` resolves `false` on any failure and never retries (Requirements 10.5, 10.6).
- `postFlip` resolves `{ ok: false, written }` for a status other than 200 or a network failure. `written` is taken from a 500 body when it holds one and is empty otherwise.

### Part A player: src/player/pack.ts (extended)

Adds `loadLocalPack(fetchFn)`. It fetches `/api/pack` and applies the first slice's light shape check `isRoomPack`. On any failure it returns `{ ok: false, message: "Could not load the functions from your repo. Check the terminal where Ghost Run runs." }` (Requirement 16.5). The first slice's `loadPack`, its rules and its message stay as they are.

### Part A player: src/App.tsx, FunctionList.tsx, FunctionScreen.tsx (extended)

- `App.tsx` checks `isLocalMode(location.port)` once. In Local_Mode it calls `loadLocalPack` and ignores any `pack` value in the address. Otherwise it calls the first slice's `loadPack` and sends nothing to `/api/` (Requirements 16.1, 16.2). It passes `repoLabel = pack.repo` to both screens only in Local_Mode.
- `HomeScreen`, `FunctionList` and `FunctionScreen` show `Your repo: <folder name>` in the header when `repoLabel` is set. The folder name is passed through `showInvisible` and comes from `RoomPack.repo`, which is never a path (Requirements 16.3, 16.4).
- In Local_Mode `FunctionScreen.tsx` sends the function's `StateBody` with `postState` after it records an Attempt, after `fit(...)` names a ghost and after it shows the "Ghost beaten" banner (Requirements 10.1 to 10.3). `ghosts` lists each rule id `fit` has named on the function, in naming order, each once. `beaten` lists each rule id the student beat. A failed post changes nothing on screen. The next of those three events sends the whole state again (Requirements 10.5 to 10.7).
- `FunctionScreen.tsx` renders `GhostAnswer` in place of the second slice's `My ghost's answer` block. It passes the room, the Named_Ghost, the Attempts, the runner and the mode.

### Part B player: src/player/GhostAnswer.tsx (new, the Ghost_Answer_Screen)

- Shows the heading `You meant your ghost's answer.` (Requirement 17.1). Under it is the line `Then the code holds your wrong idea too. Ghost Run will write a test from your answers.`, which replaces the second slice's line (Requirement 17.2). Then the Named_Ghost's Changed line as the second slice shows it (Requirement 17.3).
- Decodes each Attempt's `answer`, calls `splitInputs` and reads the arguments of the Matched_Inputs through `runner.read`. It then lists each Matched_Input in input order in a table with the columns `Input`, `You` and `The code` (Requirement 17.4). Every cell goes through `showValue` (Requirement 17.5, Decision 17).
- In Local_Mode it shows `Write the failing test` (Requirement 17.6). In Website_Mode it shows `Show the failing test` (Requirement 17.7).
- `Write the failing test` sends `postFlip` with `write: false` (Requirement 18.1). The body comes from the last Attempt per `index`, its `index` and `answer` only, with the Named_Ghost's rule (Requirement 18.10, Decision 10). After 500 ms the button reads `Running…` until the reply comes, as quality.md asks for a slow run. Then the Write_Preview opens:
  - the reply's `message`, when it has one (Requirement 18.4);
  - for each file, its repo relative path, then `A file is already there. Writing replaces it.` when `exists` is true, then a Copy_Box with its text (Requirements 18.2, 18.3);
  - in the no vitest case, `This repo has no vitest yet. Install it, then try again:` above a Copy_Box with `npm install --save-dev vitest` and no `Write the files` (Requirement 14.3);
  - `Write the files`, only when at least one file is listed (Decision 5), and `Cancel` (Requirement 18.5).
- `Cancel` closes the Write_Preview, returns to the Ghost_Answer_Screen, gives focus back to `Write the failing test` and sends nothing (Requirement 18.6). `Write the files` sends the same body with `write: true` (Requirement 18.7).
- After a write that worked, it lists each written path (Requirement 18.8, Decision 9). When `written` holds the Handoff_File path, it shows the Next_Step_Line in a Copy_Box (Requirement 19.1). When `written` is empty, it shows no Next_Step_Line (Requirement 19.2). After a write that failed, it shows `Could not write the files.` with each path the server reports it did write (Requirement 18.9). A failed preview shows the same line (Decision 4).
- `Show the failing test` shows `The website can't save these files. Run Ghost Run on your own repo to save them.` (Requirement 20.1). Under it come two Copy_Boxes, one labeled `tests/ghost-run/<name>.test.ts` and one labeled `.ghost-run/bugs/<name>.md`, holding the texts `buildFlip` made in the browser (Requirements 20.2, 20.3). It reads every needed input through `runner.read` (Requirement 20.4). It sends no request and writes no file (Requirement 20.5).
- Results go to an `aria-live="polite"` region, as in the earlier slices. Opening the Write_Preview moves focus to its first heading.

### Part B player: src/player/CopyBox.tsx (new, the Copy_Box)

```ts
export type CopyBoxProps = { label?: string; text: string };
```

- A `<pre>` in `ui-monospace` at 16 px with line height 1.5 and `white-space: pre`, so line breaks stay. It has `tabIndex={0}`, a role of region and a label, and it scrolls inside itself (`overflow: auto`, `max-height` in the spacing tokens) (Requirement 21.1).
- A `<button type="button">Copy</button>` calls `navigator.clipboard.writeText(text)` with the whole text (Requirement 21.2). `http://localhost` and `https` are both secure contexts, so the clipboard API is there. If the call fails, it selects the `<pre>` contents (Decision 9).
- The button is a native button, so Enter and Space work, and the shared focus ring style shows (Requirement 21.3). Colors, type, spacing and the 8 px radius come only from the quality.md tokens: `raised` for the box, `text` for the code and `accent` for the focus ring (Requirement 21.4).

### Part B player: src/player/runner.ts (extended)

Adds `read(text: string): Promise<ReadResult | null>` to `Runner`. It sends the existing `{ type: "read", id, answer: text }` message under the same 3 second watchdog and resolves `null` when the watchdog stops the Worker. `check` and everything else stay as they are.

### Configuration

- `package.json` scripts: add `"local": "node tools/local.ts"` (Requirement 1.1). No dependency is added (Requirement 27.2).
- `tsconfig.node.json` already includes `tools` and `tests`. `tsconfig.app.json` already includes `src`. Nothing changes there.

## Data Models

### The Value_Printer forms

| Value | Printed as |
| --- | --- |
| `undefined` | `undefined` |
| `null` | `null` |
| `true`, `false` | `true`, `false` |
| a finite number other than `-0` | `String(n)`, such as `10`, `-1`, `0.5`, `1e+21` |
| `-0` | `-0` |
| `NaN`, `Infinity`, `-Infinity` | `NaN`, `Infinity`, `-Infinity` |
| `BigInt` | `String(b) + "n"`, such as `123n`, `-5n` |
| string | `printString`: double quotes with the escapes in Decision 8, such as `"wait…"`, `"a\nb"`, `"\u00A0"` |
| array | `[a, b, c]`; `[]` when empty |
| array with holes | an empty slot for each hole, as in `[1, , 3]`, with one more comma for a hole at the end, as in `[1, ,]` |
| Plain object | `{}` when empty, else `{ key: value, ... }` in own key order. A key that matches `/^[A-Za-z_$][A-Za-z0-9_$]*$/` prints bare. `__proto__` prints as `["__proto__"]`. Every other key prints with `printString` |
| `Map` | `new Map()` when empty, else `new Map([[k, v], ...])` |
| `Set` | `new Set()` when empty, else `new Set([a, ...])` |
| `Date` | `new Date(<getTime()>)`; `new Date(NaN)` when invalid (Decision 7) |
| `FN_VALUE` | throws `TypeError` (Decision 6) |

The Input_Text of an argument array is `args.map(printValue).join(", ")`. `topScores`'s input `[[10, 9, 2]]` reads to the argument array `[[10, 9, 2]]`, so its Input_Text is `[10, 9, 2]`. `subtract`'s input `[143, 28]` has the Input_Text `143, 28`.

### The Test_File text

With `<n>` as `Room.name`, `<path>` as `importPath(Room.file)` and one `it` block per Matched_Input in input order (Requirements 23.1 to 23.6):

```ts
import { describe, expect, it } from "vitest";
import { <n> } from <printString(path)>;

describe(<printString(n)>, () => {
  it(<printString(n + " gets " + inputText)>, () => {
    expect(<n>(<inputText>)).toEqual(<printValue(answer)>);
  });

  it(...);
});
```

The matcher is `toBeCloseTo(<printValue(answer)>, 9)` when the answer is one number with `Number.isFinite(answer) && !Number.isInteger(answer)`. It is `toEqual(<printValue(answer)>)` for every other answer, including `NaN`, `Infinity`, `-Infinity`, integers, strings, arrays and Plain objects (Requirements 23.5, 23.6, Assumption 9). `it` blocks are separated by one blank line.

For `topScores` in `src/lib/leaderboard.ts` the import is `import { topScores } from "../../src/lib/leaderboard";` (Requirement 23.2) and the first expect line is `expect(topScores([10, 9, 2])).toEqual([10, 9, 2]);` (Requirement 23.7).

### The Handoff_File text

With `<n>` as `Room.name`, `<file>` as `Room.file`, `<N>` as `Ghost.line` and `<fence>` as backticks repeated `max(3, r + 1)` times, where `r` is the longest run of backticks in `Ghost.before` or `Ghost.after`. One fence length serves both blocks (Requirements 24.7, 24.8).

````markdown
# Bugfix Requirements Document

## Introduction

<n> in <file> does not return what its author meant on the inputs below. Ghost Run wrote this from the author's answers.

## Bug Analysis

### Current Behavior (Defect)

1.1 WHEN <n> gets <Input_Text> THEN the system returns <printValue(Room.outputs value)>.

1.2 ...

### Expected Behavior (Correct)

2.1 WHEN <n> gets <Input_Text> THEN the system SHALL return <printValue(answer)>.

2.2 ...

### Unchanged Behavior (Regression Prevention)

3.1 WHEN <n> gets <Input_Text> THEN the system SHALL CONTINUE TO return <printValue(Room.outputs value)>.

3.2 ...

## Suggested Fix

- File: <file>
- Ghost rule: <rule id>
- Change line <N> from:

<fence>
<Ghost.before>
<fence>

- to:

<fence>
<Ghost.after>
<fence>
````

- Sections 1 and 2 list the Matched_Inputs in input order. Section 3 lists the Unchanged_Inputs in input order. Each section counts `<n>` from 1 (Requirements 24.3 to 24.5).
- With no Unchanged_Input, the `### Unchanged Behavior (Regression Prevention)` heading is still written and holds the one line `3.1 WHEN <n> gets an input whose result is already correct THEN the system SHALL CONTINUE TO return that result.` (Requirement 24.6, Decision 14).
- The numbered lines are separated by blank lines (Decision 15).

### Worked check: topScores in crosscheck-demo

The second slice's worked check gives `topScores` eight kept inputs in this order:

| Index | Input | The code (`Room.outputs`) | sort-numeric (`Ghost.outputs`) |
| --- | --- | --- | --- |
| 0 | `[[10, 9, 2]]` | `[9, 2, 10]` | `[10, 9, 2]` |
| 1 | `[[100, 25, 3]]` | `[3, 25, 100]` | `[100, 25, 3]` |
| 2 | `[[5, 40, 300]]` | `[5, 40, 300]` | `[300, 40, 5]` |
| 3 | `[[1, 10, 2]]` | `[2, 10, 1]` | `[10, 2, 1]` |
| 4 | `[[]]` | `[]` | `[]` |
| 5 | `[[1]]` | `[1]` | `[1]` |
| 6 | `[[3, 1, 2]]` | `[3, 2, 1]` | `[3, 2, 1]` |
| 7 | `[[0, 5]]` | `[5, 0]` | `[5, 0]` |

The student answers `[10, 9, 2]` at index 0 and `[100, 25, 3]` at index 1, and `fit` names `sort-numeric`. `splitInputs` then gives `matched = [0, 1]`. Index 2 and index 3 are left out of both lists, because the student did not answer them and the ghost differs from the code there. `unchanged = [4, 5, 6, 7]`. So the Handoff_File holds:

```
1.1 WHEN topScores gets [10, 9, 2] THEN the system returns [9, 2, 10].
1.2 WHEN topScores gets [100, 25, 3] THEN the system returns [3, 25, 100].
2.1 WHEN topScores gets [10, 9, 2] THEN the system SHALL return [10, 9, 2].
2.2 WHEN topScores gets [100, 25, 3] THEN the system SHALL return [100, 25, 3].
3.1 WHEN topScores gets [] THEN the system SHALL CONTINUE TO return [].
3.2 WHEN topScores gets [1] THEN the system SHALL CONTINUE TO return [1].
3.3 WHEN topScores gets [3, 1, 2] THEN the system SHALL CONTINUE TO return [3, 2, 1].
3.4 WHEN topScores gets [0, 5] THEN the system SHALL CONTINUE TO return [5, 0].
```

The lines are shown here without their blank lines. This matches Requirement 24.9 and gives the three kinds of line Requirement 28.4 asks for. The Suggested Fix reads `- File: src/lib/leaderboard.ts`, `- Ghost rule: sort-numeric` and `- Change line 3 from:`. Then come ```` ``` ```` blocks with `  return scores.sort().reverse();` and `  return scores.sort((a, b) => a - b).reverse();`. The Test_File's two `toEqual` checks fail on the real code, which returns `[9, 2, 10]` and `[3, 25, 100]` (Requirement 28.5).

### The Flip_Request and the replies

```json
{ "roomId": "src/lib/leaderboard.ts#topScores", "rule": "sort-numeric",
  "answers": [{ "index": 0, "answer": "[10,9,2]" }, { "index": 1, "answer": "[100,25,3]" }],
  "write": false }
```

| Case | Status | Body |
| --- | --- | --- |
| preview | 200 | `{ "files": [{ "path": "tests/ghost-run/topScores.test.ts", "text": "...", "exists": false }, { "path": ".ghost-run/bugs/topScores.md", "text": "...", "exists": false }], "written": [] }` |
| write | 200 | `{ "files": [], "written": ["tests/ghost-run/topScores.test.ts", ".ghost-run/bugs/topScores.md"] }` |
| not Exported | 200 | the handoff only, with `"message": "This test needs topScores exported from src/lib/leaderboard.ts."` |
| no vitest | 200 | `{ "files": [], "written": [], "install": "npm install --save-dev vitest" }` |
| function value | 200 | `{ "files": [], "written": [], "message": "A test cannot check a function value." }` |
| refused or bad request | 400 | `{ "error": "..." }`, naming no path |
| write failed part way | 500 | `{ "error": "...", "written": [ ...paths written ] }` |

### The State_File

```json
{
  "repo": "crosscheck-demo",
  "rooms": {
    "src/lib/leaderboard.ts#topScores": {
      "attempts": [{ "index": 0, "answer": "[10,9,2]", "real": "[9,2,10]", "ghosts": ["[10,9,2]"] }],
      "ghosts": ["sort-numeric"],
      "beaten": []
    }
  }
}
```

Keys are room ids, which are repo relative. Values are the Tagged encoding texts the page sent and that the server checked. The server adds no time, path or user name (Requirement 9.7).

### The write checks (tools/safe-write.ts)

`root` is `fs.realpathSync(repoPath)`, taken once in `startServer` (Requirement 8.10). The allowed folders are `A1 = root/tests/ghost-run` and `A2 = root/.ghost-run`. For each relative target in one request, `planWrites` runs these steps:

1. Split `rel` into parts. Walk them from `root`, one folder at a time. `lstat` each folder part that exists. A symbolic link gives a refusal (Requirement 8.4). A part that exists but is not a folder also gives a refusal, because nothing could be written below it. Only parts below `root` are checked. `root` is already a Real path, so a link above it, such as `/var` on macOS, is never checked (Requirement 8.14). The first part that does not exist ends the walk. It and the parts after it are the missing folders.
2. `lstat` the target file. A symbolic link gives a refusal (Requirement 8.9). Anything that exists and is not a regular file also gives a refusal. `exists` records whether a regular file is already there (Requirement 12.4).
3. Find the target's Real path. If the file exists, it is `realpath` of the file. If the file does not exist but its folder does, it is the folder's Real path joined with the file name (Requirement 8.12). If the folder does not exist either, it is the Real path of the nearest existing ancestor joined with the remaining parts (Requirement 8.13).
4. Compare the Real path with `A1` and `A2`. It lies inside a folder when it equals the folder or starts with the folder followed by `path.sep` (Requirement 8.11). If it is inside neither, the write is refused (Requirement 8.2).

`planWrites` runs all four steps for every file of the request before it returns. It creates nothing. If any file is refused, it returns `{ ok: false }`, the handler answers 400 and no folder or file is made (Requirements 8.15, 8.16). The checks only read the disk.

`writePlanned` then makes each missing folder with one `fs.mkdirSync` call per part, without `recursive`. Each folder it makes is new, so none can be a link (Requirement 8.5). It opens each target with `O_WRONLY | O_CREAT | O_TRUNC | O_NOFOLLOW` and mode `0o644`, then writes the UTF-8 text. `O_NOFOLLOW` makes the open fail if a link took the file's place after the check. One risk is left. A program on the same laptop could swap a folder for a link between the check and the write. The Local_Server serves one student on their own laptop, and the folder checks run moments before the write, so this design accepts that risk.

### Page state for the flip

```ts
type FlipView =
  | { kind: "idle" }
  | { kind: "asking" }                                   // waiting for the preview
  | { kind: "preview"; reply: FlipReply }                // the Write_Preview
  | { kind: "writing"; reply: FlipReply }
  | { kind: "written"; written: string[]; message?: string }
  | { kind: "failed"; written: string[] }                // Could not write the files.
  | { kind: "website"; texts: FlipTexts };               // Show the failing test
```

## Correctness Properties

A property is a characteristic or behavior that should hold true across all valid executions of a system, essentially a formal statement about what the system should do. Properties serve as the bridge between human readable specifications and machine verifiable correctness guarantees.

The properties below cover the pure logic of this slice: the Value_Printer, the Flip_Writer's classifier and matcher and fence rules, the write safety check, the request predicates, the build check and the state merge. These parts take clear inputs and return clear outputs, and their behavior varies richly with the input, so they earn property based tests. The parts that render the screens, serve HTTP, build the web app and run the Analyzer are covered by example and integration tests in the Testing Strategy instead, because they render UI or exercise fixed wiring where many random iterations add nothing (see the prework classifications).

The prework found several testable criteria that overlap. The reflection folded them so each property below carries unique weight:

- The Value_Printer claims in Requirements 22.2, 22.5 and 22.6 all reduce to one round-trip property over the value arbitrary. Requirement 22.3's "one line, every invisible escaped" is kept as a second, string-focused property because it checks the printed text itself, not only the round-trip.
- The classifier in Requirement 11.5 and the handoff line structure in Requirement 24 are one comprehensive property over the Flip_Writer, because the Matched and Unchanged sets drive both and one well formed result satisfies all the line rules.
- The identifier check in Requirement 8.3 is folded into the write safety property, since the same safe-write path uses it. A focused example set covers the identifier edges.

### Property 1: Value printing round trip

For any value `v` the value arbitrary in `tests/value-arb.ts` makes, evaluating `printValue(v)` inside QuickJS then encoding and decoding the result gives a value that the Grader reports equal to `v`.

**Validates: Requirements 22.2, 22.5, 22.6**

### Property 2: A printed string is one line with every invisible escaped

For any string `s`, `printValue(s)` holds no character that the Grader counts as an Invisible character and no lone surrogate as a raw character, so it stays on one line, and reading it back inside QuickJS gives a string the Grader reports equal to `s`.

**Validates: Requirements 22.3**

### Property 3: A value that holds a function is refused

For any value that is the function marker or holds it anywhere inside, `holdsFunction` reports true and `buildFlip` returns the message `A test cannot check a function value.` with no file text, while for any value the value arbitrary makes, which holds no function, `holdsFunction` reports false.

**Validates: Requirements 22.7**

### Property 4: The flip texts follow the Matched and Unchanged sets

For any Room with a stored real result per input and a Ghost with a result or a throw per input, and any set of answered inputs, `splitInputs` reports as Matched exactly the answered inputs whose Ghost result is not a throw, equals the student's answer by the Grader and differs from the real result by the Grader, and reports as Unchanged exactly the other inputs whose Ghost result is not a throw and equals the real result by the Grader, both in input order; and the Handoff_File text holds one `THEN the system returns` line per Matched input, one `THEN the system SHALL return` line per Matched input, each numbered from 1 in input order, and always holds the `### Unchanged Behavior (Regression Prevention)` subsection, which holds one `3.<n> ... THEN the system SHALL CONTINUE TO return` line per Unchanged input numbered from 1 in input order, or, when there is no Unchanged input, exactly the one line `3.1 WHEN <Room.name> gets an input whose result is already correct THEN the system SHALL CONTINUE TO return that result.`

**Validates: Requirements 11.5, 24.3, 24.4, 24.5, 24.6**

### Property 5: The matcher fits the answer

For any Matched input, the Test_File line uses `toBeCloseTo(<answer>, 9)` when the student's answer is a number with `Number.isFinite` true and `Number.isInteger` false, and uses `toEqual(<answer>)` for every other answer, including `NaN`, `Infinity`, `-Infinity`, integers, `BigInt` values, strings, arrays and Plain objects.

**Validates: Requirements 23.5, 23.6**

### Property 6: The fence clears the longest backtick run

For any `Ghost.before` and `Ghost.after` text, each fenced code block in the Handoff_File uses a run of backticks strictly longer than the longest run of backticks inside either text and at least three, so the block opens and closes cleanly around the code.

**Validates: Requirements 24.8**

### Property 7: A write never lands outside the two allowed folders

For any Analyzed_Repo directory tree, any `Room.name` and any set of target files, every target that `planWrites` accepts has a Real path that lies inside `tests/ghost-run` or `.ghost-run` under the repo's Real path, no accepted target passes through or is a symbolic link inside the repo, a non identifier `Room.name` is refused, and when any target is refused `planWrites` creates no folder and no file.

**Validates: Requirements 8.2, 8.3, 8.4, 8.9, 8.11, 8.12, 8.13, 8.15, 8.16**

### Property 8: The host check accepts only the server's own address

For any host text and any port, `isOwnHost(host, port)` is true only when the text is exactly `127.0.0.1:<port>` or `localhost:<port>` for that port, and is false for a missing header, another host, another port or a trailing or leading character.

**Validates: Requirements 6.1, 6.3**

### Property 9: The post check accepts only JSON with the page's header

For any content type text and any header value, `postAllowed(contentType, ghostRun)` is true only when the media type before any parameter is `application/json` and the header value is exactly `1`, so a parameter such as `; charset=utf-8` is accepted while a different media type or a missing or different header value is refused.

**Validates: Requirements 7.1, 7.2, 7.3**

### Property 10: The build check fires exactly when the app is missing or old

For any set of source file modified times and any index modified time, `needsBuild` is true when the index is missing and otherwise is true exactly when some source time is greater than the index time.

**Validates: Requirements 2.1, 2.2, 2.3**

### Property 11: A served file never escapes dist

For any request path, `distFile(distDir, pathname)` returns either a path whose Real path lies inside the Real path of `distDir` and names a regular file, or null, so a path with `..`, a symbolic link out of `dist`, a missing file or a folder always gives null.

**Validates: Requirements 4.2, 4.3, 4.5, 4.6**

### Property 12: Saving one function's state keeps the others

For any prior State_File that holds entries for a set of functions and any valid posted entry, `mergeState` produces a State_File that holds the posted function's new entry and every other prior entry unchanged, with `repo` set to the Repo_Folder_Name.

**Validates: Requirements 9.3, 9.4, 9.5**

## Error Handling

This slice reuses every error path the earlier slices define for the grade run and the analysis. Those are unchanged. The table lists the paths this slice adds.

| Where | Condition | Behavior |
| --- | --- | --- |
| local.ts main | no repo folder given | print `Give the repo folder to run.` and `Usage: npm run local -- <repo folder>`, exit 1 (Requirements 1.4, 1.6) |
| local.ts main | the Analyzer throws a `PackError` | print only that message, exit 1 (Requirement 1.5) |
| local.ts main | the Analyzer throws any other error | print `The Analyzer stopped with an unexpected error.`, exit 1 (Requirement 1.5) |
| local.ts main | `npm run build` fails | print `Could not build the web app.`, exit 1 (Requirement 2.4) |
| local.ts main | port 4317 is in use (`EADDRINUSE`) | print `Port 4317 is in use. Stop the program using it and try again.`, exit 1 (Requirement 3.3) |
| server routing | `Host` is not an Own_Host | 403, nothing else for that request (Requirements 6.1, 6.2) |
| server routing | a `POST` without `Content-Type: application/json` or without `X-Ghost-Run: 1` | 403, write nothing (Requirements 7.1, 7.2) |
| server routing | a `POST` body over 1 MB | 413, write nothing (Requirement 7.5) |
| server routing | a `POST` body that is not JSON | 400, write nothing (Requirement 7.6) |
| server routing | a method and path not in Requirements 4, 5, 9 or 11, including `OPTIONS` | 404 (Requirement 4.4) |
| server routing | a `GET` path other than `/` and `/api/pack` whose Real path is not a file inside `dist/` | 404, no fallback page (Requirements 4.3, 4.5, 4.6) |
| /api/flip | the request shape is wrong, the Room or Ghost is missing or lacks `outputs`, an `index` is out of range or repeated, or an `answer` cannot be decoded | 400, write nothing (Requirement 11.6) |
| /api/flip | `Room.name` is not an identifier | 400, write nothing (Requirement 8.3) |
| /api/flip | `Room.file` is not a safe repo relative path or resolves outside the repo | 400, write nothing, name no file (Decision 11, Requirements 15.4, 15.5) |
| /api/flip | no Matched_Input | 400, write nothing (Requirement 11.7) |
| /api/flip | the repo does not Has_Vitest | 200 with the install line, write nothing, whatever `write` and whether Exported (Requirements 14.1, 14.4) |
| /api/flip | a value to print holds a function | 200 with `A test cannot check a function value.`, no files, write nothing (Requirement 22.7) |
| /api/flip | the function is not Exported | leave out the Test_File, return `This test needs <name> exported from <file>.`, write only the Handoff_File on `write: true` (Requirements 13.1, 13.2) |
| /api/flip | a write target is refused by Requirement 8 | 400, create no folder and no file (Requirements 8.2, 8.4, 8.9, 8.16) |
| /api/flip | a file text would hold a private path | 400, write nothing (Requirement 15.1) |
| /api/flip | a stored output cannot be decoded or an input cannot be read as an array | 500 with an empty `written`, write nothing (Decision 12) |
| /api/flip | a write fails part way | 500 with the paths already written (Requirement 12.6) |
| /api/state | the body fails any check in Requirement 9.6 | 400, write nothing |
| /api/state | the State_File exists but cannot be read as the right shape | write a new State_File with only the posted entry (Requirement 9.5) |
| /api/state | the State_File path is a link or resolves outside `.ghost-run` | 400, write nothing (Requirements 8.2, 8.9) |
| page, Local_Mode | `GET /api/pack` fails or its body is not a room pack | show `Could not load the functions from your repo. Check the terminal where Ghost Run runs.` (Requirement 16.5) |
| page, Local_Mode | a `POST /api/state` fails | keep the attempt on screen, no retry, resend only at the next state event (Requirements 10.5, 10.6, 10.7) |
| page, Local_Mode | a preview or write request fails | show `Could not write the files.` with the paths the server reports written (Requirements 18.9, Decision 4) |
| page, any mode | the clipboard write fails | select the Copy_Box text so the student can copy it with the keyboard (Decision 9) |

Every message on screen uses plain words and no absolute path, no user name and no email, as the earlier slices and quality.md require. Server error bodies are short JSON that name no path. Results on the Ghost_Answer_Screen are announced to a screen reader through an `aria-live` region. The screen uses a shape and a word for each state, blue and orange, never red and green, and plays no motion under reduced motion.

## Testing Strategy

The slice uses property tests for the pure logic, example and edge tests for the screens and the small file readers, integration tests for the server and a short list of manual acceptance checks. Property tests use fast-check and run at least 100 iterations each. Each property test carries a tag comment in the format `Feature: local-mode-and-flip, Property {number}: {property text}`. The runner is vitest, as tech.md sets.

This slice adds no new dependency (Requirement 27.3). fast-check, vitest, the two QuickJS variants, esbuild and the TypeScript compiler API are already installed. The Local_Server uses only Node built in modules (`node:http`, `node:fs`, `node:path`, `node:url`, `node:child_process`) and the packages already listed (Requirement 27.2).

### Property tests (fast-check, 100 or more iterations)

- Property 1 and Property 2 in `src/engine/literal.test.ts`, over `tests/value-arb.ts`. Property 1 evaluates `printValue(v)` inside QuickJS through `tools/node-sandbox.ts`, then encodes and decodes and asserts `grade` equal, the same path the first slice's answer reader property uses (Requirement 22.6). Property 2 asserts the printed string holds no Invisible character and no raw lone surrogate and round-trips. These tests live under `src/engine` because `literal.ts` is engine code; the engine guard exempts `.test.ts` files and the import of `node-sandbox.ts`.
- Property 3 in `src/engine/flip.test.ts`. Inject `FN_VALUE` at the top level and nested inside arrays, objects, `Map` and `Set` values from the arbitrary and assert `holdsFunction` and the `buildFlip` refusal; assert `holdsFunction` is false for plain values from the arbitrary.
- Property 4 and Property 5 in `src/engine/flip.test.ts`, over a synthetic kept-output table arbitrary in `tests/flip-arb.ts` that builds a Room, a Ghost with a result or a throw per input, encoded `Room.outputs` and `Ghost.outputs`, and a set of answers. Property 4 asserts the Matched and Unchanged sets, the three kinds of handoff line and that the Unchanged subsection is always present, holding the fallback `3.1` line when the generated Room has no Unchanged input. Property 5 asserts the matcher choice for each Matched answer. The arbitrary lives in `tests/` because the engine guard blocks a fast-check import in a non test engine file, as the earlier slices keep their arbitraries out of `src/engine`.
- Property 6 in `src/engine/flip.test.ts`. Generate `before` and `after` with runs of backticks and assert the fence is longer than the longest run and at least three.
- Property 7 in `tests/safe-write.test.ts`. Build a repo tree in a temp folder with `fs.mkdtemp` under `os.tmpdir()`, with generated folders, some as symbolic links, some missing, and generated `Room.name` and target sets. Assert every accepted target resolves inside an allowed folder, a non identifier name is refused and a refusal leaves the disk unchanged. Remove the temp folder when done.
- Property 8 in `tests/local-checks.test.ts` over random host texts and ports. Property 9 in the same file over random content types and header values.
- Property 10 in `tests/dist.test.ts` over random source and index times.
- Property 11 in `tests/dist.test.ts`. Build a `dist` tree in a temp folder with a file, a subfolder and a link that leads outside, and assert `distFile` returns only paths inside `dist` or null for generated request paths including `..` segments and encoded characters.
- Property 12 in `tests/state-file.test.ts`. Generate a prior state with entries for several room ids and a valid posted entry and assert the merge keeps the others and replaces the one.

### Unit, example and edge tests

- Value_Printer examples in `src/engine/literal.test.ts`: `[10, 9, 2]` prints as `[10, 9, 2]` (Requirement 22.4), `__proto__` prints as `["__proto__"]` (Requirement 22.5), a function throws (Decision 6), a hole prints as an empty slot, an invalid date prints as `new Date(NaN)`.
- Flip_Writer examples in `src/engine/flip.test.ts`: the import line `import { topScores } from "../../src/lib/leaderboard";` (Requirement 23.2), the expect line `expect(topScores([10, 9, 2])).toEqual([10, 9, 2]);` (Requirement 23.7), the handoff lines `1.1 WHEN topScores gets [10, 9, 2] THEN the system returns [9, 2, 10].` and `2.1 WHEN topScores gets [10, 9, 2] THEN the system SHALL return [10, 9, 2].` (Requirement 24.9), the Suggested Fix block, a `topScores` Room with no Unchanged_Input whose handoff still holds the heading `### Unchanged Behavior (Regression Prevention)` followed by exactly the one line `3.1 WHEN topScores gets an input whose result is already correct THEN the system SHALL CONTINUE TO return that result.` (Requirement 24.6) and `importPath` cases for `.ts`, `.tsx`, `.js` and a nested folder (Requirement 23.1). A test asserts a sample repo path that starts with `/tmp/` is absent from both texts (Requirements 25.1, 25.2, 25.8) and that both texts hold the Input_Text and the student's value printed by the Value_Printer (Requirement 25.3). A test asserts a handoff holds the three kinds of line (Requirement 25.4). Tests assert the matcher for a finite non integer, for an integer and for `NaN`, `Infinity`, a string, an array and a Plain object (Requirements 25.5, 25.9, 25.10). No test writes a file (Requirements 25.1, 25.7).
- `isExported` examples in `tests/flip-request.test.ts`: a named export, an `export { f }`, an `export { f as g }` that is not Exported under its room name, a default only export that is not Exported and a plain function that is not Exported (Requirement 13).
- `hasVitest` examples in `tests/flip-request.test.ts`: vitest in `dependencies`, in `devDependencies`, absent, and a missing or unreadable `package.json` (Requirements 14.1, 14.2).
- `validState` edge tests in `tests/state-file.test.ts`: a bad `roomId`, an out of range `index`, an undecodable `answer`, a `ghosts` length that does not match the Room's ghost count and a rule id that names no Ghost each reject (Requirement 9.6).
- Page components with a stub runner and stub `postState` and `postFlip`, rendered the way the earlier slices render screens:
  - `src/player/local.test.ts`: `isLocalMode` for port `4317` and other ports (Requirements 16.1, 16.2); `postState` and `postFlip` send the two headers and never retry (Requirements 7.7, 10.6).
  - `src/player/GhostAnswer.test.tsx`: the heading, the replaced line, the Changed line, the three column table through `showValue`, the mode button, the Write_Preview branches (already there line, not exported message, no vitest copy box with no `Write the files`, the function value message), `Cancel` returns and sends no `write: true`, the written list, the Next_Step_Line only when the Handoff_File was written, `Could not write the files.` on failure, and the website texts with two Copy_Boxes and no request (Requirements 17, 18, 19, 20).
  - `src/player/CopyBox.test.tsx`: the whole text is copied on `Copy`, the button is keyboard reachable with a focus ring and the box uses only the tokens (Requirement 21).
  - `src/player/FunctionScreen.test.tsx`: in Local_Mode a state post goes out after an Attempt, after a ghost is named and after the finish banner, and in Website_Mode none goes out (Requirement 10); the header shows `Your repo: <folder name>` and never a path (Requirements 16.3, 16.4).

### Integration tests (the server, on port 0 against a temp repo)

`tests/local-server.test.ts` starts the Local_Server with `startServer` on port 0 and never on port 4317 (Requirement 26.1). It builds the Analyzed_Repo in a temp folder with `fs.mkdtemp` under `os.tmpdir()`, copying a small fixture with `topScores`, a `package.json` with vitest and an `examples`-style pack it passes in, and removes the folder when the tests end (Requirement 26.2). It never builds the web app and never writes a pack into the Ghost Run folder. The tests:

- a request whose `Host` is not an Own_Host gets 403 (Requirement 26.3);
- a `POST` without `X-Ghost-Run: 1` gets 403 and writes nothing (Requirement 26.4);
- a `POST` whose `Content-Type` is not `application/json` gets 403 and writes nothing (Requirement 26.5);
- a write whose target lies outside the two folders is refused and writes nothing, both through a `Room.name` that is not an identifier and through a symbolic link (Requirement 26.6);
- a valid Flip_Request with `write: true` writes the Test_File and the Handoff_File, and with `write: false` writes nothing (Requirement 26.7);
- a repo without vitest gets the install line and writes nothing (Requirement 26.8);
- one test checks together that a function that is not Exported with `write: true` returns `This test needs <name> exported from <file>.`, writes the Handoff_File and writes no Test_File (Requirement 26.9);
- `POST /api/state` writes the State_File and keeps the entries of other functions (Requirement 26.10);
- `GET /api/pack` returns the pack unchanged, `GET /` returns `dist/index.html` from a temp `dist`, a `GET` for a missing file gets 404 and no other path returns the index (Requirements 4, 5).

### Manual acceptance checks

Run by hand per Requirement 28, against the real demo repo at `../crosscheck-demo`:

1. `npm run local -- ../crosscheck-demo` serves the web app at `http://localhost:4317` (Requirement 28.1).
2. On `topScores` in Local_Mode, two answers like the `sort-numeric` ghost open the Mirror (Requirement 28.2).
3. Picking `My ghost's answer`, then `Write the failing test`, then `Write the files` creates `tests/ghost-run/topScores.test.ts` and `.ghost-run/bugs/topScores.md` in crosscheck-demo (Requirement 28.3).
4. The `topScores` handoff holds at least one `THEN the system returns` line, one `THEN the system SHALL return` line and one `THEN the system SHALL CONTINUE TO return` line (Requirement 28.4).
5. `npm test` in crosscheck-demo after the Test_File is written fails on `topScores` (Requirement 28.5).
6. Under `npm run preview` with no Local_Server, the Ghost_Answer_Screen offers `Show the failing test`, which shows the Test_File text and the Handoff_File text each in its own Copy_Box and writes no file (Requirements 28.6, 28.9, 28.10).
7. `npm test`, `npx --no-install tsc -b` and `npm run lint` pass in the Ghost Run folder and the shipped code holds no `TODO` (Requirements 28.7, 28.8).
