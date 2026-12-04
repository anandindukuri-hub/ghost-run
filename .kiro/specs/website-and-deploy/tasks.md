# Implementation Plan: Website and Deploy

- A test that fails only with listen EPERM counts as passing. Never change code, skip a test or stop the run for it. Name those tests in the task report.

- If npm run build:examples fails only because your sandbox cannot read ../crosscheck-demo, stop that task and ask me to run it in Terminal. Then go on.

## Overview

This slice runs after the mock-defense-and-brief slice (slice 4) is built and committed. That build already ships `plantDefense` and `planterSteps` in `tools/defense.ts`, `draftPack` and `proveRooms` in `tools/analyze.ts`, `usableDefenseBug` in `src/player/pack.ts` and the rest of slice 4's modules, such as the Ghost_Mark, the Top_Bar, `swapScreen`, the `Screen` union in `src/App.tsx` and the extended `Draft` with `files` and `ctx`. No task in this list builds slice 4's code, and the mock-defense-and-brief tasks are not part of this list. Where the built code names something differently from slice 4's design.md, these tasks follow the built code and the task report names the difference.

W7 and W8 are the user's own checks, run on the mock-defense-and-brief build before these tasks start: W7 is the browser check at phone and laptop widths and W8 is the demo path audit. They are not tasks of this spec. Task 21, the first task of the final debugging pass, asks the user for their findings and fixes each one.

The tasks follow the build order the user set in requirements.md:

1. The Home_Page (Requirements 1 and 6 to 11): the words file, the Replay, the Home_Page and the route.
2. The examples and Start here (Requirements 2 to 5 and 13): the inputs file, `npm run build:examples`, the committed CrossCheck_Pack and the Start_Here_List.
3. The Common_Answer_Button (Requirement 14).
4. The Guess_Line and the Choices (Requirements 15 to 19).
5. The Purpose_Line (Requirement 20).
6. The About_Panel (Requirement 12).
7. Access (Requirements 21 to 23 and 25).
8. No sound (Requirement 24).
9. `vercel.json` and the preview headers (Requirements 26 and 27).
10. Part E, the final debugging pass (Requirements 30 to 38), last, in the user's order: the W7 and W8 findings, the end to end flows, the Video_Paths, the fit, keyboard and motion, the console, the user's check in `npm run preview` and the final commands.

Rules for every task:

- Every task is required. No task carries the optional `*` marker, the test and property test tasks included.
- Create and edit files only with the file tools (fs_write and str_replace), as tech.md says. Never change files with shell commands. Hooks see only file tool edits.
- Erasable TypeScript only: no enums, no namespaces and no parameter properties. Relative imports spell out `.ts` or `.tsx`. Type only imports use `import type`.
- This slice adds no module under `src/engine`. `src/player/choices.ts` imports only relative paths, so `tests/engine-guard.test.ts` passes unchanged (Requirement 28.4).
- Repo code runs only inside QuickJS, in the Worker or through `tools/node-sandbox.ts`. A Choice and the Common_Answer are checked through the same `runner.check` a typed answer uses.
- This slice adds no package (Requirement 28.2). If a task needs a package that `package.json` does not list, stop and ask the user, naming the package, the reason and its size, before any install (Requirement 28.3).
- In Website_Mode the Web_App fetches only `/examples/*.json` from its own origin (Requirement 28.1). Nothing loads from outside the site: no web fonts, no outside images and no animation library (Requirement 23.4).
- The policy in `vercel.json` and `vite.config.ts` stays exactly as Requirement 26.1 sets. If the Sandbox fails to start under it, report the exact browser console error to the user and change neither file until the user approves (Requirements 27.4, 27.5).
- Player tests render with `renderToStaticMarkup` from `react-dom/server` and drive logic through stub runners and callbacks, with no jsdom, as the earlier slices do.
- Tests make temp folders with `fs.mkdtemp` under `os.tmpdir()` and delete them when done. Every sample absolute path in a test starts with `/tmp/`. Server tests start the Local_Server on port 0 and never on port 4317.
- Never write the macOS home folder prefix (a slash, then Users, then a slash) as literal text in any file. To check for private paths, use os.homedir() or assertNoPrivatePaths from tools/pack.ts, as the earlier tests do.
- Each property test uses fast-check, runs at least 100 iterations and carries the tag comment `// Feature: website-and-deploy, Property {number}: {property text}`.
- Words on screen are only the words requirements.md and the earlier slices give, in the Launch_Look of quality.md. Use no em dashes and no en dashes on screen. Say "function" on screen, never "room".
- Every new part uses only the tokens in the Token_Block, so the Color_Test in `tests/colors.test.ts` passes (Requirement 23.2).
- Leave no TODO in shipped code. Never commit, push or deploy.
- The agent never starts `npm run dev`, `npm run local` or `npm run preview`. The user runs them in their own terminal for the hand checks.
- The final debugging pass (tasks 21 to 28) adds no new behavior and no package, keeps every acceptance check of this spec and the four earlier specs passing and fixes faults by changing existing code, layout or data only (Requirements 30.2, 30.3). Tasks 21 and 27 each stop for the user's answer and are not marked done before the user answers.

## Tasks

- [x] 1. Put the marketing words and purpose lines in `src/player/copy.ts`
  - [x] 1.1 Check that slice 4 is built, then extend `src/player/copy.ts`
    - Before any change, check that the mock-defense-and-brief build is present: `tools/defense.ts` exports `plantDefense` and `planterSteps`, `tools/analyze.ts` exports `draftPack` and `proveRooms`, `src/player/pack.ts` exports `usableDefenseBug`, and the Ghost_Mark, Top_Bar and Screen_Swap modules exist. Note in the task report every name in the built code that differs from slice 4's design.md; later tasks use the built names. Run `npm test`, `npx --no-install tsc -b` and `npm run lint`. If any fails for a reason other than listen EPERM, stop and tell the user.
    - Keep `APP_NAME` as it is. Add `HEADLINE` (`Ghost Run`), `TAGLINE` (the empty string), `ONE_LINE`, `REPO_URL` (`https://github.com/anandindukuri-hub/ghost-run`) and the `PURPOSE` map with its four entries, all verbatim from Requirement 1 and the design's `copy.ts` block.
    - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5, 1.6, 1.7, 1.8, 1.9, 1.10, 1.11, 1.13_

  - [x] 1.2 Write `src/player/copy.test.ts`
    - Assert `HEADLINE`, `TAGLINE`, `ONE_LINE`, `REPO_URL` and the four `PURPOSE` entries equal the strings in Requirement 1, and that `PURPOSE` holds exactly those four keys.
    - _Requirements: 1.2, 1.3, 1.4, 1.5, 1.6, 1.7, 1.8, 1.9, 1.13_

- [x] 2. Build the Replay
  - [x] 2.1 Write `src/player/Replay.tsx` and its styles in `src/App.css`
    - `Replay({ pack })` finds the `src/lib/leaderboard.ts#topScores` Room and its `sort-numeric` Ghost and draws the second slice's `Mirror` read only at the input `[[10, 9, 2]]`, with the labels `The code` and `Your ghost`, the badge `Split at line 3` and the Changed line `return scores.sort().reverse();` lit as one band across both panels. Use the Mirror's props as the built code defines them.
    - Under each panel draw that side's result: `Room.outputs[0]` under `The code` and `Ghost.outputs[0]` under `Your ghost`, each decoded with `decode` and shown with `showValue`. Run no Sandbox.
    - Hold no answer box and no button. Keep the Mirror's width so each side has room for at least 50 characters at 1152 px wide. The Mirror's race in plays once on mount.
    - If the Room or the Ghost is missing or a result cannot be decoded, return the first slice's message `Could not load "crosscheck". Check the name in the address.` instead of throwing.
    - _Requirements: 8.1, 8.2, 8.3, 8.4, 8.5, 8.6, 8.7_

  - [x] 2.2 Write `src/player/Replay.test.tsx`
    - Build a small `RoomPack` in the test with a `topScores` Room (outputs `[9, 2, 10]` at the first input) and a `sort-numeric` Ghost (outputs `[10, 9, 2]`) in the Tagged encoding.
    - Assert the markup holds `The code`, `Your ghost`, `Split at line 3`, the lit `return scores.sort().reverse();` line, `[9, 2, 10]` under the code and `[10, 9, 2]` under the ghost, and no `input`, `textarea` or `button` element.
    - Assert a pack with no `topScores` Room or no `sort-numeric` Ghost renders the `Could not load` message.
    - _Requirements: 8.1, 8.2, 8.3, 8.4, 8.6, 8.8_

- [x] 3. Build the Home_Page
  - [x] 3.1 Write `src/player/Home.tsx` and its styles in `src/App.css`
    - `Home({ crosscheck, onRace, onExampleList, on1978Function, onAbout })` as the design's `HomeProps` sets, as `<main className="home-page">`.
    - The Top_Bar with the Ghost_Mark and `Ghost Run` on the left and an `About` button on the right that calls `onAbout`. The About_Panel itself comes in task 15.
    - The First_Screen, top to bottom: the Ghost_Mark at 80 px with its trail, `HEADLINE` as the title (80 px, 56 px under 900 px wide, weight 600, letter spacing -0.03em, line height 1.05, text-shadow 0 0 40px of white at 22 percent), `ONE_LINE` at 28 px in the soft color, the caption `A student said topScores([10, 9, 2]) returns [10, 9, 2]. Their wrong idea runs on the right.` at 16 px in the muted color, the Replay, the Race_Button and its line.
    - Read `TAGLINE`: when it is empty render no tagline element and keep `ONE_LINE` at 28 px; when it is not empty show it at 28 px in the text color under the title and draw `ONE_LINE` at 20 px. Take every headline, tagline and one line word only from `src/player/copy.ts`.
    - Draw the Replay on a panel with a blurred radial gradient of white at 16 percent under it and a second radial light of white at 9 percent behind the top of the First_Screen. When `crosscheck` holds a pack draw `<Replay pack={...} />`; when the load failed show `Could not load "crosscheck". Check the name in the address.` in the Replay's place and draw the rest of the page.
    - The Race_Button `Race this ghost yourself` right under the Replay as the page's one Filled_Pill, calling `onRace`, working the moment it shows, with `Make the same mistake twice and your ghost appears.` under it at 14 px in the muted color.
    - Below the First_Screen, each section 120 px lower than the part above: the link `New to code? Start with the 1978 room.` at 28 px calling `on1978Function`, then the two Example_Cards side by side (one column under 900 px wide): `The 1978 room` with `BUGGY's subtraction ghosts` in the 1978 green calling `onExampleList("buggy-1978")` and `CrossCheck` with `An app I built in October, used as an example repo` calling `onExampleList("crosscheck")`. Each card is one link, a panel 160 px tall with 32 px padding, its name at 28 px, its line in the soft color and a round arrow on the right.
    - The footer: a hairline, the Ghost_Mark at 18 px and `Ghost Run` in the muted color.
    - Motion in CSS only: the big Ghost_Mark floats 6 px up and back once over 4 seconds; each section below the First_Screen fades up 16 px over 600 ms once when it first scrolls into view (an `IntersectionObserver` adds a class); the First_Screen shows with no reveal. The Home_Page is the one screen that scrolls the page, only below the First_Screen, and the First_Screen fits 1152 by 720 with no page scrolling.
    - _Requirements: 1.12, 7.1, 7.2, 7.3, 7.4, 7.5, 7.6, 7.7, 7.8, 8.8, 9.1, 9.2, 9.4, 10.1, 10.3, 10.6, 10.7, 10.8, 11.1, 11.2, 11.3, 11.4, 11.5_

  - [x] 3.2 Write `src/player/Home.test.tsx`
    - Render with a stub pack and stub callbacks. Assert the title `Ghost Run`, `ONE_LINE`, no tagline element while `TAGLINE` is empty, the caption, the Top_Bar with `About`, exactly one Filled_Pill reading `Race this ghost yourself` and its line, the 1978 link above the two Example_Cards with their names and lines, and the footer.
    - Assert a failed `crosscheck` load shows the `Could not load` message in the Replay's place and still shows the Race_Button, the link and both cards.
    - Assert the markup holds no absolute path and no email: it does not contain os.homedir() and assertNoPrivatePaths from tools/pack.ts passes on it.
    - Assert each control calls its callback, by calling the props the rendered element tree passes, as the earlier player tests do.
    - _Requirements: 7.1, 7.4, 7.5, 7.8, 8.8, 9.1, 9.2, 9.3, 10.1, 10.2, 10.3, 10.4, 10.5, 11.1, 23.3, 29.2_

- [x] 4. Route the Web_App
  - [x] 4.1 Write the pure `routeFor(mode, search)` in `src/player/route.ts`
    - Website_Mode with no `pack` value or an empty one gives `{ kind: "home" }`. Website_Mode with a non empty `pack` value gives `{ kind: "list", name }`. Local_Mode always gives `{ kind: "list" }` on the `/api/pack` pack and never `home`. Use `packValue` from `src/player/pack.ts` to read the address.
    - _Requirements: 6.1, 6.2, 6.3, 6.4_

  - [x] 4.2 Write `src/player/route.test.ts`
    - Cover the empty and missing `pack` value, a named pack and Local_Mode with and without a `pack` value. Assert Local_Mode never gives `home`.
    - _Requirements: 6.1, 6.2, 6.3, 6.4_

  - [x] 4.3 Wire the route, the pack cache and the Home_Page into `src/App.tsx`
    - Extend the built `Screen` union to the design's `Route` (`home`, `list`, `function`, `planted`, `brief`), keeping slice 4's screens and session as built. Keep `packs: Map<string, PackResult>` and a `loadNamed(name)` that loads `/examples/<name>.json` once through `loadPack` and caches it.
    - On mount pick the mode with `modeOf` and the first route with `routeFor`. In Local_Mode load `/api/pack` as today and show no Home_Page. On `home` load `crosscheck` for the Replay and pass it to `Home`.
    - `navigate(route)` loads the named pack if needed, sets the route and pushes the address (`?pack=<name>`, or the bare path for the Home_Page) with `history.pushState`, inside slice 4's `swapScreen`. Handle `popstate` so the back button returns to the earlier screen. A failed load routes to a list screen that shows the first slice's `Could not load` message.
    - Pass `Home` its callbacks: `onRace` opens the Function_Screen for `topScores` from the CrossCheck_Pack, `on1978Function` opens the Function_Screen for `subtract` from the Pack_1978 and `onExampleList(name)` opens that pack's function list screen.
    - `openHome()` routes to `home` in Website_Mode and to the loaded pack's function list in Local_Mode. Pass it as `onHome` to slice 4's Top_Bar and to the function list's Large_Title in `src/player/FunctionList.tsx`. Render the Top_Bar above every screen except the function list and the Home_Page.
    - _Requirements: 6.1, 6.2, 6.3, 6.4, 6.5, 6.6, 9.3, 10.2, 10.4, 10.5, 28.1_

- [x] 5. Checkpoint: the Home_Page and the route
  - Run `npm test`, `npx --no-install tsc -b` and `npm run lint`. Fix what fails. Every earlier test passes.
  - Ensure all tests pass, ask the user if questions arise.

- [x] 6. Build the CrossCheck example pack
  - [x] 6.1 Update `examples/inputs/crosscheck-demo.json`
    - Set `startHere` to `["src/lib/booking.ts#partySize", "src/components/new/hours.ts#clock"]` and map `src/components/new/hours.ts#clock` to `"[750]"`, `"[30]"`, `"[720]"` and `"[45]"` in that order. Keep every other entry exactly as it is.
    - _Requirements: 2.1, 2.2, 2.3_

  - [x] 6.2 Write `tests/crosscheck-inputs.test.ts`
    - Read the file through `readPreparedInputs("crosscheck-demo")` from `tools/pack.ts`. Assert the `startHere` order and every input list in Requirement 2, in order.
    - _Requirements: 2.1, 2.2, 2.3_

  - [x] 6.3 Write the Examples_Builder `tools/examples.ts` and the `build:examples` script
    - Export `REPO` (`../crosscheck-demo`), `OUT` (`public/examples/crosscheck.json`), `KEEP_EXTRA` (`src/lib/leaderboard.ts#topScores`) and `buildExamples(repoPath?, outPath?)`. Resolve `REPO` against this repo's folder.
    - Call `draftPack(repoPath)` and `proveRooms(...)` from `tools/analyze.ts`, in the order the built `analyze()` uses them. A missing or non folder repo prints the `PackError` reason, writes no file and exits 1.
    - Build the keep list from `readPreparedInputs(repoNameOf(repoPath))`: the `startHere` ids in file order, then `KEEP_EXTRA`. If any kept id is not among the proven rooms, print the missing room id, write no file and exit 1.
    - Keep only those rooms, Start here first in `startHere` order then `topScores`. Then run `plantDefense(kept, planterSteps(...))` from `tools/defense.ts` with the `files` and `ctx` the built `draftPack` returns, and set `defenseBugs` on the pack.
    - Build the pack with `repo` set to `repoNameOf(repoPath)` and write it with `writePack(outPath, pack, repoPath)` from `tools/pack.ts`, which runs `assertNoPrivatePaths` before writing. Never read or write `public/examples/buggy-1978.json`.
    - Run `buildExamples()` when the file is the entry point. Add `"build:examples": "node tools/examples.ts"` to `package.json`. Leave `build` as `tsc -b && vite build`.
    - _Requirements: 3.1, 3.2, 3.3, 3.4, 3.5, 3.6, 3.7, 3.8, 3.9, 3.10, 3.11, 5.1, 28.2_

  - [x] 6.4 Write `tests/examples.test.ts`
    - Build a small fixture repo in a temp folder named `crosscheck-demo` under an `fs.mkdtemp` folder, with `partySize`, `clock` and `topScores` (two of them marked planted the way the crosscheck-demo repo marks them) and one more function that must be left out, and point `buildExamples` at a temp out path.
    - Assert `repo` is `crosscheck-demo`, the rooms are `partySize`, `clock`, `topScores` in that order, the extra function is left out and any planted bug names a Room in the pack that is not planted.
    - Assert a missing repo and a repo missing a kept function each write no file, print the reason or the missing room id and exit with code 1 (stub `process.exit` and the printer in the test).
    - Assert the `build` script in `package.json` names neither `tools/analyze.ts` nor `tools/examples.ts` and `OUT` does not match `public/examples/local-*.json`.
    - _Requirements: 3.2, 3.3, 3.4, 3.5, 3.6, 3.8, 3.9, 3.10, 3.11, 5.1_

  - [x] 6.5 Run `npm run build:examples` to write `public/examples/crosscheck.json`
    - Run it once. If it fails only because the sandbox cannot read `../crosscheck-demo`, stop this task and ask the user to run `npm run build:examples` in Terminal, then go on once the file exists.
    - Check the written pack: three rooms `partySize`, `clock`, `topScores`; `partySize` and `clock` carry `startHere: true` with their prepared inputs first; `topScores` keeps its `sort-numeric` Ghost; `defenseBugs` holds exactly one usable bug and its `roomId` names a kept function that is not planted (expected: `clock`). Any line the built Defense_Planter picks is fine. Never change `tools/defense.ts` or hand pick the bug to get a certain line. If any of these does not hold, find the cause in the inputs file or the builder and fix it there. Never edit the JSON by hand.
    - _Requirements: 3.2, 4.1, 4.2, 4.3, 5.2_

  - [x] 6.6 Write `tests/crosscheck-pack.test.ts`
    - Over the committed `public/examples/crosscheck.json`: `repo` is `crosscheck-demo`; `partySize` and `clock` carry `startHere: true` with their prepared inputs as the first entries of `Room.inputs` in file order; `usableDefenseBug(pack)` is set and its `roomId` names a Room in the pack; `assertNoPrivatePaths` passes on the file text with a `/tmp/` repo path.
    - For every Start here Room of this pack and of `public/examples/buggy-1978.json`, assert at least one Ghost whose `Ghost.outputs` the Grader reports different from `Room.outputs` on at least 2 prepared inputs. Assert `buggy-1978.json` keeps `subtract` as its Start here Room with four inputs and two ghosts.
    - Render `Replay` with the committed pack and assert `[9, 2, 10]`, `[10, 9, 2]` and `Split at line 3`.
    - Run `tests/rerun.test.ts` and confirm it picks up `crosscheck.json` and every stored output still matches inside QuickJS. Change the Rerun_Test only if it does not pick up the new pack.
    - _Requirements: 3.3, 4.1, 4.2, 4.3, 4.4, 4.5, 4.6, 5.2, 5.3, 8.1, 8.4, 29.1_

- [x] 7. Show the Start_Here_List
  - [x] 7.1 Add `functionOrder` and the Start_Here_List to `src/player/FunctionList.tsx`
    - Export `functionOrder(rooms)`: the run tier rooms with `startHere === true` in pack order, then the other run tier rooms sorted by `usedBy` descending with a stable sort.
    - When the pack has at least one Start here Room, show the group headed `Start here` first, listing those rooms in pack order with each row drawn as slice 4 draws a function list row. Leave those functions out of the groups below, so no function shows twice. Keep the read rooms' group as it is. Show the list in both modes.
    - _Requirements: 13.1, 13.2, 13.3, 13.6_

  - [x] 7.2 Write `src/player/FunctionList.test.tsx`
    - `functionOrder` puts Start here rooms first in pack order then the rest by `usedBy` descending, keeping pack order on ties.
    - The `Start here` heading is the first group, no function shows in two groups and a pack with no Start here Room shows no `Start here` heading.
    - With the committed packs, CrossCheck lists `partySize` then `clock` under `Start here` and the Pack_1978 lists `subtract`.
    - _Requirements: 13.1, 13.2, 13.3, 13.4, 13.5_

- [x] 8. Checkpoint: the examples and Start here
  - Run `npm test`, `npx --no-install tsc -b` and `npm run lint`. Fix what fails. Every earlier test passes.
  - Ensure all tests pass, ask the user if questions arise.

- [x] 9. Add `Try a common wrong answer`
  - [x] 9.1 Add the Help_Row and the Common_Answer_Button to `src/player/FunctionScreen.tsx`
    - Export a pure helper `commonAnswer(room, index)` that returns the box text `printValue(value)` of the first Ghost's decoded result at the Input_Position, or `null` unless every condition of Requirement 14.1 on the pack holds: the Room has a Ghost, `Room.outputs` holds a result at the position, the first Ghost's `Ghost.outputs` holds a non null result there, `grade` reports it different from the code's result and the value is Printable (`holdsFunction` is false).
    - `App` passes a `beginner` flag to the Function_Screen, true when the pack was loaded from `/examples/<name>.json` in Website_Mode.
    - Add `<div className="help-row">` under the answer box row in `Question`. Show the Clear_Pill `Try a common wrong answer` there only when `beginner` is true, the input is the Waiting_Input, the function is not in Named_Ghost_State and `commonAnswer` is not null. Pressing it replaces the answer box's text with that text and checks nothing; Check then grades it as a typed answer.
    - Leave the fit, grade, Mirror and Flip flow unchanged, so two Common_Answers on two inputs name the first Ghost as the second slice sets.
    - _Requirements: 14.1, 14.2, 14.3, 14.4, 14.5, 14.6_

  - [x] 9.2 Write the Common_Answer_Button tests in `src/player/FunctionScreen.test.tsx`
    - `commonAnswer` returns the box text when every Requirement 14.1 condition holds and `null` when each one alone fails: no Ghost, no code result, a `null` ghost result, a ghost result equal to the code's and a value that holds a function.
    - The button shows on an Example_Function before any answer, not with `beginner` false, not after the input is answered and not in Named_Ghost_State. Pressing it sets the box text and calls no `check` on the stub runner.
    - On the committed `topScores` Room, the button's text at the first two inputs is `[10, 9, 2]` and `[100, 25, 3]`, and `fit` on those two answers names `sort-numeric`.
    - _Requirements: 14.1, 14.2, 14.3, 14.4, 14.5, 14.6_

- [x] 10. Add the Guess_Line
  - [x] 10.1 Add the Guess_Line to `Question` in `src/player/FunctionScreen.tsx`
    - Render `<p className="question-guess">Take a guess. Even a wrong guess helps you learn.</p>` under the question at 14 px in the soft color while the function has no answered input in this page load, and hide it after the first answer. Show it in both modes.
    - _Requirements: 15.1, 15.2, 15.3, 15.4_

  - [x] 10.2 Write the Guess_Line tests in `src/player/FunctionScreen.test.tsx`
    - The line shows with no attempts and is gone after one attempt, in Website_Mode and in Local_Mode.
    - _Requirements: 15.1, 15.2, 15.4_

- [x] 11. Build the Choice_Builder
  - [x] 11.1 Write `buildChoices(room, index)` in `src/player/choices.ts`
    - Export `Choice = { value: unknown; text: string; box: string }` and `buildChoices`, following the design's eight steps: return `[]` when `Room.outputs` has no result at `index`; take the code's result then each Ghost's result in ghost order, each decoded, skipping a Ghost with `null`; return `[]` when the code's result is not Printable and skip any other candidate that is not; skip a candidate `grade` reports equal to one already kept; keep the first 4; set `text` with `showValue` and `box` with `printValue`; sort by `text` with the default string compare; rotate left by `index % length`.
    - Import only relative paths. Use no DOM, no Node API and no network.
    - _Requirements: 17.1, 17.2, 17.3, 17.4, 17.5, 17.6, 17.7, 17.8, 17.9, 17.10, 28.4_

  - [x] 11.2 Write the property test for Property 1 in `src/player/choices.test.ts`
    - **Property 1: The Choices are at most four, pairwise distinct and always include the code's answer**
    - Generate a small Room with encoded `outputs` and Ghosts whose `outputs` are encoded values from `tests/value-arb.ts` or `null`, plus an Input_Position. Assert at most 4 Choices, no two equal by `grade` and the code's result among them whenever any is returned.
    - **Validates: Requirements 19.1, 17.1, 17.3, 17.5**

  - [x] 11.3 Write the property test for Property 2 in `src/player/choices.test.ts`
    - **Property 2: The Choices are the sorted list rotated left by the input position**
    - Compare `buildChoices(room, i)` against a plain model that sorts the kept Choices by `text` and rotates left by `i` modulo their count.
    - **Validates: Requirements 19.2, 17.6, 17.7, 17.8**

  - [x] 11.4 Write the property test for Property 3 in `src/player/choices.test.ts`
    - **Property 3: A null ghost result adds no Choice**
    - Insert a Ghost with `null` at the position anywhere in the ghost list and assert the set of Choices is unchanged.
    - **Validates: Requirements 19.3, 17.2**

  - [x] 11.5 Write the property test for Property 4 in `src/engine/answer.test.ts`
    - **Property 4: The Value_Printer and the Answer_Reader round trip**
    - For every Printable value from `tests/value-arb.ts`, `readAnswer` in Node QuickJS reads `printValue(v)` back as a value `grade` reports equal to `v`, using the QuickJS setup the existing answer tests use.
    - **Validates: Requirements 19.7, 14.3, 18.2**

  - [x] 11.6 Write the example tests for the Choices in `src/player/choices.test.ts`
    - From the committed packs: `topScores` at `[[10, 9, 2]]` reads `[10, 9, 2]` then `[9, 2, 10]`; `subtract(143, 28)` reads `115` then `125`; `subtract(400, 1)` at position 2 reads `409`, `399` then `401`.
    - No Choices when the code result is absent or holds a function. One Choice when every candidate is equal.
    - Every import in `src/player/choices.ts` is a relative path.
    - _Requirements: 17.9, 19.4, 19.5, 19.6, 28.4_

- [x] 12. Add `Not sure? Pick one.` and the Choices
  - [x] 12.1 Add the Pick_One_Button and the Choices to the Help_Row in `src/player/FunctionScreen.tsx`
    - Add a `choicesOpen` state to `Question` that starts false and resets when the Function_Screen opens another function.
    - Show the Clear_Pill `Not sure? Pick one.` when the input is the Waiting_Input, the function is not in Named_Ghost_State, `choicesOpen` is false and `buildChoices` returns at least 2. Show it beside the Common_Answer_Button when both show. Show it in both modes.
    - Pressing it sets `choicesOpen` and replaces both buttons with the Choices: equal Clear_Pills, each value in the code font. While `choicesOpen` is true, hide the Common_Answer_Button and show each later Waiting_Input's Choices with no second press when the function is not in Named_Ghost_State and there are at least 2. Show no Choices and no Pick_One_Button in Named_Ghost_State.
    - Picking a Choice puts its `box` text in the answer box and runs the same `check()` Check runs, then hides that input's Choices and moves focus to the answer box. The result is announced through the existing `role="status"` line. Disable every Choice while Check is disabled because the Sandbox is not ready.
    - _Requirements: 14.7, 16.1, 16.2, 16.3, 16.4, 18.1, 18.2, 18.3, 18.4, 18.5, 18.6, 18.7, 18.8_

  - [x] 12.2 Write the Pick_One_Button and Choices tests in `src/player/FunctionScreen.test.tsx`
    - The button shows with at least 2 Choices, not with 1, beside the Common_Answer_Button when both show and in both modes.
    - After the press, the Help_Row shows the Choices `[10, 9, 2]` and `[9, 2, 10]` on `topScores` and no Common_Answer_Button. Picking one calls `check` once on the stub runner with the `printValue` text. Every Choice is disabled while the runner is not ready. No Choices and no Pick_One_Button show in Named_Ghost_State. A new function starts with the Choices closed.
    - _Requirements: 14.7, 16.1, 16.2, 16.3, 16.4, 18.1, 18.2, 18.4, 18.5, 18.6, 18.7, 18.8_

- [x] 13. Add the Purpose_Line
  - [x] 13.1 Add the Purpose_Line to the name row in `src/player/FunctionScreen.tsx`
    - After `room.file` on the name row, render `PURPOSE[room.id]` as `<p className="function-screen-purpose">` at 14 px in the muted color when the key is present, and render nothing when it is not.
    - _Requirements: 1.12, 20.1, 20.2, 20.3_

  - [x] 13.2 Write the Purpose_Line tests in `src/player/FunctionScreen.test.tsx`
    - `topScores` shows `Meant to put the highest score first on the leaderboard.` on its name row. A room with no `PURPOSE` entry renders no `function-screen-purpose` element.
    - _Requirements: 20.1, 20.3, 20.4_

- [x] 14. Checkpoint: the beginner helpers
  - Run `npm test`, `npx --no-install tsc -b` and `npm run lint`. Fix what fails. Every earlier test passes.
  - Ensure all tests pass, ask the user if questions arise.

- [x] 15. Build the About_Panel
  - [x] 15.1 Write `src/player/About.tsx` and wire it into `src/player/Home.tsx`
    - `About({ onClose })` as `<div className="about-panel" role="dialog" aria-modal="true" aria-labelledby>` over the Home_Page, in the Launch_Look's panels, Pills and tokens.
    - Show the four steps as numbered rows in one rounded group, the two lines on what is real and what is planted, each `RULE_CARDS` entry's wrong idea and truth in that object's key order, `Inspired by BUGGY (Brown and Burton, 1978). Borrow without decrement is from Brown and VanLehn (1980).` and the underlined link `See the code` to `REPO_URL`, all verbatim from Requirement 12, and a `Close` button.
    - On open move focus into the panel. Escape or `Close` calls `onClose`, and the Home_Page returns focus to `About`. The Home_Page keeps the open state and passes `onAbout` from its Top_Bar.
    - _Requirements: 12.1, 12.2, 12.3, 12.4, 12.5, 12.6, 12.7, 12.8, 22.6_

  - [x] 15.2 Write `src/player/About.test.tsx`
    - Assert the dialog role, the four steps in order, the two lines, every `RULE_CARDS` entry's wrong idea and truth in key order, the inspiration line, the `See the code` link with `href` equal to `REPO_URL` and the `Close` button.
    - Assert the markup holds no absolute path, no user name or home folder and no email, with `REPO_URL` the one allowed GitHub address.
    - _Requirements: 12.2, 12.3, 12.4, 12.5, 12.6, 29.2_

- [x] 16. Add J and K on the Function_Screen
  - [x] 16.1 Write `src/player/keys.ts`
    - Pure `nextInOrder(order, id)` and `prevInOrder(order, id)` over the `functionOrder` list that return `null` at either end, and `isMoveKey(event)` that accepts `j` or `k` only when the target is not an `input`, `textarea` or editable element and no `ctrlKey`, `metaKey`, `altKey` or `shiftKey` is held.
    - _Requirements: 21.4, 21.5, 21.6_

  - [x] 16.2 Write `src/player/keys.test.ts`
    - No wrap at either end, J and K ignored with each modifier and when the target is a text input or editable element.
    - _Requirements: 21.4, 21.5, 21.6_

  - [x] 16.3 Wire J and K into `src/player/FunctionScreen.tsx` and `src/App.tsx`
    - `App` passes the Function_Screen `functionOrder(pack.rooms)` and an `onOpenFunction(room)` that routes inside `swapScreen`. A `keydown` listener on `document`, added while the Function_Screen is mounted and removed when it unmounts, opens the next or previous function on a plain J or K and stays put at either end. The listener lives only on the Function_Screen, so J and K do nothing while the About_Panel is open on the Home_Page.
    - Keep Enter in the answer box as the second slice sets: it checks before the input is answered and moves to the next input after, while the Flip is not open.
    - _Requirements: 21.2, 21.3, 21.4, 21.5, 21.6, 21.7_

- [x] 17. Check focus, motion, screen readers and the launch look on the new parts
  - [x] 17.1 Apply quality.md's access and launch look rules to every new part
    - Give every focusable element on the Home_Page, the Replay, the Example_Cards, the About_Panel, the Start_Here_List and the Help_Row quality.md's focus ring and make every action reachable by keyboard.
    - Under `@media (prefers-reduced-motion: reduce)`, rest the Home_Page's float, the section fade ups and the Replay's race in their end state at once, as slice 4 already does for the Mirror's race in, "Ghost beaten" and every Screen_Swap.
    - Mark every state with a shape and a word. Underline every link inside a line of text. Keep at most one Filled_Pill on each screen. Use only Token_Block tokens and load nothing from outside the site.
    - Confirm `src/player/sandbox.worker.ts` imports `@jitl/quickjs-singlefile-browser-release-sync`, so grading needs no request after load.
    - _Requirements: 21.1, 22.1, 22.2, 22.3, 22.4, 22.5, 22.6, 23.1, 23.2, 23.3, 23.4, 25.1, 25.2_

  - [x] 17.2 Write `tests/access.test.ts`
    - Every animation or transition class the new parts add in `src/App.css` is set to rest under a `prefers-reduced-motion: reduce` block.
    - No file under `src/` holds `http://` or `https://` in a `src`, `href` or `url(` value or an `@import`, except `REPO_URL` in `src/player/copy.ts`.
    - `src/player/sandbox.worker.ts` imports the singlefile QuickJS variant.
    - The Color_Test in `tests/colors.test.ts` still passes with the new styles.
    - _Requirements: 22.2, 23.2, 23.4, 25.2, 28.1_

- [x] 18. Guard no sound and no new package
  - [x] 18.1 Write `tests/no-sound.test.ts`
    - Scan every file under `src/` for an `<audio` element, `new Audio(`, `AudioContext` and `webkitAudioContext` and assert none. Remove any use found.
    - _Requirements: 24.1, 24.2_

  - [x] 18.2 Write `tests/no-new-package.test.ts`
    - Assert `dependencies` and `devDependencies` in `package.json` hold exactly the packages listed before this slice and that `build:examples` is the one script this slice adds.
    - _Requirements: 3.1, 28.2_

- [x] 19. Add the deploy file and the preview headers
  - [x] 19.1 Write `vercel.json` at the repo root
    - Exactly the JSON in Requirement 26.1. Add no rewrites, functions or server code.
    - _Requirements: 26.1, 26.2_

  - [x] 19.2 Add `preview.headers` to `vite.config.ts`
    - Add the three Security_Headers with the same keys and values as `vercel.json`, as the design's block shows. Keep the React plugin and `worker: { format: 'es' }`.
    - _Requirements: 27.1, 27.2_

  - [x] 19.3 Write `tests/vercel.test.ts`
    - Assert the text of `vercel.json` parses to exactly the object in Requirement 26.1 and holds only `$schema`, `outputDirectory` and `headers`.
    - _Requirements: 26.1, 26.3_

  - [x] 19.4 Write `tests/preview-headers.test.ts`
    - Import the default export of `vite.config.ts` and assert `preview.headers` equals the header list in `vercel.json` as a key to value map.
    - _Requirements: 27.1, 27.3_

- [x] 20. Checkpoint: Parts A to D work
  - Run `npm test`, `npx --no-install tsc -b` and `npm run lint`. Fix what fails. Every test of this slice and the four earlier slices passes. The final debugging pass starts only after this checkpoint.
  - Ensure all tests pass, ask the user if questions arise.
  - _Requirements: 30.1_

- [x] 21. Final debugging pass: ask for the W7 and W8 findings and fix each one
  - Stop and ask the user for the W7 and W8 findings from the mock-defense-and-brief build (W7: the user's browser check at phone and laptop widths, W8: the user's demo path audit). Wait for the answer. Do not mark this task done before the user answers.
  - Fix each finding with no new behavior and no package. Keep every acceptance check passing.
  - If the user reports no W7 or W8 finding, record that answer in the task report and go on to task 22.
  - _Requirements: 30.2, 30.3, 31.1, 31.2, 31.3_

- [x] 22. Final debugging pass: run every flow end to end
  - Trace each flow through the code and the automated tests, and fix what breaks: local mode on `../crosscheck-demo`, the Home_Page and both examples, a function from the first answer to the Mirror with both outcomes, "Beat your ghost" and the "Ghost beaten" banner, The_1978_Room, the Flip (`Write the failing test` in Local_Mode and `Show the failing test` on the Website), the mock defense and the brief.
  - Add a regression test for each fault fixed. List the flows for the user's browser check in task 27.
  - _Requirements: 30.2, 30.3, 32.1_

- [x] 23. Final debugging pass: walk the Video_Paths
  - Write `tests/video-paths.test.ts` over the committed packs with `fit`, the Grader and the built expose check: the Replay data shows `Split at line 3`; The_1978_Room with `125` for 143 minus 28 then `401` for 400 minus 1 names a ghost; `topScores` with `[10, 9, 2]` then `[100, 25, 3]` names `sort-numeric`; one input exposes the CrossCheck_Pack's planted bug.
  - Trace the screens each path passes through (`The code's answer`, `My ghost's answer`, `Write the failing test`, the defense and the brief). When a step breaks, fix the fault and walk that path again.
  - _Requirements: 30.2, 30.3, 33.1, 33.2, 33.3, 33.4, 33.5_

- [x] 24. Final debugging pass: fit every window
  - Check the layout of every screen at 1152 by 720, 1440 by 800 and 1920 by 1080 for clipping, overflow and page scrolling, except the Home_Page below its First_Screen. At 1152 by 720 the Function_Screen shows the Mirror and the buttons together on `topScores` and in The_1978_Room, and the Brief_Card fits at 1152 by 720 and 1920 by 1080. At 390 px wide the panels stack and nothing is cut off.
  - Fix each fault by layout, never by hiding overflow or shrinking type. List the windows for the user's check in task 27.
  - _Requirements: 30.2, 30.3, 34.1, 34.2, 34.3, 34.4, 34.5_

- [x] 25. Final debugging pass: check keyboard and motion
  - Check that every action on every screen works by keyboard with a visible focus ring, and that with prefers-reduced-motion on nothing moves or slides. Fix each fault.
  - _Requirements: 30.2, 30.3, 35.1, 35.2_

- [x] 26. Final debugging pass: check the console under the policy
  - Confirm through `tests/preview-headers.test.ts` and `tests/vercel.test.ts` that `npm run preview` serves the Content-Security-Policy from Requirement 26.1.
  - Look through the code for causes of console errors and warnings on every screen (such as missing React keys, CSP blocked loads and failed fetches) and fix each cause. If the Sandbox fails to start under the policy, report the exact browser console error to the user and leave the policy in `vercel.json` and `vite.config.ts` unchanged until the user approves a change.
  - _Requirements: 27.4, 27.5, 30.2, 30.3, 36.1, 36.2, 36.3_

- [x] 27. Final debugging pass: the user's check in `npm run preview`
  - Stop and ask the user to run `npm run build` then `npm run preview` in their own terminal and check steps 2 to 6 of the final debugging pass (tasks 22 to 26, Requirements 32 to 36), with the network off after load and with these acceptance checks: the Home_Page with both Example_Cards and the Replay with the sort line lit; `Race this ghost yourself` opens `topScores`; `Try a common wrong answer` and Check, Next and the same again opens the Mirror with `Which one did you mean?`; `New to code? Start with the 1978 room.` above the two cards opens The_1978_Room; `Not sure? Pick one.` shows `[10, 9, 2]` and `[9, 2, 10]` where `Try a common wrong answer` was; picking `[10, 9, 2]`, Next and `[100, 25, 3]` opens the Mirror with no Choices; The_1978_Room's Choices read `115`, `125` and `409`, `399`, `401`; the `topScores` Purpose_Line; `partySize` and `clock` under `Start here`; every window; no console errors. Also ask the user to run `npm run local -- ../crosscheck-demo` and check it opens on the CrossCheck functions with no Home_Page. Wait for the answer. Do not mark this task done before the user answers.
  - Fix each fault the user reports, with no new behavior and no package. When every reported fault is fixed, tell the user what changed.
  - _Requirements: 30.2, 30.3, 37.1, 37.2, 37.3, 39.1, 39.2, 39.3, 39.4, 39.5, 39.6, 39.7, 39.8, 39.9, 39.10, 39.11, 39.12, 39.13, 39.14, 39.15, 39.16_

- [x] 28. Final debugging pass: pass the final commands
  - Run `npm test`, `npx --no-install tsc -b` and `npm run lint` and fix each failure until all three pass. Search `src`, `tools`, `tests`, `public` and `examples` for `TODO` and remove any.
  - Ensure all tests pass, ask the user if questions arise.
  - _Requirements: 30.3, 38.1, 38.2, 39.17_

## Notes

- Every task and sub-task is required, including every test and property test task (1.2, 2.2, 3.2, 4.2, 6.2, 6.4, 6.6, 7.2, 9.2, 10.2, 11.2 to 11.6, 12.2, 13.2, 15.2, 16.2, 17.2, 18.1, 18.2, 19.3 and 19.4). None carries the `*` marker.
- Slice 4 is built before these tasks run. Where the built code names something differently from slice 4's design.md, the tasks follow the built code. Task 1.1 checks the build and records the names.
- W7 and W8 are the user's own checks on the mock-defense-and-brief build, not tasks of this spec. Task 21 asks for their findings.
- Tasks 21 and 27 each stop for the user's answer and are not marked done before the user answers.
- Tasks 21 to 28 are the final debugging pass. They run one at a time in task order, each in its own wave, and add no behavior and no package.
- Task 6.5 needs read access to `../crosscheck-demo`. If the sandbox blocks it, the user runs `npm run build:examples` in Terminal.
- Checkpoints run `npm test`, `npx --no-install tsc -b` and `npm run lint`.

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1"] },
    { "id": 1, "tasks": ["1.2", "2.1", "4.1"] },
    { "id": 2, "tasks": ["2.2", "3.1", "4.2"] },
    { "id": 3, "tasks": ["3.2", "4.3"] },
    { "id": 4, "tasks": ["5"] },
    { "id": 5, "tasks": ["6.1"] },
    { "id": 6, "tasks": ["6.2", "6.3"] },
    { "id": 7, "tasks": ["6.4", "6.5"] },
    { "id": 8, "tasks": ["6.6", "7.1"] },
    { "id": 9, "tasks": ["7.2"] },
    { "id": 10, "tasks": ["8"] },
    { "id": 11, "tasks": ["9.1", "11.1"] },
    { "id": 12, "tasks": ["9.2", "11.2", "11.5"] },
    { "id": 13, "tasks": ["10.1", "11.3"] },
    { "id": 14, "tasks": ["10.2", "11.4"] },
    { "id": 15, "tasks": ["11.6", "12.1"] },
    { "id": 16, "tasks": ["12.2"] },
    { "id": 17, "tasks": ["13.1"] },
    { "id": 18, "tasks": ["13.2"] },
    { "id": 19, "tasks": ["14"] },
    { "id": 20, "tasks": ["15.1", "16.1"] },
    { "id": 21, "tasks": ["15.2", "16.2", "16.3"] },
    { "id": 22, "tasks": ["17.1", "18.1", "19.1"] },
    { "id": 23, "tasks": ["17.2", "18.2", "19.2", "19.3"] },
    { "id": 24, "tasks": ["19.4"] },
    { "id": 25, "tasks": ["20"] },
    { "id": 26, "tasks": ["21"] },
    { "id": 27, "tasks": ["22"] },
    { "id": 28, "tasks": ["23"] },
    { "id": 29, "tasks": ["24"] },
    { "id": 30, "tasks": ["25"] },
    { "id": 31, "tasks": ["26"] },
    { "id": 32, "tasks": ["27"] },
    { "id": 33, "tasks": ["28"] }
  ]
}
```
