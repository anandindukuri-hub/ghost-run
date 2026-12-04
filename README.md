![Ghost Run: a running ghost above the line "You vibe coded it. Now own it."](docs/logo.png)

# Ghost Run

**You vibe coded it. Now own it.**

Ghost Run runs your wrong idea beside your real code. When your wrong idea is what you meant, it files the bug.

Built in Kiro for Kiroween 2026, category Resurrection: it brings back BUGGY, the 1978 idea that a student's wrong answers come from a program you can run.

[How it works](#how-it-works) · [Quick start](#quick-start) · [How Kiro is used](#how-kiro-is-used) · [Resurrection](#resurrection-buggy-back-from-1978) · [Claims](#claims-and-how-to-check-them) · [Under the hood](#under-the-hood) · [Documentation](#documentation)

![The home page: the real topScores beside a student's ghost, split at line 3](docs/race.png)

*The home page. The real topScores runs on the left and a student's wrong idea runs on the right. The leaderboard is planted for the demo.*

Vibe coding is everywhere. Then someone asks what one function returns: an interviewer, a professor, your team lead or a judge. Ghost Run turns that question into practice. Unlike quiz tools that ask a model for the answer key, it runs the code: every grade comes from a sandboxed run and every ghost is proven by two inputs where it and the real code disagree.

**Try it:** four commands under [Quick start](#quick-start). Two examples, no sign-in and no API keys.

## Why

By September 2026, more than 40 percent of pull requests on GitHub started with an agent's first draft, up from 17 percent in March ([GitHub Octoverse](https://blog.github.com/news-insights/octoverse/octoverse-commits-pushes-reach-new-highs-in-2026-as-developers-build-with-agents/)). Writing code isn't understanding it. In one course, 27 percent of 291 students missed at least one simple question about code they had just written ([ITiCSE 2023](https://arxiv.org/abs/2306.16267)). At MadHacks in November, an hour before judging, I was still asking my teammates what our own demo did. AI wrote most of it.

## How it works

1. **Predict.** Pick a function and type what it returns for a real input. The function runs in a sandbox in your browser tab. Your answer is graded against what the code really returns.
2. **Meet your ghost.** When two wrong answers share one wrong idea, that idea becomes your ghost: the same function with one changed line. Every ghost is proven before you see it: two inputs where it and the real code both return and disagree. It races the real code, drawn faint beside it. A badge marks where they split: "Split at line N". When two ideas fit your answers, the next input is the one that tells them apart.
3. **Which one did you mean?** "The code's answer" means you held a wrong idea: beat your ghost on two new inputs and the banner says "Ghost beaten". "My ghost's answer" means the code holds your wrong idea too. Ghost Run writes a failing test from your answers and a handoff in Kiro's own Bugfix form. On the planted leaderboard it reads "WHEN topScores gets [10, 9, 2] THEN the system returns [9, 2, 10]." and "WHEN topScores gets [10, 9, 2] THEN the system SHALL return [10, 9, 2].", the same two lines for [100, 25, 3], then a "SHALL CONTINUE TO" line for every stored input where the fix must change nothing. Your ghost's one line change already passes every row. Kiro fixes the code and the test passes. That's the flip.

**Expose a planted bug:** a copy of a function hides one change and one input exposes it. The **brief** lists what you got right, each line linked to its run. No score.

No AI model grades anything. Every grade comes from running the code.

## Quick start

**Needs:** Node 24 or later (the tools run TypeScript files directly) and a browser. No accounts and no API keys.

### 1. Install

```bash
git clone https://github.com/anandindukuri-hub/ghost-run.git
cd ghost-run
npm install
```

### 2. Open the website

```bash
npm run dev
```

Open http://localhost:5173. Press "Race this ghost yourself" or start with the 1978 room.

### 3. Run it on your own project

```bash
npm run local -- <your project folder>
```

It serves your project at http://localhost:4317, on your own machine only (127.0.0.1). It answers only requests addressed to 127.0.0.1 or localhost on its own port, refuses any write without its X-Ghost-Run header and writes only inside tests/ghost-run and .ghost-run. Every value in the test it writes is printed by the server itself, never copied from what you typed.

`npm test` runs all 842 tests.

## Two examples

![The two examples on the home page: the 1978 room and CrossCheck](docs/examples.png)

**The 1978 room.** In 1978 BUGGY (Brown and Burton) showed that a student's wrong answers have a shape: a program you can run. Here two old mistakes compete to be your ghost, green on black: "smaller from larger" (the child subtracts the smaller digit from the larger in every column) and "borrow without decrement" (the child borrows 10 but never takes 1 from the next column). Both are in Brown and VanLehn's 1980 bug catalogue. For 143 minus 28 the code says 115 and both mistakes say 125. 52 minus 17 can't tell them apart: both say 45. Ghost Run asks 400 minus 1 instead, where they say 401 and 409.

**CrossCheck**, an app I built in October, is used as an example repo: a ghost on each Start here function, a race on its planted leaderboard and a planted bug to expose.

## How Kiro is used

Kiro built Ghost Run from five specs, four steering files, one hook and a sandbox. Every grader rule started as a requirement.

| Kiro feature | What it does here | Why it mattered |
|---|---|---|
| Specs | Five Requirements-First specs, one per slice: run-and-grade, ghosts-and-mirror, local-mode-and-flip, mock-defense-and-brief and website-and-deploy. Together: 161 requirements, 984 acceptance criteria and 352 tasks done | Each grader rule (NaN, -0, key order, holes) got its own requirement and test |
| Analyze Requirements | Run before design on the first three specs. On the first it raised 12 questions, each answered in requirements.md | Gaps surfaced before code |
| Steering | product, tech, structure and quality, always on | "No model grades anything." reaches every request |
| Run all Tasks | Four of the five specs each ran as one Run all Tasks: 280 tasks in about 400 minutes | Slices were built while I wrote the next spec in a second window |
| Property-based testing | Property test tasks made required: 61 fast-check property checks in 22 test files | One hit a real bug in Node 24's JSON.parse, already reported as [nodejs/node#66916](https://github.com/nodejs/node/issues/66916). decode now reads JSON itself |
| Hook: engine-guard | Pre Tool Use on writes: blocks any network call, web address or outside package (so no model SDK) in src/engine | The grader can't call out |
| Bugfix form | "My ghost's answer" writes the handoff in the three sections of Kiro's Bugfix form | Your answer is the requirement |
| Sandbox | .kiro/settings/sandbox.json | Kiro's own commands reach only the hosts installs need |

Before claiming any hook, two checks ran on a real install: file hooks fire only on Kiro's own edits and a Pre Tool Use hook blocks with exit code 2. Every spec, steering file and hook is linked under [Documentation](#documentation).

## Resurrection: BUGGY, back from 1978

BUGGY's idea comes back for code: a wrong answer explained by a small program you can run.

| BUGGY, 1978 | Ghost Run, 2026 |
|---|---|
| A student's answers to subtraction problems | Your predictions for real functions in a repo |
| A wrong answer comes from a bug: a small program you can run | A wrong answer comes from your ghost: the same function with one changed line |
| Bugs from a catalogue, such as "borrow without decrement" (Brown and VanLehn, 1980) | Ghost rules for common wrong ideas, such as "sort() compares numbers" |
| A bug is named when it explains a student's answers | A ghost is named when it matches two of your wrong answers, after two inputs prove it differs from the code |

New in 2026: when your ghost is what the code should do, Ghost Run files the bug for Kiro.

## Why it works

Ghost Run is built on study methods with strong evidence: in a review of 10 study techniques, practice testing was one of only two rated high ([Dunlosky et al. 2013](https://doi.org/10.1177/1529100612453266)). In a physics class, students who predicted first understood more, while just watching added nothing ([Crouch et al. 2004](https://doi.org/10.1119/1.1707018)). Your ghost beside the real code works like a refutation text: across 44 comparisons, texts that named a wrong idea and corrected it taught more than the same facts alone ([Schroeder and Kucera 2022](https://doi.org/10.1007/s10648-021-09656-z)).

## Claims and how to check them

| Claim | Check it |
|---|---|
| No AI model grades anything | No model client in package.json. Grade one answer, then turn off Wi-Fi: the next answers still get graded |
| The sandbox has no network | `npm run demo:network`: code that calls fetch in the sandbox gets a ReferenceError |
| An endless loop stops after 2 seconds | `npm run demo:loop` |
| The grader stays offline | `npm test` (tests/engine-guard.test.ts) and .kiro/hooks/engine-guard.json |
| A ghost needs two matching wrong answers | `npm test` (the fit's property tests in src/engine/fit.test.ts) |
| Every ghost is proven by two inputs where it and the code disagree | `npm test` (tests/prove-room.test.ts: a ghost that agrees with the code on every input is dropped) |
| The next input tells the ideas apart | `npm test` (src/engine/fit.test.ts). In the 1978 room, 125 for 143 minus 28 brings 400 minus 1 next |
| Local mode only answers its own page | `npm test` (the server tests: a wrong Host and a POST without the X-Ghost-Run header both get 403) |
| Every planted bug is real | `npm test` (each planted copy differs from the original on at least one input) |
| 842 tests pass | `npm test` |

## Under the hood

```mermaid
flowchart LR
  repo["Your TypeScript repo"] --> analyzer["Analyzer: runs each function and proves each ghost"]
  analyzer --> race["Predict, then race your ghost"]
  race --> beat["The code's answer: beat your ghost"]
  race --> flip["My ghost's answer: a failing test and a Kiro Bugfix handoff"]
  flip --> kiro["Kiro fixes the code"]
```

**One table runs it.** For each function the analyzer builds a table: rows are inputs, columns are the real code and each ghost. Every cell is a sandboxed run. The picker, the fit and the bug report all read it.

**The sandbox.** Your function runs in QuickJS, a small JavaScript engine compiled to WebAssembly, inside a Web Worker in your tab. Each run gets a fresh QuickJS context, a 2 second deadline, 64 MB of memory, a 96 KB stack and no network, files, timers or DOM. The clock is frozen and random is seeded.

**Reading a real repo.** The analyzer parses each file with the TypeScript compiler API, follows calls across files and marks each function "run" or "read" with a plain reason. esbuild packs each runnable function with a stand-in for every package that throws only if called. On CrossCheck it found 424 top level functions and 155 of them can run.

**Ghosts are proven first.** A ghost is your function with one changed spot, written by a rule about a common wrong idea such as "sort() compares numbers". Some changes never matter: `items || []` and `items ?? []` agree on every array. So a ghost must earn two witnesses, inputs where it and the real code both return and disagree. When the usual inputs fall short, fast-check draws 200 more. On CrossCheck 11 ghosts earned their witnesses and 28 were dropped.

**The fit and the picker.** A ghost is named only when it matches two of your wrong answers, with one slip allowed. If nothing fits, the screen says so. The next question is the input that splits the ideas still in play most evenly (the split measure decision trees use). In the 1978 room, 125 for 143 minus 28 fits two old mistakes. 52 minus 17 can't tell them apart (both say 45). Ghost Run asks 400 minus 1 instead, where they say 401 and 409.

**The flip.** When your wrong idea is what you meant, Ghost Run writes a failing test and a report in Kiro's Bugfix format: each input where you answered like your ghost, what the code does there, what you meant and every input where the fix must change nothing. The ghost already ran on all of them. Its one line change arrives passing every row.

### Project layout

| Path | What's inside |
|---|---|
| src/engine | The sandbox, the grader, the fit and picker, the ghost rules and the brief. No network and no model |
| src/player | The website's screens: home, the function list, the function screen, the mirror, the flip, the planted bug and the brief |
| tools | The analyzer, the local mode server, the example builder and the engine guard hook's script |
| tests | Tests for the tools and the server. Engine and screen tests sit beside their files in src |
| public/examples | The website's example packs |
| examples/inputs | Prepared inputs for the example repo |
| .kiro | The five specs, the four steering files, the engine guard hook and the sandbox settings |
| docs | The README's images |

## Limits

- TypeScript and JavaScript only.
- Version 1 runs pure functions: no network, files, async, Intl, local time or package calls. Every other function stays read only and says why.
- Inputs are prepared or generated for number, string, boolean and array parameters. There's no box to type your own input yet.
- The flip's test is a vitest test of an exported function. Without vitest, Ghost Run shows the install line and writes nothing. A function that isn't exported gets only the handoff and the line `This test needs <function> exported from <file>.`
- The website's CrossCheck example holds three functions: two under Start here plus the planted leaderboard.
- Six ghost rules so far, such as "sort() compares numbers", plus two for the 1978 room.
- The demo's leaderboard and guest counter are planted and labeled everywhere they show.

## Neighbors and credit

- BUGGY (Brown and Burton, 1978): the idea Ghost Run brings back. Brown and VanLehn's 1980 bug catalogue gives the 1978 room its two ghosts, "smaller from larger" and "borrow without decrement".
- PROUST (Johnson and Soloway, 1985) matched novice programs to the plans for a known assignment and their common bugs.
- WatChat (Chandra et al., 2024) infers the wrong rule behind one surprising JavaScript output.
- Examplar and Conceptual Mutation Testing (Krishnamurthi group, 2024) match a student's tests to buggy versions of an assignment.
- McMining (EACL 2026) mines misconceptions from student code.
- Misconception-Tutor (2026) replays BUGGY style fraction bugs.
- StudentSim (2026) simulates a learner's wrong answers.
- Repocademy turns a repo into a predict then run course.
- Haunted Repo and HauntMap, fellow Kiroween 2026 entries, turn a repo into a haunted house.
- Commit Comprehension Gate, PR Quiz and sphinx-ci quiz a pull request's author with a model's answer key.
- Repo Quiz, CodeQuest, GitGuessr and gh-dungeons turn a repo into a quiz or a game.
- Snapshot testing saves an expected output as a test.
- Python Tutor steps through code you paste. CodeTour plays repo tours a person writes.
- Code generation based grading (Smith and Zilles; Denny et al., 2024) turns an explanation into code to grade it.
- Repo wiki and interview tools explain a repo or run mock interviews.

CrossCheck, an app I built in October, is used as an example repo. The demo's leaderboard and guest counter in it are planted. Built on quickjs-emscripten (MIT), esbuild, Vite, React, vitest and fast-check.

## Documentation

- [BUILD_JOURNAL.md](BUILD_JOURNAL.md): the build spec by spec, with what surprised me and the numbers
- [.kiro/specs](.kiro/specs): the five specs, each with requirements.md, design.md and tasks.md
- [.kiro/steering](.kiro/steering): product, tech, structure and quality
- [.kiro/hooks/engine-guard.json](.kiro/hooks/engine-guard.json) and [tools/engine-guard.ts](tools/engine-guard.ts): the hook and its script
- [.kiro/settings/sandbox.json](.kiro/settings/sandbox.json): what Kiro's own commands may reach

## License

MIT. See [LICENSE](LICENSE).
