---
inclusion: always
---

# Ghost Run: tech

## Stack
- TypeScript everywhere. Erasable syntax only (no enums, no namespaces, no parameter properties) so Node 24 runs tools/*.ts directly. Relative imports spell out the .ts extension (tsconfig: allowImportingTsExtensions with noEmit) so the same files work in Node and in Vite. Type-only imports use import type.
- Web app: Vite with React (the react-ts template). Plain CSS with the tokens in quality.md. No UI framework, no web fonts.
- Sandbox: quickjs-emscripten-core with the variant @jitl/quickjs-singlefile-browser-release-sync (wasm inlined) inside a module Web Worker: new Worker(new URL("./sandbox.worker.ts", import.meta.url), { type: "module" }) with worker: { format: "es" } in vite.config.ts. In Node (vitest and tools), the same sandbox module with the variant @jitl/quickjs-wasmfile-release-sync.
- Bundling repo functions: esbuild (Node API) in tools/ only.
- Reading repo code: the TypeScript compiler API from typescript (pinned to 6.0.3, which also runs tsc): import ts from "typescript". Never install TypeScript 7 or a second TypeScript package. No type checking in the analyzer.
- Tests: vitest with fast-check. Test files sit next to their module as *.test.ts; tests for tools/ go in tests/. Property test tasks from specs use fast-check in these files.
- MCP server: @modelcontextprotocol/sdk (the v1 line, 1.32.x) with zod, over stdio: McpServer, registerTool, StdioServerTransport. Log only with console.error because stdout carries the protocol.

## Commands
- npm run dev: the web app
- npm test: all tests once (vitest run)
- npx --no-install tsc -b: type check
- npm run lint: lint
- npm run analyze -- <repo folder> --out public/examples/<name>.json: build a room pack

## Rules
- Ask before adding any dependency. Name the package, why and its size.
- The page fetches only from its own origin: /examples/*.json and, in local mode, /api/*. src/engine never fetches anything.
- Every module in src/engine has tests. The grader, the value encoding and the fit also have fast-check property tests.
- Keep files small and named for what they do. No clever abstractions. Comments short and few.
- Create and edit files only with your file tools (fs_write and str_replace). Never change files with shell commands (sed -i, tee, echo or cat into a file). Hooks see only file tool edits.
- Never write outside this repo. In the analyzed repo: .ghost-run/ state, brief and ledger files freely; tests/ghost-run/ and .ghost-run/bugs/ only after a button that shows what will be written; .kiro/hooks/ghost-run.json only through setup_hooks with confirm: true.
- Tests may also make temp folders with fs.mkdtemp under os.tmpdir() and must delete them when done.
- Marketing words (name, headline, tagline, one line) live only in src/player/copy.ts.
- Never commit, push or deploy. The user does that.