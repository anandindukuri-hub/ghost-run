---
inclusion: always
---

# Ghost Run: structure and data contract

## Folders
- src/engine/: pure TypeScript shared by the app and the tools. No DOM, no Node APIs, no network. Imports only relative paths and quickjs-emscripten-core. Value encoding, grader, ghost rules, fit, brief.
- src/player/: the React app and the sandbox Worker.
- tools/: Node only. analyze.ts (room packs), ghosts.ts, inputs.ts, local.ts (local mode server), mcp.ts (MCP server), ledger.ts, engine-guard.ts.
- public/examples/: the room packs the website ships, committed. Packs built while working go to public/examples/local-*.json, which git ignores. npm run build never runs the analyzer.
- examples/inputs/<repo folder name>.json: { "startHere": [room ids], "inputs": { "<room id>": [argument list literals] } }. Prepared inputs come first, in file order.
- power/: the Kiro power files.
- tests/: tests for tools/.

## Argument list literals
An input is JavaScript literal text for the whole argument array. topScores(scores) with [10, 9, 2]: "[[10, 9, 2]]". smart(s) with "wait...": "[\"wait...\"]". subtract(a, b) with 143 and 28: "[143, 28]".

## Room pack (the one data shape between tools and the app)
type RoomPack = { repo: string; commit?: string; generatedAt: string; rooms: Room[]; defenseBugs?: DefenseBug[] }
// repo is the analyzed repo's folder name, never a path.
type Room = {
  id: string             // "<repo relative file>#<function name>"
  file: string           // repo relative path
  name: string
  line: number
  code: string           // the function's source text
  tier: "run" | "read"
  why?: string           // plain words, only when tier is "read"
  usedBy: number         // how many functions call it
  changedByKiro?: string // ISO time from the ledger, when known
  params: { name: string; type: string }[]
  returns: string        // declared return type text or "unknown"
  bundle?: string        // JavaScript that sets globalThis.__room to the function (tier "run" only)
  inputs: string[]       // argument list literals
  outputs?: string[]     // the real function's encoded result for each input
  ghosts: Ghost[]
  planted?: boolean      // a function planted for the demo
  startHere?: boolean    // shown in the example's "Start here" list
  codeAnswerOnly?: boolean // the flip offers only "The code's answer" (the 1978 room)
}
type Ghost = {
  rule: RuleId
  line: number           // the changed line, in file numbering
  before: string
  after: string
  bundle: string
  outputs?: (string | null)[] // the ghost's encoded result for each input, null where it throws
}
type DefenseBug = { roomId: string; rule: RuleId; line: number; code: string; bundle: string }

## Values
Values cross the sandbox boundary in a tagged encoding so undefined, NaN, -0, array holes, Map, Set, Date and BigInt survive. Plain JSON is never used for values.

## Rule ids
sort-numeric, sort-copy, assign-copy, or-keeps-zero, plus-adds, slice-inclusive, loop-bound, div-floor, map-parseint, or-precedence, compare-flip (planted defense bugs only), plus buggy-1978 and buggy-no-decrement for the 1978 room.

## Files the analyzer skips
node_modules, dist, build, .next, coverage, test files, config files, symbolic links, files over 200 KB and every glob listed in the analyzed repo's .ghost-run/ignore. Calls into a skipped file count as calls to the network. Its imports get the stand-in.