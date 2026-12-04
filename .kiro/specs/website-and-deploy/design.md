# Design Document

## Overview

This design builds the fifth slice of Ghost Run: the public website judges open, the beginner helpers on the function screen, the About panel, the access promises, the deploy file and a final debugging pass. Every new page is drawn in the launch look from `.kiro/steering/quality.md`.

It builds on the first slice `run-and-grade`, the second slice `ghosts-and-mirror`, the third slice `local-mode-and-flip` and the fourth slice `mock-defense-and-brief`. Every file, type and name those slices define stays as it is. The room pack contract in structure.md does not change. No field is added to or removed from `RoomPack`, `Room`, `Ghost` or `DefenseBug`. This slice fills nothing new into the pack; it only reads the fields the contract already defines (`Room.outputs`, `Room.ghosts`, `Room.startHere`, `Room.planted`, `Room.codeAnswerOnly`, `Ghost.outputs`, `RoomPack.defenseBugs`).

The slice has five parts, in the task build order the user set.

- **Part A, words and example data.** The marketing words and `PURPOSE` map in `src/player/copy.ts`, the CrossCheck inputs file, the `build:examples` script `tools/examples.ts` and the committed pack `public/examples/crosscheck.json`.
- **Part B, the website pages.** Which screen opens (the route), the Home_Page with its Replay, its Race_Button, the 1978 link and the two Example_Cards, the Start_Here_List on the function list and the About_Panel.
- **Part C, the beginner helpers on the Function_Screen.** The Common_Answer_Button, the Guess_Line, the Pick_One_Button with its Choices, the Choice_Builder and the Purpose_Line.
- **Part D, access and deploy.** Keyboard (J and K, Enter), focus, motion, screen readers, no sound, grading with no network, `vercel.json` and the same headers under `npm run preview`.
- **Part E, the final debugging pass.** The last tasks, which add no behavior and no package and hold the two user input stops.

Out of scope, as requirements.md sets: the MCP server, hooks, the ledger, any server code on the website, any new package and any change to the function under test.

### Build order

The tasks phase follows the order in requirements.md ("Build order for the tasks phase"). Slice 4 is already built and committed when these tasks start, and the user has run W7 and W8 on that build, so step 1 begins on this slice's own work. This design is written so each step stands on the one before it:

1. Part A: `copy.ts`, the inputs file, `tools/examples.ts` and the committed pack.
2. Part B: the route and Home_Page (Requirements 1, 6 to 11), then the Start here parts (Requirements 2 to 5, 13).
3. Part C: the Common_Answer_Button (14), the Guess_Line and the Choices (15 to 19), the Purpose_Line (20).
4. The About_Panel (12), access (21 to 23), no sound (24), then `vercel.json` and the preview headers (26, 27).
5. Part E: the final debugging pass (30 to 38), last. Requirement 31.1 and Requirement 37.1 each stop the task for the user's answer. Requirement 31.1 asks for the W7 and W8 findings the user already gathered on the mock-defense-and-brief build; W7 and W8 are not tasks of this spec.

### Research findings

- **Slice 4 is built before this spec's tasks run.** The mock-defense-and-brief build is underway in the main project and is committed before this spec moves there and its tasks start. That build already holds `plantDefense` and `planterSteps` in `tools/defense.ts`, `draftPack` and `proveRooms` in `tools/analyze.ts` and `usableDefenseBug` in `src/player/pack.ts`, along with the rest of slice 4's modules (such as `GhostMark`, `TopBar`, `swapScreen`, the `Screen` union in `App.tsx` and the extended `Draft` with `files` and `ctx`). No part of this design builds slice 4's code; it only uses and extends what that build ships. This design names those modules as slice 4's design.md names them. Where the built code names something differently, the tasks follow the built code. Where this slice touches one of them, it says which slice owns it.
- **`draftPack` already builds the parts the Examples_Builder needs.** `draftPack(repoPath)` in `tools/analyze.ts` returns the drafted pack and, in the slice 4 build, `files: ParsedFile[]` and `ctx: BundleContext`. `proveRooms(rooms)` proves the run rooms. `plantDefense(rooms, planterSteps(ctx, files))` plants at most one `DefenseBug`. `writePack(outPath, pack, repoPath)` runs `assertNoPrivatePaths` and writes the file. The Examples_Builder reuses all four, so it never re-implements analysis.
- **`analyze()` writes to any `--out` path and runs the planter itself.** The Examples_Builder cannot call `analyze()` directly, because it must keep only three rooms (`partySize`, `clock` and `topScores`) and run the planter on that smaller set (Assumption 7, Requirements 3.4, 5.1). So it calls `draftPack`, `proveRooms`, filters the rooms, then `plantDefense` and `writePack` in that order.
- **`npm run build` is `tsc -b && vite build`.** It runs no Node tool, so it already meets Requirement 3.11. `build:examples` is a separate script that is never chained into `build`.
- **The Value_Printer and the Answer_Reader round trip.** `printValue` in `src/engine/literal.ts` prints a decoded value as literal source text and throws on a value that holds a function. `readAnswer` in `src/engine/answer.ts` reads text back as one value inside QuickJS, which `runner.read` calls in the Worker. So a Choice or the Common_Answer puts `printValue(value)` in the box and the student presses Check, which grades the same text through the same path as a typed answer (Requirements 14.3, 14.4, 18.2, Assumption 12).
- **`showValue` is the display text; `printValue` is the box text.** `showValue` in `src/player/showValue.ts` is for reading (it shows invisible characters as markers); `printValue` is valid source the Answer_Reader can read. The Choices are labeled with `showValue` (Requirement 17.6) but fill the box with `printValue` (Requirement 18.2). The two agree on every value that holds no marker text, which is why the acceptance orders use the `showValue` text.
- **`grade` already dedupes values across the sandbox boundary.** `grade(decode(a), decode(b)).equal` is how `fit.ts` and `inputFlow.ts` compare encoded results. The Choice_Builder reuses it for its dedupe step (Requirement 17.3).
- **The function list order.** `FunctionList` shows run rooms sorted by `usedBy` descending (stable, so pack order breaks ties), then read rooms. This slice adds the Start_Here_List as the first group (Requirement 13) and factors the run order into one helper `functionOrder` that both the list and the J and K keys use (Requirement 21.4).
- **Grading needs no network after load.** The sandbox Worker loads `@jitl/quickjs-singlefile-browser-release-sync`, which inlines the wasm, so QuickJS is in the site's own bundle (tech.md). No request runs at grading time (Requirements 25.1, 25.2). The CSP in `vercel.json` allows `'wasm-unsafe-eval'` and `worker-src 'self'`, which the Worker and QuickJS need.
- **Vite preview headers.** Vite's `preview.headers` object sends the same headers on every served file, so the headers test can compare the object against `vercel.json` (Requirement 27.3). The dev server (`npm run dev`) is not covered by this slice; the policy is tested through `npm run preview`.
- **The crosscheck-demo repo.** `../crosscheck-demo` holds `src/lib/leaderboard.ts` (`topScores`, planted), `src/lib/booking.ts` (`partySize`, planted) and `src/components/new/hours.ts` (`clock`, a module level function using `Math.floor` and comparisons). The Defense_Planter skips planted functions (slice 4), so with only `partySize`, `clock` and `topScores` kept, the planter lands on `clock`: its first comparison `h < 12` flips to `h <= 12` and differs at `[720]` (12:00, which reads `12 PM` and `12 AM`). That is the one Usable_Defense_Bug (Assumption 7).

## Decisions

These settle points the requirements leave to design. Each fits the requirements and the earlier slices. Every word on screen comes from requirements.md or the earlier slices.

1. **The route lives in `App.tsx`.** `App` keeps a `route` state and a small pack cache keyed by name. In Website_Mode the first route comes from the address: an empty `pack` value gives `{ kind: "home" }` and a non empty one loads `/examples/<name>.json` and gives `{ kind: "list", name }` (Requirements 6.1, 6.2). In Local_Mode the route starts at `{ kind: "list" }` on the one `/api/pack` pack and no Home_Page ever shows (Requirements 6.3, 6.4). Navigation from the Home_Page updates the route and pushes `?pack=<name>` (or the bare path for Home) with `history.pushState`, so reload and the back button keep working and slice 4's `swapScreen` animates the change.
2. **The Home_Page loads the CrossCheck pack for the Replay.** When the route is `{ kind: "home" }`, `App` loads `crosscheck` through the first slice's `loadPack` and passes the result to the Home_Page. The Replay reads the `topScores` Room and its `sort-numeric` Ghost from that pack (Requirement 8.1). On a load failure the Home_Page shows the first slice's `Could not load "crosscheck". Check the name in the address.` in the Replay's place and draws the rest of the page (Requirement 8.8).
3. **The Replay reuses the Mirror.** A new `Replay.tsx` composes the second slice's `Mirror` read only and a results strip under each panel. The two results come from `Room.outputs[0]` and `Ghost.outputs[0]` decoded and drawn with `showValue`, so nothing on the Replay is computed and no Sandbox run happens (Requirement 8.4, Assumption 3). The Replay holds no answer box and no button (Requirement 8.6).
4. **The Choice_Builder is a pure player module.** `src/player/choices.ts` uses `decode` and `grade` from `src/engine` and `showValue` from `src/player`. It imports only relative paths and uses no DOM, no Node API and no network (Requirements 17.10, 28.4). It is not under `src/engine`, so it may use `showValue`; the engine guard scans only `src/engine`.
5. **The code's result is always a Choice when any Choice shows.** When the code's own result at the input is not Printable, the Choice_Builder returns no Choices, even though a ghost result might be Printable. This keeps the invariant in Requirement 19.1 that the code's result is one of the Choices whenever the builder returns any, and it never offers a wrong idea with the right answer hidden. In the real packs every code result is Printable, so this is a guard.
6. **The box text is the Value_Printer's text.** A Choice and the Common_Answer_Button both put `printValue(value)` in the answer box (Requirements 14.3, 18.2, Assumption 12). A value `printValue` cannot print (one that holds a function) gives no Choice and no Common_Answer_Button, which is the same Printable test the Choice_Builder uses.
7. **The helpers show only while an input waits and before a ghost is named.** The Common_Answer_Button, the Pick_One_Button and the Choices show only when the Waiting_Input exists and the function is not in Named_Ghost_State (Requirements 14.1, 16.1, 18.5, Assumption 10). Once a ghost is named the Mirror and "Beat your ghost" take over the Help_Row's place.
8. **The Choices stay open for the function once opened.** A `choicesOpen` flag in `Question` turns true when the Pick_One_Button is pressed and stays true until the Function_Screen opens another function, which starts it false (Requirements 18.4, 18.6, Assumption 11). While it is true, each later Waiting_Input that is not in Named_Ghost_State and has at least 2 Choices shows its Choices with no second press.
9. **Picking a Choice checks at once and returns focus to the box.** A picked Choice puts `printValue` text in the box and runs the same `check()` the Check button runs, then hides that input's Choices and moves focus to the answer box, so Enter moves to the next input (Requirements 18.2, 18.3, Assumption 14). The result is announced the same way a typed answer's result is (Requirement 18.8), because `check()` already writes the outcome into the `role="status"` line.
10. **One run order helper.** `functionOrder(rooms)` returns the run tier rooms in the order the function list shows them: the Start here rooms in pack order first, then the rest sorted by `usedBy` descending (stable). The Start_Here_List, the groups below it and the J and K keys all read this one order (Requirements 13.2, 13.3, 21.4, 21.5).
11. **J and K move only on the Function_Screen with a plain key.** A `keydown` listener on the Function_Screen acts on `j` and `k` only when `event.target` is not a text input and no `ctrlKey`, `metaKey`, `altKey` or `shiftKey` is held (Requirement 21.4, Assumption 15). It opens the next or previous run function in `functionOrder` and does nothing at either end (Requirement 21.6). The About_Panel is on the Home_Page, not the Function_Screen, so J and K never reach it while it is open (Requirement 21.7).
12. **The About_Panel is a modal dialog.** `About.tsx` is a `<div role="dialog" aria-modal="true">` over the Home_Page. Opening it moves focus into the panel; Escape or its `Close` button closes it and returns focus to the `About` control (Requirements 12.1, 12.7). It lists `RULE_CARDS` from `src/engine/rules.ts` in that object's key order (Requirement 12.4) and holds the four steps, the two "what is real" lines, the inspiration line and the `See the code` link to `REPO_URL` verbatim (Requirements 12.2, 12.3, 12.5, 12.6).
13. **The Top_Bar link and the Large_Title open the Home_Page on the website.** `App` passes slice 4's `TopBar` and the function list's Large_Title an `onHome` that, in Website_Mode, routes to `{ kind: "home" }` and, in Local_Mode, routes to `{ kind: "list" }` (the fourth slice's behavior) (Requirements 6.5, 6.6, Assumptions 16, 17).
14. **The Examples_Builder keeps the chosen rooms before the planter runs.** It filters the proven rooms to the Start here ids and `topScores`, orders them Start here first then `topScores`, then runs `plantDefense` on that smaller list, so the planter lands on `clock` (Requirements 3.4, 3.5, 5.1, Assumption 7). It never touches `public/examples/buggy-1978.json` (Requirement 3.6).
15. **No new behavior in Part E.** The Debug_Pass walks flows, fits windows, checks keyboard, motion and the console, and asks the user twice. Any fix is a change to existing code, layout or data, never a new feature or package (Requirements 30.2, 30.3).

## Architecture

```mermaid
flowchart LR
  subgraph tools["tools/ (Node only)"]
    EX["examples.ts (new)\nExamples_Builder, build:examples"]
    AN["analyze.ts (slice 1, slice 4)\ndraftPack, proveRooms"]
    DE["defense.ts (slice 4)\nplantDefense, planterSteps"]
    PK["pack.ts (slice 1)\nwritePack, assertNoPrivatePaths"]
  end
  subgraph engine["src/engine/ (pure, unchanged)"]
    EN["encode.ts (decode)"]
    GR["grade.ts (grade)"]
    LI["literal.ts (printValue)"]
    RU["rules.ts (RULE_CARDS)"]
  end
  subgraph player["src/player/ (React + Worker)"]
    APP["App.tsx (extended)\nroute, pack cache"]
    CO["copy.ts (extended)\nHEADLINE, PURPOSE, REPO_URL"]
    HO["Home.tsx (new)\nHome_Page"]
    RP["Replay.tsx (new)"]
    AB["About.tsx (new)"]
    CH["choices.ts (new)\nChoice_Builder"]
    FL["FunctionList.tsx (extended)\nStart_Here_List, functionOrder"]
    FS["FunctionScreen.tsx (extended)\nHelp_Row, Guess_Line, Purpose_Line, J/K"]
    MI["Mirror.tsx (slice 2)"]
    SV["showValue.ts (slice 1)"]
    PK2["pack.ts (slice 1, slice 4)\nloadPack, usableDefenseBug"]
    TB["TopBar.tsx (slice 4)"]
    SW["swap.ts (slice 4)\nswapScreen"]
  end
  CFG["vercel.json (new)\nvite.config.ts preview.headers (extended)"]
  JSON[("public/examples/crosscheck.json\n(committed)")]

  EX --> AN
  EX --> DE
  EX --> PK
  EX --> JSON
  APP --> CO
  APP --> HO
  APP --> AB
  APP --> FL
  APP --> FS
  APP --> PK2
  APP --> TB
  APP --> SW
  HO --> RP
  HO --> CO
  RP --> MI
  RP --> SV
  AB --> RU
  AB --> CO
  FS --> CH
  CH --> EN
  CH --> GR
  CH --> SV
  CH --> LI
```

Boundaries that never bend, carried from the earlier slices:

- `src/engine` stays pure and this slice adds no module to it. The Choice_Builder lives in `src/player`, so `tests/engine-guard.test.ts` is unaffected (Requirement 28.4).
- Repo code runs only inside QuickJS. A Choice and the Common_Answer are checked through the Worker by the same `runner.check` a typed answer uses (Requirements 14.4, 18.2).
- The website fetches only from its own origin. In Website_Mode the page fetches only `/examples/*.json` (Requirement 28.1). The CSP's `connect-src 'self'` and `default-src 'self'` enforce it.
- No package is added. The Examples_Builder uses `typescript`, `esbuild` and the QuickJS packages already listed through the slice 1 and slice 4 tools (Requirements 28.2, 28.3).
- The website runs no server code; `vercel.json` serves `dist/` as plain files (Requirements 26.2, 39).

### The route and the pack cache

```mermaid
flowchart TD
  START["App mounts"] --> MODE{modeOf(port)}
  MODE -->|local| LLIST["load /api/pack\nroute = list, no Home"]
  MODE -->|website| PV{packValue(search)}
  PV -->|empty| HOME["route = home\nload crosscheck for the Replay"]
  PV -->|name| WLIST["load /examples/name.json\nroute = list"]
  HOME --> RACE["Race this ghost yourself\nopen topScores from crosscheck"]
  HOME --> C1978["New to code / 1978 card\nopen subtract or list from buggy-1978"]
  HOME --> CCARD["CrossCheck card\nlist from crosscheck"]
  HOME --> ABOUT["About -> modal dialog"]
  RACE --> FUNC["route = function"]
  C1978 --> FUNC
  WLIST --> FUNC
```

`App` keeps `packs: Map<string, PackResult>` and a `loadNamed(name)` that loads once and caches. Navigation that needs a pack (`Race this ghost yourself`, the 1978 link, each Example_Card) awaits `loadNamed`, sets the route and pushes the address inside slice 4's `swapScreen`. A failed `loadNamed` routes to a list screen that shows the first slice's `Could not load` message, the same path a bad `?pack=` takes today.

### Building the Choices

```mermaid
sequenceDiagram
  participant Q as Question (Function_Screen)
  participant C as buildChoices (choices.ts)
  participant G as grade (engine)
  participant R as runner.check (Worker)
  Q->>C: room, inputPosition
  C->>C: candidates = [code, ...ghosts] decoded, skip null and non Printable
  C->>G: dedupe by grade(decode)
  C->>C: keep at most 4, text = showValue, sort by text, rotate left by i mod n
  C-->>Q: Choice[] (value, text)
  Note over Q: student picks a Choice
  Q->>Q: box = printValue(value)
  Q->>R: check(bundle, input, box)
  R-->>Q: graded, announced in the status line
  Q->>Q: hide this input's Choices, focus the box
```

## Components and Interfaces

Types are TypeScript. Every type from the earlier slices is imported from its home module and never redefined.

### Part A player: src/player/copy.ts (extended)

```ts
export const APP_NAME = "Ghost Run";              // slice 1, unchanged
export const HEADLINE = "Ghost Run";              // Requirement 1.2
export const TAGLINE = "";                        // Requirement 1.3
export const ONE_LINE =
  "Ghost Run runs your wrong idea beside your real code. When your wrong idea is what you meant, it files the bug."; // Requirement 1.4
export const REPO_URL = "https://github.com/anandindukuri-hub/ghost-run"; // Requirement 1.13
export const PURPOSE: Record<string, string> = {
  "src/lib/leaderboard.ts#topScores": "Meant to put the highest score first on the leaderboard.",
  "src/lib/booking.ts#partySize": "Meant to count the guests: adults plus kids.",
  "src/components/new/hours.ts#clock": "Writes a restaurant's hours as clock times, like 12:30 PM.",
  "subtract.js#subtract": "Subtracts the second number from the first, column by column.",
}; // Requirements 1.5 to 1.11
```

The Home_Page and the Function_Screen take these words only from this file (Requirement 1.12). `PURPOSE` keys are room ids; a planted function's sentence says what it was meant to do (Requirements 1.11, 20.4).

### Part A tools: tools/examples.ts (new, the Examples_Builder)

```ts
// node tools/examples.ts  (wired as "build:examples" in package.json)
export const REPO = "../crosscheck-demo";
export const OUT = "public/examples/crosscheck.json";
export const KEEP_EXTRA = "src/lib/leaderboard.ts#topScores";
export async function buildExamples(repoPath?: string, outPath?: string): Promise<void>;
```

- `buildExamples` resolves `../crosscheck-demo` against this repo. If it is missing or not a folder it prints the reason, writes no file and exits 1 (Requirement 3.9). It reuses `checkFolder` through `draftPack`, which already throws a `PackError` with that message.
- It calls `draftPack(repoPath)`, then `proveRooms(draft.pack.rooms)`.
- It reads the Start here ids from the inputs file through `readPreparedInputs("crosscheck-demo")` and builds the keep list: the Start here ids in file order, then `KEEP_EXTRA`. If any kept id is not among the proven rooms, it prints the missing id, writes no file and exits 1 (Requirement 3.10).
- It keeps only those rooms, in Start here order then `topScores` (Requirements 3.4, 3.5, Assumption 5).
- It runs `plantDefense(kept, planterSteps(draft.ctx, draft.files))` and sets `defenseBugs` on the pack (Requirements 5.1, 5.2).
- It builds `pack = { ...draft.pack, rooms: kept, defenseBugs }` with `repo` set to `repoNameOf(repoPath)`, which is `crosscheck-demo` (Requirement 3.3), and calls `writePack(outPath, pack, repoPath)`, which runs `assertNoPrivatePaths` and writes `public/examples/crosscheck.json` (Requirements 3.2, 3.7).
- It never reads or writes `public/examples/buggy-1978.json` (Requirement 3.6). `OUT` does not match the `public/examples/local-*.json` git ignore rule, so the file can be committed (Requirements 3.8, 8 of structure.md).
- `package.json` gains `"build:examples": "node tools/examples.ts"`. `build` stays `tsc -b && vite build` and chains neither the Analyzer nor this script (Requirements 3.1, 3.11).

### Part B player: src/App.tsx (extended)

```ts
type Route =
  | { kind: "home" }
  | { kind: "list"; name: string }
  | { kind: "function"; name: string; room: Room; startAt?: number }
  | { kind: "planted"; name: string; text: string }  // slice 4, now carries the pack name
  | { kind: "brief"; name: string; lines: BriefLine[] };
```

- `App` keeps `route`, `packs: Map<string, PackResult>` and slice 4's `session`. `modeOf(location.port)` picks the mode once.
- In Local_Mode it loads `/api/pack` as today and routes to `{ kind: "list" }` with no Home_Page (Requirements 6.3, 6.4).
- In Website_Mode it reads `packValue(location.search)`. Empty routes to `{ kind: "home" }` and loads `crosscheck` for the Replay (Decision 2); a name loads that pack and routes to `{ kind: "list", name }` (Requirements 6.1, 6.2).
- `navigate(route, name?)` loads the named pack if needed, sets the route and pushes the address, all inside `swapScreen` (slice 4). `openHome()` routes to `{ kind: "home" }` on the website and to the loaded pack's list in Local_Mode (Decision 13).
- It renders slice 4's `TopBar` above every screen except the function list and the Home_Page (the Home_Page draws its own Top_Bar, Requirement 7.8). `TopBar`'s `onHome` and the function list's Large_Title call `openHome()`.
- On the website the Home_Page gets `onRace`, `onExampleList(name)`, `on1978Function`, `on1978List` and `onAbout` callbacks (Requirements 9.3, 10.2, 10.4, 10.5).

### Part B player: src/player/Home.tsx (new, the Home_Page)

```ts
export type HomeProps = {
  crosscheck: PackResult | null; // null while it loads
  onRace: () => void;
  onExampleList: (name: string) => void; // "crosscheck" or "buggy-1978"
  on1978Function: () => void;
  onAbout: () => void;
};
export function Home(props: HomeProps): JSX.Element;
```

- `<main className="home-page">` with the Top_Bar (the Ghost_Mark and `Ghost Run` on the left, `About` on the right) above the First_Screen (Requirement 7.8). The First_Screen holds, top to bottom: the Ghost_Mark at 80 px with its trail, `HEADLINE` as the title, `ONE_LINE` at 28 px in the soft color, the Replay's caption at 16 px in the muted color, the Replay, the Race_Button and its line at 14 px in the muted color (Requirement 7.1).
- `TAGLINE` is empty, so no tagline element renders and `ONE_LINE` stays at 28 px (Requirements 7.3, 7.4). The code reads `TAGLINE` and branches, so setting a tagline later drops `ONE_LINE` to 20 px with no other change.
- The Replay's caption is `A student said topScores([10, 9, 2]) returns [10, 9, 2]. Their wrong idea runs on the right.` (Requirement 8.5).
- The Replay is `<Replay pack={crosscheck.pack} />` when the load worked, else the `Could not load` message in its place (Requirement 8.8).
- The Race_Button is the page's one Filled_Pill `Race this ghost yourself` with the line `Make the same mistake twice and your ghost appears.` under it (Requirements 9.1, 9.2). It calls `onRace` and works the moment it shows (Requirements 9.3, 9.4).
- Below the First_Screen: the link `New to code? Start with the 1978 room.` at 28 px calling `on1978Function` (Requirements 10.1, 10.2), then the two Example_Cards (`The 1978 room` with `BUGGY's subtraction ghosts` and `CrossCheck` with `An app I built in October, used as an example repo`), each one link, 160 px tall, 32 px padding, name at 28 px, line in the soft color, a round arrow on the right; the 1978 card in the 1978 green (Requirements 10.3, 10.6, 10.7). Each section starts 120 px below the one above (Requirement 10.8).
- The footer: a hairline, the Ghost_Mark at 18 px and `Ghost Run` in the muted color (Requirement 11.1).
- Motion (CSS only): the big mark floats 6 px up and back once over 4 seconds; each section below the First_Screen fades up 16 px over 600 ms once as it scrolls into view (an `IntersectionObserver` adds a class); the First_Screen shows with no reveal (Requirements 11.2, 11.3, 11.4). The Home_Page is the one screen that scrolls, only below the First_Screen (Requirement 11.5). Reduced motion rests every part in its end state (Requirement 22.2).

### Part B player: src/player/Replay.tsx (new)

```ts
export type ReplayProps = { pack: RoomPack };
export function Replay({ pack }: ReplayProps): JSX.Element | null;
```

- It finds the `topScores` Room and its `sort-numeric` Ghost. It draws `<Mirror room={room} ghost={ghost} />` read only (the Mirror draws the two panels, the labels `The code` and `Your ghost`, the badge `Split at line 3` and the lit Changed line `return scores.sort().reverse();`) and a results strip under each panel: `[9, 2, 10]` under `The code` from `Room.outputs[0]` and `[10, 9, 2]` under `Your ghost` from `Ghost.outputs[0]`, each decoded and drawn with `showValue` (Requirements 8.1 to 8.4). It holds no answer box and no button (Requirement 8.6). The Mirror already gives each side room for at least 50 characters at 1152 px (quality.md), which meets Requirement 8.7.
- The Mirror's race in plays once when the Home_Page opens (Requirement 8.5 of the motion rule and Requirement 11). If the Room or the Ghost is missing, `Replay` returns the `Could not load` message, which the Home_Page also handles for a failed load.

### Part B player: src/player/About.tsx (new, the About_Panel)

```ts
export type AboutProps = { onClose: () => void };
export function About({ onClose }: AboutProps): JSX.Element;
```

- `<div className="about-panel" role="dialog" aria-modal="true" aria-labelledby>`. On mount it focuses its first element; Escape or the `Close` button calls `onClose`, which the Home_Page uses to return focus to `About` (Requirements 12.1, 12.7).
- The four steps as numbered rows in one rounded group, the two "what is real" lines, the `RULE_CARDS` list (each entry's `wrong` and `truth` in key order), the inspiration line and the `See the code` link to `REPO_URL`, all verbatim from Requirement 12 (Requirements 12.2 to 12.6). The link is underlined (Requirement 22.6). The panel uses the launch look panels, Pills and tokens (Requirement 12.8).

### Part B player: src/player/FunctionList.tsx (extended)

```ts
export function functionOrder(rooms: Room[]): Room[]; // Decision 10, Requirement 21.4
```

- `functionOrder` returns the run rooms in list order: the rooms with `startHere === true` in pack order, then the remaining run rooms sorted by `usedBy` descending (stable).
- `FunctionList` shows the Start_Here_List as its first group headed `Start here` when the pack has at least one Start here room, listing those rooms in pack order, each row drawn as the fourth slice draws a function row (Requirements 13.1, 13.2, 13.6). The `Functions you can run` group then shows the remaining run rooms, so no function shows twice (Requirement 13.3). Read rooms stay in their group. The Start_Here_List shows in both modes wherever the pack has a Start here room (Assumption 6).
- `HomeScreen` (the function list screen) gets an `onHome` so the Large_Title opens the Home_Page on the website (Decision 13).

### Part C player: src/player/choices.ts (new, the Choice_Builder)

```ts
import { decode } from "../engine/encode.ts";
import { grade } from "../engine/grade.ts";
import { holdsFunction, printValue } from "../engine/literal.ts";
import type { Room } from "../engine/types.ts";
import { showValue } from "./showValue.ts";

export type Choice = { value: unknown; text: string; box: string }; // text = showValue, box = printValue
export function buildChoices(room: Room, index: number): Choice[];
```

Steps, in order (Requirement 17):

1. If `room.outputs?.[index]` is absent, return `[]` (Requirement 17.9).
2. Candidates in order: the code's result, then each Ghost's result at `index` in ghost order, each `decode`d. Skip a Ghost whose `outputs[index]` is `null` (Requirements 17.1, 17.2).
3. If the code's own candidate is not Printable (`holdsFunction` true), return `[]` (Decision 5). Skip any other candidate that is not Printable (Requirement 17.4).
4. Dedupe: skip a candidate the Grader reports equal to one already kept (`grade(kept, candidate).equal`) (Requirement 17.3).
5. Keep at most 4, the first 4 in candidate order (Requirement 17.5).
6. For each kept value, `text = showValue(value)` and `box = printValue(value)` (Requirements 17.6, 18.2).
7. Sort the kept Choices by `text` with the default string compare (UTF-16 code units) (Requirement 17.7).
8. Rotate the sorted list left by `index % list.length` (Requirement 17.8).

The module uses no DOM, no Node API and no network and imports only relative paths (Requirements 17.10, 28.4).

### Part C player: src/player/FunctionScreen.tsx (extended)

The `Question` component gains the Help_Row, the Guess_Line, the Purpose_Line and the J and K keys. Nothing in the existing fit, grade, mirror or flip flow changes.

- **Purpose_Line.** On the name row, after `room.file`, render `PURPOSE[room.id]` as `<p className="function-screen-purpose">` at 14 px in the muted color when the key is present, else render nothing (Requirements 20.1 to 20.3). Shown in both modes (Assumption 8).
- **Guess_Line.** `<p className="question-guess">Take a guess. Even a wrong guess helps you learn.</p>` at 14 px in the soft color under the question, shown while no input of the function has been answered in this page load and hidden after the first answer (Requirements 15.1 to 15.4). It tracks `attempts.length === 0` on the function's fresh `Question` (keyed by `room.id`).
- **Help_Row.** A new `<div className="help-row">` under the answer box row. It shows only when `input` is the Waiting_Input (`!answered`), the function is not in Named_Ghost_State (`named === null`) and Check is enabled or the row is the Choices (Requirements 14.1, 16.1). It holds:
  - The Common_Answer_Button `Try a common wrong answer` (a Clear_Pill) in Website_Mode on an Example_Function, under all of Requirement 14.1: the first Ghost has a non null `outputs[index]`, the Grader reports it different from `room.outputs[index]` and the Common_Answer is Printable. Pressing it sets the box to `printValue(commonAnswer)` and checks nothing (Requirements 14.2, 14.3). It is hidden while the Choices are open (Requirement 14.7).
  - The Pick_One_Button `Not sure? Pick one.` (a Clear_Pill) when the Choices are not open and `buildChoices(room, index)` returns at least 2 (Requirements 16.1, 16.4). It shows beside the Common_Answer_Button when both show (Requirement 16.2). Pressing it sets `choicesOpen` true and replaces both buttons with the Choices (Requirement 18.1).
  - The Choices, each a Clear_Pill with its `text` in the code font, when `choicesOpen` is true and the builder returns at least 2 (Requirements 16.4, 18.4). Every Choice is disabled while Check is disabled because the Sandbox is not ready (Requirement 18.7). Picking a Choice sets the box to its `box` text, runs `check()`, then hides that input's Choices and focuses the box (Requirements 18.2, 18.3, Decision 9). The result is announced through the existing status line (Requirement 18.8).
  - `choicesOpen` is a `Question` state that starts false and resets when the function's `Question` remounts on a new `room.id` (Requirements 18.6, 18.4, Assumption 11). While the function is in Named_Ghost_State the Help_Row shows no Choices and no Pick_One_Button (Requirement 18.5).
- **Example_Function test.** `mode === "website"` and the pack was loaded from `/examples/<name>.json`. `App` passes a `beginner` flag (true for a website example pack) to the Function_Screen for the Common_Answer_Button's gate (Assumption 8). The Pick_One_Button, the Choices, the Guess_Line and the Purpose_Line do not read it; they work in both modes (Requirements 15.4, 16.3, 20.1).
- **J and K.** A `keydown` listener on `document`, active while the Function_Screen is mounted, opens the next (`j`) or previous (`k`) run function in `functionOrder(rooms)` when `event.target` is not an `input`, `textarea` or editable and no modifier is held, and does nothing at either end (Requirements 21.4 to 21.6, Decision 11). Enter in the box already checks or moves on (Requirements 21.2, 21.3), unchanged from the second slice.

### Part D: deploy and config

- **`vercel.json`** at the repo root holds exactly the JSON in Requirement 26.1: `$schema`, `outputDirectory: "dist"` and the three Security_Headers on `source: "/(.*)"` (Requirement 26.1). The site runs no server code (Requirement 26.2).
- **`vite.config.ts`** gains `preview: { headers: { ... } }` with the three Security_Headers, the same keys and values as `vercel.json` (Requirements 27.1, 27.2). `worker: { format: "es" }` and the React plugin stay.

```ts
// vite.config.ts (added)
preview: {
  headers: {
    "Content-Security-Policy":
      "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; worker-src 'self'; img-src 'self' data:; connect-src 'self'",
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "no-referrer",
  },
},
```

If the Sandbox fails to start under the CSP, the feature reports the exact browser console error to the user and leaves the policy in both files unchanged until the user approves a change (Requirements 27.4, 27.5, 36.3).

- **No sound.** No screen uses an `audio` element, an `Audio` object or the Web Audio API (Requirements 24.1, 24.2). A test scans the source for them.
- **Access.** Every action is reachable by keyboard with the shared focus ring on every focusable element, the Home_Page and the About_Panel included (Requirements 21.1, 22.1). Reduced motion rests every animated part in its end state and swaps screens at once (Requirements 22.2, 22.3). Results are announced through the existing `role="status"` lines (Requirement 22.4). States use a shape and a word, never color alone, and every inline link is underlined (Requirements 22.5, 22.6). The new parts follow the launch look and its tokens, each screen shows at most one Filled_Pill and nothing loads from outside the site (Requirement 23).

## Data Models

### The CrossCheck inputs file (`examples/inputs/crosscheck-demo.json`)

```json
{
  "startHere": ["src/lib/booking.ts#partySize", "src/components/new/hours.ts#clock"],
  "inputs": {
    "src/components/kit/typo.ts#smart": ["[\"wait...\"]", "[\"it's here\"]"],
    "src/lib/leaderboard.ts#topScores": ["[[10, 9, 2]]", "[[100, 25, 3]]"],
    "src/lib/booking.ts#partySize": ["[\"2\", \"1\"]", "[\"4\", \"0\"]", "[\"1\", \"3\"]", "[\"10\", \"2\"]"],
    "src/components/new/hours.ts#clock": ["[750]", "[30]", "[720]", "[45]"]
  }
}
```

`clock` is added after `partySize` in `startHere` and mapped to `[750]`, `[30]`, `[720]`, `[45]` in that order; every other entry stays as it was (Requirements 2.1 to 2.3).

### The committed CrossCheck pack (`public/examples/crosscheck.json`)

The Examples_Builder writes a `RoomPack` with `repo: "crosscheck-demo"` and three rooms in this order: `partySize`, `clock`, `topScores` (Start here first, then `topScores`). `partySize` and `clock` carry `startHere: true` with their prepared inputs first in `Room.inputs` (Requirements 4.1, 4.2). Each Start here room has at least one Ghost whose `Ghost.outputs` the Grader reports different from `Room.outputs` on at least 2 of its prepared inputs (Requirement 4.3). `topScores` keeps its `sort-numeric` Ghost for the Replay. `defenseBugs` holds exactly one Usable_Defense_Bug whose `roomId` is `clock` (Requirements 5.2, Assumption 7). The pack holds only repo relative paths (Requirement 29.1), enforced by `assertNoPrivatePaths` at write time.

### Worked checks for the Choice_Builder

| Where | Candidates (decoded) | Kept, deduped | Sorted by text | Rotate left by | Result |
| --- | --- | --- | --- | --- | --- |
| `topScores` `[[10, 9, 2]]`, pos 0 | code `[9, 2, 10]`, sort-numeric `[10, 9, 2]` | both | `[10, 9, 2]`, `[9, 2, 10]` | 0 | `[10, 9, 2]`, `[9, 2, 10]` (19.4) |
| `subtract(143, 28)`, pos 0 | code `115`, buggy-1978 `125`, no-decrement `125` | `115`, `125` | `115`, `125` | 0 | `115`, `125` (19.5) |
| `subtract(400, 1)`, pos 2 | code `399`, buggy-1978 `401`, no-decrement `409` | all three | `399`, `401`, `409` | 2 | `409`, `399`, `401` (19.6) |

The sort compares the `showValue` text by UTF-16 code units, so `[1...` sorts before `[9...` because `'1'` (49) is below `'9'` (57), and `399` sorts before `401` before `409` by the first digit (Assumption 13).

### The `PURPOSE` map

The four entries in `copy.ts` above cover the two example packs: `topScores`, `partySize` and `clock` from CrossCheck and `subtract` from the 1978 pack. Each sentence stays true of the function's code; the two planted functions (`topScores`, `partySize`) say what they were meant to do (Requirements 1.10, 1.11, 20.4).

### The deploy file (`vercel.json`)

Exactly the JSON in Requirement 26.1, verified byte for byte by a test (Requirement 26.3). The `preview.headers` object in `vite.config.ts` holds the same three header keys and values, verified equal by a test (Requirement 27.3).

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system, essentially a formal statement about what the system should do. Properties serve as the bridge between human readable specifications and machine verifiable correctness guarantees.*

Most of this slice is website pages, config files, a Node build script and a manual debugging pass, which the prework classified as example, integration or smoke work. The one body of pure logic whose behavior varies meaningfully with its input is the Choice_Builder, together with the Answer_Reader round trip the Choices depend on. Requirement 19 names these fast-check properties. The reflection folded the step by step rules of Requirement 17 into the three Choice_Builder properties and kept the concrete choice orders (Requirements 19.4 to 19.6) as example tests, since they are single cases of the same builder.

### Property 1: The Choices are at most four, pairwise distinct and always include the code's answer

*For any* Room with a stored result at an Input_Position and any Input_Position, the Choice_Builder returns at most 4 Choices, no two of which the Grader reports equal, and whenever it returns any Choice the code's result at that position is one of them.

**Validates: Requirements 19.1, 17.1, 17.3, 17.5**

### Property 2: The Choices are the sorted list rotated left by the input position

*For any* Room and Input_Position `i`, the Choices the builder returns equal the kept Choices sorted by their `showValue` text in UTF-16 code unit order and then rotated left by `i` modulo the count of Choices.

**Validates: Requirements 19.2, 17.6, 17.7, 17.8**

### Property 3: A null ghost result adds no Choice

*For any* Room and Input_Position, adding a Ghost whose `Ghost.outputs` holds `null` at that position leaves the set of Choices the builder returns unchanged.

**Validates: Requirements 19.3, 17.2**

### Property 4: The Value_Printer and the Answer_Reader round trip

*For any* Printable decoded value, the Answer_Reader reads the Value_Printer's text of that value back as a value the Grader reports equal to the original.

**Validates: Requirements 19.7, 14.3, 18.2**

## Error Handling

- **A missing or broken CrossCheck pack on the Home_Page.** `loadPack("crosscheck")` failing gives the first slice's `Could not load "crosscheck". Check the name in the address.`, which the Home_Page shows in the Replay's place while drawing the rest of the page (Requirement 8.8). The Race_Button and the CrossCheck card then route to a list screen that shows the same message, the path a bad `?pack=` already takes.
- **A missing or malformed room or ghost in the Replay.** If the `topScores` Room or its `sort-numeric` Ghost is absent, or `Room.outputs[0]` or `Ghost.outputs[0]` cannot be decoded, `Replay` shows the `Could not load` message rather than throwing, so one bad pack never blanks the Home_Page.
- **The Examples_Builder on a missing repo or a missing room.** A missing or non folder `../crosscheck-demo` prints the `PackError` reason, writes no file and exits 1 (Requirement 3.9). A kept id (`startHere` entry or `topScores`) not found among the proven rooms prints the missing id, writes no file and exits 1 (Requirement 3.10). `assertNoPrivatePaths` throwing at write time leaves no file.
- **The Choice_Builder on absent or unprintable results.** No stored code result at the position gives no Choices (Requirement 17.9). A code result that is not Printable gives no Choices (Decision 5). A Ghost with `null` or an unprintable result at the position is skipped, never shown (Requirements 17.2, 17.4). Fewer than 2 Choices hides the Pick_One_Button (Requirement 16.1).
- **Picking a Choice while the Sandbox is not ready.** Every Choice is disabled until `runner.isReady`, the same gate Check uses, so a pick never runs against a cold sandbox (Requirement 18.7). A pick runs the same `check()` as a typed answer, so a stale result, a timeout, a too big answer or an unreadable value all reach the student through the existing result words (Requirement 18.8).
- **The CSP blocking the Sandbox.** If QuickJS fails to start under the Content-Security-Policy, the feature reports the exact browser console error to the user and keeps the policy in `vercel.json` and `vite.config.ts` unchanged until the user approves a change (Requirements 27.4, 27.5, 36.3). The Debug_Pass never edits the policy on its own.
- **The two Debug_Pass stops.** Requirement 31.1 (the W7 and W8 findings: the user's browser check at phone and laptop widths and demo path audit, both run on the mock-defense-and-brief build before this spec's tasks start) and Requirement 37.1 (the user's `npm run preview` check) each stop the task and wait for the user's answer. Neither task is marked done before the user answers (Requirement 31.1, 37.1). If the user reports no finding, the Debug_Pass records that and continues (Requirement 31.3).

## Testing Strategy

The runner is vitest. Tests for `src/` sit beside their module as `*.test.ts` or `*.test.tsx`; tests for `tools/` sit in `tests/`. Player tests render with `renderToStaticMarkup` from `react-dom/server` and drive logic through stub runners and callbacks, with no jsdom, the pattern the earlier slices use. No package is added (Requirement 28.2).

### Property tests (fast-check, 100 or more iterations)

Each property test uses `fast-check` (already listed), runs at least 100 iterations and carries a tag comment in this format:

`// Feature: website-and-deploy, Property {number}: {property text}`

- **Property 1, Property 2, Property 3** in `src/player/choices.test.ts`, over an arbitrary that builds a small Room with `outputs` and per Ghost `outputs` as encoded values (reusing `tests/value-arb.ts` through `encode`), some ghost outputs `null`, plus an Input_Position. Property 2 compares `buildChoices` against a plain sort then rotate model. Property 3 inserts a null ghost and checks the Choice set is unchanged.
- **Property 4** in `src/engine/answer.test.ts` (extended) or `src/player/choices.test.ts`, over Printable values from `tests/value-arb.ts`: `readAnswer(quickjs, printValue(v))` reads a value the Grader reports equal to `v`. It runs the Answer_Reader in Node QuickJS, as the existing answer tests do.

### Example and edge tests

- `src/player/copy.test.ts`: `HEADLINE`, `TAGLINE`, `ONE_LINE`, `REPO_URL` and the four `PURPOSE` entries equal the required strings (Requirements 1.2 to 1.13).
- `src/player/choices.test.ts`: the exact orders `[10, 9, 2]` then `[9, 2, 10]` for `topScores` at `[[10, 9, 2]]`, `115` then `125` for `subtract(143, 28)` and `409`, `399`, `401` for `subtract(400, 1)`, read from the committed packs (Requirements 19.4 to 19.6); no Choices when the code result is absent or unprintable; fewer than 2 Choices for a single distinct value.
- `src/player/FunctionList.test.tsx`: `functionOrder` puts Start here rooms first in pack order then the rest by `usedBy` descending; the Start_Here_List heads the list and no function shows in two groups; CrossCheck lists `partySize` then `clock` and the 1978 pack lists `subtract` (Requirements 13.1 to 13.6).
- `src/player/Home.test.tsx`: the Replay caption, `ONE_LINE`, the title, the Top_Bar with `About`, the Race_Button text and its one line, the 1978 link text, the two Example_Card names and lines and the footer; the Race_Button, the link and the cards call their callbacks (Requirements 7, 9, 10, 11.1).
- `src/player/Replay.test.tsx`: the labels `The code` and `Your ghost`, the badge `Split at line 3`, the lit `return scores.sort().reverse();` line and the two results `[9, 2, 10]` and `[10, 9, 2]`; a failed load shows the `Could not load` message (Requirement 8).
- `src/player/About.test.tsx`: the four steps, the two "what is real" lines, every `RULE_CARDS` entry's `wrong` and `truth` in key order, the inspiration line and the `See the code` link to `REPO_URL` (Requirement 12).
- `src/player/FunctionScreen.test.tsx` (extended) with a stub runner: the Guess_Line shows with no attempts and hides after one answer in both modes (Requirement 15); the Purpose_Line shows for `topScores` and renders nothing for a room with no `PURPOSE` entry (Requirement 20); the Common_Answer_Button shows only when every Requirement 14.1 condition holds and hides when any one fails, and pressing it sets the box to `printValue` of the first Ghost's decoded output and checks nothing (Requirements 14.1 to 14.3, 14.7); the Pick_One_Button shows with at least 2 Choices and beside the Common_Answer_Button when both show (Requirement 16); picking a Choice sets the box and runs `check()` once, the Choices disable while the runner is not ready, and none show in Named_Ghost_State (Requirement 18).
- `src/player/route.test.ts`: a pure `routeFor(mode, search)` gives `home` for website with an empty pack, `list` for website with a name and `list` for local, and never `home` in local (Requirements 6.1 to 6.4).
- `src/player/keys.test.ts`: a pure `nextInOrder` and `prevInOrder` over `functionOrder` do not wrap at either end; a key handler ignores J and K with a modifier or when the target is a text input (Requirements 21.4 to 21.6).
- `tests/vercel.test.ts`: `vercel.json` equals the content in Requirement 26.1 byte for byte (Requirement 26.3).
- `tests/preview-headers.test.ts`: the three headers under `preview.headers` in `vite.config.ts` equal the headers in `vercel.json` (Requirement 27.3).
- `tests/inputs.test.ts` (extended) or a new `tests/crosscheck-inputs.test.ts`: `examples/inputs/crosscheck-demo.json` holds the `startHere` order and every input list in Requirement 2.

### Integration tests

- `tests/examples.test.ts`: runs `buildExamples` against a fixture repo in a temp folder (copied with `fs.mkdtemp` under `os.tmpdir()` and deleted when done) and asserts `repo` is the folder name, the kept rooms are the Start here ids then `topScores` in that order, the planted bug does not name a planted function, and no file is written on a missing repo or a missing kept id (Requirements 3.2 to 3.10, 5.1). It also asserts `npm run build`'s script string runs no analyzer and no examples builder (Requirement 3.11).
- `tests/crosscheck-pack.test.ts`: over the committed `public/examples/crosscheck.json`: `repo` is `crosscheck-demo`; `partySize` and `clock` carry `startHere: true` with their prepared inputs first; every Start here room of this pack and of `buggy-1978.json` has a Ghost whose `Ghost.outputs` the Grader reports different from `Room.outputs` on at least 2 prepared inputs (Requirements 4.1 to 4.5); `usableDefenseBug(pack)` is set and its `roomId` names a room in the pack (Requirements 5.2, 5.3); `assertNoPrivatePaths` passes on the file text (Requirement 29.1).
- `tests/rerun.test.ts` (extended): the Rerun_Test picks up `public/examples/crosscheck.json`, so every stored output reruns inside QuickJS and must still match (Requirement 4.6).
- `tests/pack-1978.test.ts` (slice 4, unchanged): `buggy-1978.json` keeps `subtract` as its Start here room with its four inputs and two ghosts (Requirement 4.4).

### Smoke tests

- `tests/no-sound.test.ts`: scan `src/` for an `audio` element, an `Audio(` call and `AudioContext` or `webkitAudioContext` and assert none (Requirements 24.1, 24.2).
- `tests/no-new-package.test.ts` (or an assertion in `tests/examples.test.ts`): `package.json` `dependencies` and `devDependencies` are unchanged and `build:examples` is the only new script (Requirements 28.2, 3.1).
- `tests/engine-guard.test.ts` (slice 1, unchanged) still passes because this slice adds no module under `src/engine`; a small assertion in `choices.test.ts` checks `src/player/choices.ts` imports only relative paths (Requirement 28.4).
- The Worker still imports the singlefile QuickJS variant, so grading needs no network after load; verified by hand with the network off in the manual pass (Requirements 25.1, 25.2).

### Manual acceptance checks (Part E, Requirements 32 to 39)

The Debug_Pass walks these by hand after Parts A to D pass. It adds no behavior and no package (Requirement 30.2).

1. `npm run build` then `npm run preview`: the Home_Page shows with both Example_Cards; the Replay shows `topScores` with the sort line lit and the badge `Split at line 3` (Requirements 39.1, 39.2, 33.1).
2. With the network off after load, answers grade on both example packs (Requirements 39.3, 25.1).
3. `npm run local -- ../crosscheck-demo`: the app opens on the CrossCheck functions and shows no Home_Page (Requirement 39.4).
4. `Race this ghost yourself` opens `topScores`; `Try a common wrong answer` then Check, Next and the same again opens the Mirror with `Which one did you mean?` (Requirements 39.5, 39.6).
5. `New to code? Start with the 1978 room.` shows above the two cards and opens The_1978_Room (Requirements 39.7, 39.8).
6. On `topScores`, `Not sure? Pick one.` shows `[10, 9, 2]` and `[9, 2, 10]`; picking `[10, 9, 2]`, Next, then `[100, 25, 3]` opens the Mirror with no Choices; in The_1978_Room the Choices read `115`, `125` on `subtract(143, 28)` and `409`, `399`, `401` on `subtract(400, 1)` (Requirements 39.9 to 39.12).
7. `topScores` shows `Meant to put the highest score first on the leaderboard.` on its name row; the CrossCheck function list shows `partySize` and `clock` under Start here (Requirements 39.13, 39.14).
8. Each flow end to end and each video path (Requirements 32, 33): local mode, the Home_Page and both examples, a function from the first answer to the Mirror with both outcomes, "Beat your ghost" and the banner, The_1978_Room, the Flip, the mock defense and the brief.
9. Every screen fits at 1152 by 720, 1440 by 800 and 1920 by 1080 with no clipping or page scrolling (except the Home_Page below its First_Screen), and stacks with nothing cut off at 390 px wide (Requirements 34, 39.15).
10. Every action works by keyboard with a visible focus ring; with reduced motion on nothing moves or slides (Requirement 35).
11. `npm run preview` serves the CSP from Requirement 26.1 and the browser console shows no errors or warnings on any screen (Requirements 36, 39.16).
12. The user's own check in `npm run preview` (Requirement 37) and the W7 and W8 findings (Requirement 31, gathered by the user on the mock-defense-and-brief build before this spec's tasks start) are each a workflow stop that waits for the user's answer.
13. `npm test`, `npx --no-install tsc -b` and `npm run lint` pass and the shipped code holds no `TODO` (Requirements 38, 39.17).
