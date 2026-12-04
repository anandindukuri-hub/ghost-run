# Requirements Document

## Introduction

This feature is the fourth slice of Ghost Run. It adds one planted bug the student exposes with one input, the brief that sums up the session in plain lines with counts, the `POST /api/defense` endpoint that saves the brief in local mode and the launch look on every screen built so far.

It builds on the first slice `run-and-grade`, the second slice `ghosts-and-mirror` and the third slice `local-mode-and-flip` in `.kiro/specs/` and keeps their files, types and names unchanged, such as `src/engine/types.ts` with `RoomPack`, `Room`, `Ghost`, `DefenseBug` and `RuleId`, `src/engine/encode.ts` with `encode` and `decode`, `src/engine/grade.ts` with `grade(expected, answer)`, `src/engine/answer.ts` with `readAnswer`, `src/engine/fit.ts` with `Attempt`, `src/engine/invisible.ts` with `showInvisible`, `tools/analyze.ts` with `analyze(repoPath, outPath)`, `tools/ghosts.ts` with `RULES`, `ghostsFor` and `applySplice`, `tools/bundle.ts` with `bundleFunction`, `tools/node-sandbox.ts` with `runBundle`, `tools/pack.ts` with `assertNoPrivatePaths`, `src/player/pack.ts` with `loadPack` and `isRoomPack`, `src/player/runner.ts` with `Runner`, `src/player/FunctionList.tsx` with `FunctionList` and `HomeScreen`, `src/player/FunctionScreen.tsx`, `src/player/Mirror.tsx`, `src/player/ResultLine.tsx`, `src/player/Beat.tsx`, `src/player/Flip.tsx`, `src/player/GhostAnswer.tsx`, `src/player/glyph.tsx` with `Glyph`, `src/player/copy.ts` with `APP_NAME` and, from the third slice, `tools/local.ts` with `startServer`, `tools/local-checks.ts`, `tools/safe-write.ts` with `planWrites` and `writePlanned`, `src/player/local.ts` with `isLocalMode` and `src/player/CopyBox.tsx`. The room pack contract in structure.md stays the same. This slice fills `RoomPack.defenseBugs`, which the contract already defines. No field is added to or removed from `RoomPack`, `Room`, `Ghost` or `DefenseBug`.

A later spec builds the website pages. This spec adds only the planted bug, the brief and the launch look on every screen built so far.

The slice has two parts:

- Part A, the planted bug and the brief: the Defense_Planter that puts 1 planted bug in every pack the Analyzer builds, the `Expose the planted bug` flow, the Brief_Screen, `POST /api/defense` and their tests.
- Part B, the launch look: the tokens in one `:root` block with the color test, the Ghost_Mark, the favicon and the page title, the frame (the large title and the Top_Bar), the restyled screens, the motion and focus and their tests.

Out of scope for this slice: the website pages, the MCP server, hooks, the ledger, reading `state.json` or `brief.json` back into the page, the mock defense questions beyond the one planted bug and any change to the function under test.

### Build order for the tasks phase

The tasks phase must follow this order, which the user set:

1. The tokens (Requirement 21) are the spec's first task, with the Color_Test in that same task.
2. Part A (Requirements 1 to 20) comes next, in requirement order. Until the Part B tasks in step 3 run, the new screens keep the old glyph and show no Top_Bar.
3. The other Part B items (Requirements 22 to 30) are the last tasks, after everything in steps 1 and 2 works and is checked. They follow the user's item order: the Ghost_Mark (Requirement 22), the favicon and the title (Requirement 23), the frame (Requirements 24 and 25), the screens (Requirements 26 and 27), motion and focus (Requirement 28) and the Ghost_Mark and Glyph tests (Requirement 29). Requirement 30 binds every Part B task.
4. Every Part B task and its tests are required. None is optional.
5. The Part B tasks run one at a time, each in its own wave, in task order.

### Assumptions

The request leaves these details open. Each is settled here in a way that fits the earlier specs and the code.

1. **This slice is built after the third slice.** The third slice exists today as a spec only. This spec uses the names that spec's `requirements.md` and `design.md` give, such as `startServer`, `planWrites`, `isLocalMode`, the Ghost_Answer_Screen, the Write_Preview and the Copy_Box. The tasks for this slice run after the third slice's tasks.
2. **Which comparisons Compare_Flip changes.** The request gives `>` to `>=` as the example. Compare_Flip turns the first comparison in source order of the four `>`, `>=`, `<` and `<=` into `>=`, `>`, `<=` and `<` in that order of pairing.
3. **Which function gets the planted bug.** The Defense_Planter tries the run functions in the order the Function_List shows them: most used first, pack order on ties, skipping Rooms with `Room.planted` set to `true`. For each function it tries Compare_Flip first, then each rule in `RULES` order from `tools/ghosts.ts`. It skips a change whose rule id is already a Ghost of that Room, so the planted bug never repeats a ghost the student may meet in the Mirror. The first change whose Copy builds and differs from the original on at least one of the Room's stored inputs becomes the pack's one DefenseBug.
4. **What "differs" means.** A Copy differs from the original on an input when the original returns there AND the Copy either returns a result the Grader reports different or throws with a Sandbox failure of the kind `"error"` or `"memory"`. A Copy that runs past its deadline does not count, because the page shows such a run as stopped and grades nothing.
5. **What the student types.** The Planted_Bug_Screen shows `<name>(` before the input box and `)` after it, so the student types the arguments as in a call, such as `[10, 9, 2]` for `topScores` or `143, 28` for `subtract`. The page reads `[` + text + `\n]` as the Argument list literal. An empty box means a call with no arguments.
6. **"Planted for the demo".** The Planted_Bug_Screen shows no `Planted for the demo` label. This planted bug is a practice feature the Analyzer builds for every pack, and the screen's first sentence already says the copy has one hidden change. `Planted for the demo` stays on Rooms with `Room.planted` set to `true`, as in the earlier slices. The Defense_Planter skips those Rooms, so the Copy never starts from a function that already carries a demo bug.
7. **Right and Not quite.** quality.md asks for a shape and a word for every state. So an exposing input shows the `Right` mark and an input that does not expose the bug shows the `Not quite` mark, the same marks the Function_Screen uses, before the result words.
8. **Where the change is shown.** The request's example `The hidden change is on line 99: > became >=.` names only the part of the line that changed. The pack stores the Copy's code and the line, not the changed part. So the page finds the Changed_Span by comparing that line of `DefenseBug.code` with the same line of `Room.code`.
9. **What a Prediction is.** A Prediction is one answer the Function_Screen graded as `Right` or `Not quite`, including the "Beat your ghost" answers. A check that ends without a grade, such as a timeout, two different answers or an answer that cannot be read, is no Prediction.
10. **How long the brief remembers.** The Session_Record lives in the page for one page load. A reload starts it empty, since reading `state.json` back is out of scope.
11. **What each brief line links to.** product.md says every brief line links to the run that proves it. A line that names functions links each name. A line that names no function links the whole line. Each link opens the screen and the input that prove the line, as Requirements 14 and 15 list.
12. **Which functions "Review tonight" names.** The functions with at least one wrong Prediction, most wrong Predictions first, ties in the order of their first wrong Prediction, at most 3, so the line stays one idea that fits on one line.
13. **The words for counts of one and none.** The request gives `6 of 8 predictions right.`, `1 planted bug found.` and `1 bug filed from your answer (topScores, test added).` This spec adds the fewest plain forms it needs and lists each where it is used: the singular `prediction`, `0 planted bugs found.`, the plural `bugs filed from your answers`, the entry form without `, test added` and `No predictions yet.` (Requirement 13).
14. **What brief.json holds.** `POST /api/defense` sends the Brief_Facts, never line text. The Local_Server checks them against its own pack, builds the lines with the Brief_Builder and writes both, the way the third slice builds every written file from facts it checks itself.
15. **When the brief is saved.** In Local_Mode the page sends `POST /api/defense` each time the Brief_Screen opens. A failed post changes nothing on screen and is not retried, like the third slice's `POST /api/state`.
16. **A way back before the Top_Bar.** The Planted_Bug_Screen and the Brief_Screen need a way back to the function list before Part B adds the Top_Bar. Each shows a `Functions` button, the word the Function_Screen already uses for the list, which returns to the function list. Part B keeps it, since Part B changes looks only.
17. **The filled pill on the function list.** quality.md allows at most one filled pill per screen. On the function list `Expose the planted bug` is the filled pill when it shows. `Brief` is always a clear pill.
18. **"The flip" in Part B.** The third slice calls the Ghost_Answer_Screen, the Write_Preview and the Copy_Box part of the flip. So the launch look covers them with the Flip.

## Glossary

- **Analyzer**: the Node tool at `tools/analyze.ts` from the first slice, as extended by the second slice.
- **Defense_Planter**: the Node module at `tools/defense.ts` that the Analyzer calls to prepare the pack's one DefenseBug.
- **DefenseBug**: one entry of `RoomPack.defenseBugs`, the `DefenseBug` type in `src/engine/types.ts`: `roomId`, `rule`, `line`, `code` and `bundle`.
- **Copy**: the function with one hidden change, as a DefenseBug holds it: its source text in `DefenseBug.code` numbered from `Room.line` and its bundle in `DefenseBug.bundle`, which sets `globalThis.__room` to the changed function.
- **Compare_Flip**: the change with the rule id `compare-flip` that turns one comparison operator into its flipped form, such as `>` into `>=`.
- **Usable_Defense_Bug**: the first DefenseBug in `RoomPack.defenseBugs` whose `roomId` names a Room with tier `"run"` and a non empty `bundle`, whose `bundle` is a non empty string and whose `line` lies inside that Room's code.
- **Planted_Bug_Screen**: the screen that `Expose the planted bug` opens, which shows the Copy and takes an argument list.
- **Expose_Check**: the engine module at `src/engine/expose.ts` that decides from the Copy's run and the original's run whether an input exposes the bug and gives the result words.
- **Exposing_Input**: an argument list on which the Expose_Check reports that the Copy and the original give different results.
- **Changed_Span**: the part of the changed line that differs between `Room.code` and `DefenseBug.code`: the text between the two lines' longest common start and longest common end, widened on each side to the nearest space or line end and trimmed, such as `>` and `>=` for `if (a > b) {` and `if (a >= b) {`.
- **Sandbox**, **Grader**, **Encoder**, **Answer_Reader**, **Sandbox_Worker**, **Function_List**, **Function_Screen**, **Test_Suite**, **Invisible character**, **Real path**: as defined in the first slice.
- **Mirror**, **Flip**, **Ghost_Throw**, **Changed line**, **Rule_Cards**, **The_1978_Room**, **Rerun_Test**: as defined in the second slice.
- **Local_Server**, **Analyzed_Repo**, **Repo_Folder_Name**, **Local_Mode**, **Website_Mode**, **Own_Host**, **Ghost_Answer_Screen**, **Write_Preview**, **Copy_Box**, **Test_File**, **Handoff_File**, **State_File**: as defined in the third slice.
- **Room pack**, **Room**, **Ghost**, **Argument list literal**, **Tagged encoding**: as defined in structure.md and the earlier specs.
- **Prediction**: one answer the Function_Screen graded as `Right` or `Not quite` on a function, including an answer in "Beat your ghost".
- **Filed_Bug**: a function whose Handoff_File the Local_Server reported written in the current page load, with a note of whether the Test_File was written too.
- **Session_Record**: what the page keeps for the brief during one page load: every Prediction with its room id, its input position and whether it was right, the Exposing_Input text when the planted bug was exposed and every Filed_Bug.
- **Brief_Facts**: the facts the brief is built from: the Predictions as `{ roomId, index, right }` in answer order, `planted` as `{ roomId, found }` or `null` when the pack has no Usable_Defense_Bug and `filed` as a list of `{ roomId, test }`.
- **Brief_Builder**: the engine module at `src/engine/brief.ts` that builds the brief's lines and their link targets from the Brief_Facts and the Room pack.
- **Brief_Screen**: the screen that `Brief` opens, which shows the Brief_Card.
- **Brief_Card**: the 16 by 9 card on the Brief_Screen that holds the brief's lines.
- **Brief_File**: the file `<repo>/.ghost-run/brief.json`.
- **Launch_Look**: the look quality.md names "the launch look": black and glowing white, built like Apple's own apps in dark mode.
- **Token_Block**: the one `:root` block in `src/index.css` that sets every color, shadow, radius and font as a CSS custom property.
- **Color_Test**: the test at `tests/colors.test.ts` that checks the CSS files under `src/` for colors outside the Token_Block.
- **Ghost_Mark**: the React component at `src/player/GhostMark.tsx` that draws Ghost Run's ghost mark as inline SVG.
- **Glyph**: the React component `Glyph` in `src/player/glyph.tsx` from the second slice.
- **Top_Bar**: the 48 px frosted bar from quality.md at the top of every screen except the function list.
- **Large_Title**: the title at the top of the function list: the Ghost_Mark at 48 px and `Ghost Run` at 48 px.
- **Pill**: a fully rounded button. A **Filled_Pill** has the text color with black words. A **Clear_Pill** has a 1 px strong line border and words in the text color.
- **Visually_Hidden_Span**: a `span` that a screen reader reads but that takes no visible space.
- **Screen_Swap**: the change from one screen to another, such as from the function list to the Function_Screen.

## Requirements

### Requirement 1: Prepare one planted bug per pack

**User Story:** As a student, I want every pack built from my repo to carry one planted bug, so that I can practice exposing a hidden change with one input.

#### Acceptance Criteria

1. WHEN the Analyzer builds a pack, THE Analyzer SHALL call the Defense_Planter and SHALL write the result as `RoomPack.defenseBugs`.
2. THE Defense_Planter SHALL put at most 1 DefenseBug in `RoomPack.defenseBugs`.
3. THE Defense_Planter SHALL build each candidate change as one change from the rules in `RULES` in `tools/ghosts.ts` or as one Compare_Flip.
4. THE Defense_Planter SHALL try the run functions in the order the Function_List shows them: most `usedBy` first and pack order on ties, skipping Rooms with `Room.planted` set to `true`.
5. FOR each function it tries, THE Defense_Planter SHALL try Compare_Flip first and then each rule in `RULES` order.
6. WHEN a candidate change has the same rule id as a Ghost of that Room, THE Defense_Planter SHALL skip that change.
7. WHEN a candidate Copy builds AND the Copy differs from the original on at least one of the Room's stored inputs, THE Defense_Planter SHALL make that change the pack's DefenseBug and SHALL try no other change.
8. THE Defense_Planter SHALL count a Copy as different from the original on an input WHEN the original returns on that input AND the Copy returns a result the Grader reports different or the Copy run ends in a Sandbox failure of the kind `"error"` or `"memory"`.
9. IF no candidate change on any run function yields a Copy that differs on at least one stored input, THEN THE Defense_Planter SHALL write `RoomPack.defenseBugs` as an empty list.
10. THE Defense_Planter SHALL run the original and every Copy only inside QuickJS through `tools/node-sandbox.ts` with the 200 ms budget the Input_Generator uses for a generated input.
11. WHEN one candidate Copy fails to build, THE Defense_Planter SHALL continue with the next candidate change.
12. WHEN a Room has `Room.planted` set to `true`, THE Defense_Planter SHALL try no change on that Room.

### Requirement 2: The Compare_Flip change

**User Story:** As a student, I want a planted bug that flips a comparison, so that I learn to test the edge where two values are equal.

#### Acceptance Criteria

1. WHEN a function holds a binary comparison with the operator `>`, `>=`, `<` or `<=`, THE Defense_Planter SHALL apply Compare_Flip at the first such comparison in source order.
2. WHEN Compare_Flip applies, THE Defense_Planter SHALL write the changed line with `>` replaced by `>=`, `>=` by `>`, `<` by `<=` or `<=` by `<`.
3. WHEN a function holds no binary comparison with one of those four operators, THE Defense_Planter SHALL skip Compare_Flip for that function.
4. THE Defense_Planter SHALL read the function with the TypeScript compiler API and SHALL perform no type checking.

### Requirement 3: Write the DefenseBug fields

**User Story:** As a maintainer, I want the planted bug stored in the existing DefenseBug shape, so that the pack contract stays the same and a pack served as a plain file needs no server.

#### Acceptance Criteria

1. WHEN the Defense_Planter keeps a change, THE Defense_Planter SHALL write a DefenseBug with `roomId` as the Room's id, `rule` as the change's rule id, `line` as the changed line in file numbering, `code` as the Room's code with the one change applied and `bundle` as the Copy's bundle.
2. THE Defense_Planter SHALL build `DefenseBug.code` with `applySplice` from `tools/ghosts.ts`.
3. THE Defense_Planter SHALL build `DefenseBug.bundle` with the same bundling the Analyzer uses for a Ghost, so that the bundle sets `globalThis.__room` to the changed function.
4. THE Analyzer SHALL write only repo relative paths in each DefenseBug and SHALL pass the whole pack through `assertNoPrivatePaths` as before.
5. THE Room pack SHALL keep the `RoomPack`, `Room`, `Ghost` and `DefenseBug` types in structure.md with no field added or removed.
6. THE `applySplice` function from `tools/ghosts.ts` SHALL return text with the same line count and the same line numbering as the source text it changes, for every source text and every splice.
7. THE Defense_Planter SHALL write `DefenseBug.code` with the same line count and the same line numbering as `Room.code`.

### Requirement 4: The hand written packs hold no planted bug

**User Story:** As a demo host, I want the hand written packs to stay as they are, so that the 1978 room shows no planted bug button.

#### Acceptance Criteria

1. THE file `public/examples/buggy-1978.json` SHALL hold no DefenseBug.
2. THE file `public/examples/smart.json` SHALL hold no DefenseBug.
3. WHEN a pack holds no Usable_Defense_Bug, THE Function_List SHALL show no `Expose the planted bug` button.

### Requirement 5: Offer the planted bug on the function list

**User Story:** As a student, I want an "Expose the planted bug" button on the function list, so that I can start the planted bug from my repo or from any pack.

#### Acceptance Criteria

1. WHEN the loaded pack holds a Usable_Defense_Bug, THE function list screen SHALL show the button `Expose the planted bug`.
2. THE function list screen SHALL show the button `Expose the planted bug` in Local_Mode for the pack from `GET /api/pack` and in Website_Mode for any pack opened with `?pack=`.
3. WHEN the student presses `Expose the planted bug`, THE page SHALL open the Planted_Bug_Screen for the Usable_Defense_Bug.
4. THE page SHALL ignore every DefenseBug that is not a Usable_Defense_Bug.
5. THE page SHALL check the DefenseBug fields without changing the first slice's `isRoomPack` rules for `Room` values.
6. THE function list screen SHALL show the buttons only on the function list screen itself and SHALL show neither button inside the Function_Screen's `Functions` list.

### Requirement 6: Show the copy with its hidden change

**User Story:** As a student, I want to see the copy of the function and be told what to find, so that I know the task before I type.

#### Acceptance Criteria

1. THE Planted_Bug_Screen SHALL show the heading `This copy of <name> from <file> has one hidden change.` with `<name>` as `Room.name` and `<file>` as `Room.file` of the Room the DefenseBug names.
2. THE Planted_Bug_Screen SHALL show under the heading `Find an input where the copy and the code give different results.`
3. THE Planted_Bug_Screen SHALL show no `Planted for the demo` label.
4. THE Planted_Bug_Screen SHALL show `DefenseBug.code` as code numbered from `Room.line` in one color with muted line numbers.
5. WHILE the bug is not exposed, THE Planted_Bug_Screen SHALL show no band on any line of the Copy.
6. THE Planted_Bug_Screen SHALL show neither the rule id nor the changed line nor the original code until the bug is exposed.
7. THE Planted_Bug_Screen SHALL show a `Functions` button that returns to the function list.

### Requirement 7: Take an argument list

**User Story:** As a student, I want to type the arguments as in a call, so that I can try an input in one step.

#### Acceptance Criteria

1. THE Planted_Bug_Screen SHALL show `<name>(` before the input box and `)` after the input box with `<name>` as `Room.name` and a Check button after them.
2. WHEN the student presses Check or presses Enter in the input box, THE Planted_Bug_Screen SHALL read `[` + the typed text + `\n]` as the Argument list literal.
3. WHEN the input box is empty, THE Planted_Bug_Screen SHALL read the Argument list literal `[]`.
4. THE Planted_Bug_Screen SHALL read the Argument list literal inside QuickJS through the Sandbox_Worker with the Answer_Reader.
5. IF the typed text cannot be read as an argument list, THEN THE Planted_Bug_Screen SHALL show the Answer_Reader's plain message AND SHALL run neither the Copy nor the original.
6. WHILE the Sandbox_Worker has not said ready, THE Planted_Bug_Screen SHALL disable Check and SHALL show `Starting the sandbox…` on it.
7. WHEN a check takes longer than 500 ms, THE Planted_Bug_Screen SHALL show `Running…` until the check ends.

### Requirement 8: Grade the input by running both

**User Story:** As a student, I want my input graded by running the copy and the code, so that the grade comes from running code and never from a model.

#### Acceptance Criteria

1. WHEN the Planted_Bug_Screen has read an Argument list literal, THE Planted_Bug_Screen SHALL run `DefenseBug.bundle` and the Room's `bundle` on it in the Sandbox through the Sandbox_Worker, each twice, behind the first slice's 3 second watchdog.
2. THE Expose_Check SHALL report the input as an Exposing_Input WHEN both runs return AND the Grader reports the two results different.
3. THE Expose_Check SHALL report the input as an Exposing_Input WHEN exactly one of the Copy and the original throws.
4. THE Expose_Check SHALL report the input as not an Exposing_Input WHEN both runs return AND the Grader reports the two results equal.
5. THE Expose_Check SHALL report the input as not an Exposing_Input WHEN both the Copy and the original throw.
6. THE Expose_Check SHALL count a Sandbox failure of the kind `"error"` or `"memory"` as a throw.
7. IF the first run of the Copy or of the original ends in a Sandbox failure of the kind `"timeout"`, THEN THE Planted_Bug_Screen SHALL show `Stopped after 2 seconds. This input runs too long or forever.` AND SHALL grade nothing.
8. IF the two runs of the Copy or the two runs of the original give different results, THEN THE Planted_Bug_Screen SHALL show `This function gave two different answers. It is not graded.` AND SHALL grade nothing.
9. THE Expose_Check SHALL compare results by decoding each with `decode` and calling `grade`.

### Requirement 9: Word the result

**User Story:** As a student, I want each result said with the real values, so that I see exactly what the copy and the code did.

#### Acceptance Criteria

1. WHEN the input is an Exposing_Input, THE Planted_Bug_Screen SHALL show the `Right` mark with a check mark before the result words.
2. WHEN the input is not an Exposing_Input, THE Planted_Bug_Screen SHALL show the `Not quite` mark with a cross mark before the result words.
3. WHEN the Copy throws AND the original returns X, THE Planted_Bug_Screen SHALL show `The copy threw an error. The code returned X.`
4. WHEN the Copy returns X AND the original throws, THE Planted_Bug_Screen SHALL show `The copy returned X. The code threw an error.`
5. WHEN the Copy returns X AND the original returns a different Y, THE Planted_Bug_Screen SHALL show `The copy returned X. The code returned Y.`
6. WHEN the Copy and the original both return X, THE Planted_Bug_Screen SHALL show `The copy and the code both returned X.`
7. WHEN the Copy and the original both throw, THE Planted_Bug_Screen SHALL show `The copy and the code both threw an error.`
8. THE Planted_Bug_Screen SHALL show each value with the first slice's `showValue`, so that `"A"` shows as `"A"` and Invisible characters show as markers.
9. WHEN the Planted_Bug_Screen shows a result, THE Planted_Bug_Screen SHALL announce the result to a screen reader.

### Requirement 10: Show where the hidden change is

**User Story:** As a student, I want the hidden change lit once I expose it, so that I see which line I caught.

#### Acceptance Criteria

1. WHEN the student gives an Exposing_Input, THE Planted_Bug_Screen SHALL light the line at `DefenseBug.line` of the Copy as the band, in the same way the Mirror lights a ghost's Changed line.
2. WHEN the student gives an Exposing_Input, THE Planted_Bug_Screen SHALL add to the result `The hidden change is on line <N>: <before> became <after>.` with `<N>` as `DefenseBug.line`, `<before>` as the Changed_Span of `Room.code` and `<after>` as the Changed_Span of `DefenseBug.code`.
3. WHEN the hidden change turns `if (a > b) {` on line 99 into `if (a >= b) {`, THE Planted_Bug_Screen SHALL show `The hidden change is on line 99: > became >=.`
4. WHEN the Changed_Span on one side would be empty, THE Expose_Check SHALL widen the Changed_Span on both sides by one more space separated word.
5. THE Planted_Bug_Screen SHALL show `<before>` and `<after>` in the code font with Invisible characters shown as markers.
6. WHEN the bug is exposed, THE Planted_Bug_Screen SHALL keep the band and the result on screen until the student leaves the Planted_Bug_Screen.
7. WHEN the bug is exposed, THE page SHALL record the Exposing_Input text in the Session_Record.
8. WHEN the student leaves the Planted_Bug_Screen, THE Planted_Bug_Screen SHALL clear the band and the result, so that on a later visit neither shows until the student gives an Exposing_Input again.

### Requirement 11: Record the session

**User Story:** As a student, I want the page to keep what I did, so that the brief counts my real answers.

#### Acceptance Criteria

1. WHEN the Function_Screen grades an answer as `Right` or `Not quite`, THE page SHALL add a Prediction to the Session_Record with the room id, the input's position in `Room.inputs` and whether the answer was right.
2. WHEN a check ends without a grade, THE page SHALL add no Prediction to the Session_Record.
3. WHEN the Local_Server reports that it wrote the Handoff_File for a function, THE page SHALL record that function as a Filed_Bug with whether the Test_File was written in the same response.
4. WHEN the same function is filed again, THE page SHALL keep one Filed_Bug for that function with the latest note of whether the Test_File was written.
5. THE page SHALL keep the Session_Record for one page load and SHALL start it empty on each load.
6. WHILE the page is in Website_Mode, THE page SHALL record no Filed_Bug.

### Requirement 12: Open the brief

**User Story:** As a student, I want a Brief button on the function list, so that I can see my session in one card.

#### Acceptance Criteria

1. WHEN a pack has loaded, THE function list screen SHALL show the button `Brief`.
2. WHEN the student presses `Brief`, THE page SHALL open the Brief_Screen.
3. THE Brief_Screen SHALL show the heading `Brief` at the top of the Brief_Card.
4. THE Brief_Screen SHALL show a `Functions` button that returns to the function list.

### Requirement 13: The brief lines

**User Story:** As a student, I want the brief to say what I did in plain lines with counts, so that I know where I stand without a score.

#### Acceptance Criteria

1. THE Brief_Builder SHALL build the lines from the Brief_Facts and the Room pack only.
2. WHEN the Brief_Facts hold at least one Prediction, THE Brief_Builder SHALL write the line `<right> of <total> predictions right.` with `<right>` as the count of right Predictions and `<total>` as the count of Predictions, using `prediction` in place of `predictions` when `<total>` is 1.
3. WHEN the Brief_Facts hold no Prediction, THE Brief_Builder SHALL write the line `No predictions yet.`
4. WHERE the pack holds a Usable_Defense_Bug, THE Brief_Builder SHALL write `1 planted bug found.` when the bug was exposed and `0 planted bugs found.` when the bug was not exposed.
5. WHERE the pack holds no Usable_Defense_Bug, THE Brief_Builder SHALL write no planted bug line.
6. WHEN the Brief_Facts hold one Filed_Bug, THE Brief_Builder SHALL write `1 bug filed from your answer (<entry>).`
7. WHEN the Brief_Facts hold <n> Filed_Bugs with <n> of 2 or more, THE Brief_Builder SHALL write `<n> bugs filed from your answers (<entries>).` with the entries joined by `; `.
8. THE Brief_Builder SHALL write each Filed_Bug entry as `<name>, test added` when the Test_File was written and as `<name>` when the Test_File was not written, with `<name>` as `Room.name`.
9. WHEN the Brief_Facts hold no Filed_Bug, THE Brief_Builder SHALL write no filed line.
10. WHEN at least one function has a wrong Prediction, THE Brief_Builder SHALL write `Review tonight: <names>.` naming up to 3 functions with at least one wrong Prediction, most wrong Predictions first and ties in the order of each function's first wrong Prediction.
11. WHEN the Brief_Builder writes the `Review tonight` line, THE Brief_Builder SHALL join the names as `a`, `a and b` or `a, b and c`, with no comma directly before `and`.
12. WHEN no function has a wrong Prediction, THE Brief_Builder SHALL write no `Review tonight` line.
13. THE Brief_Builder SHALL write the lines in this order: the predictions line, the planted bug line, the filed line and the `Review tonight` line.
14. THE Brief_Builder SHALL write no score words such as `Ready` and no percentages.
15. WHEN the Brief_Facts hold 8 Predictions with 6 right, an exposed planted bug, one Filed_Bug for `topScores` with the Test_File written and wrong Predictions on `smart` and `topScores` with `smart` first, THE Brief_Builder SHALL write `6 of 8 predictions right.`, `1 planted bug found.`, `1 bug filed from your answer (topScores, test added).` and `Review tonight: smart and topScores.`

### Requirement 14: Link every line to its proof

**User Story:** As a student, I want each brief line to open the run that proves it, so that I can check every claim with one click.

#### Acceptance Criteria

1. WHEN a brief line names one or more functions, THE Brief_Screen SHALL make each function name its own link.
2. WHEN a brief line names no function, THE Brief_Screen SHALL make the whole line one link.
3. THE Brief_Builder SHALL give the predictions line the link target of the first wrong Prediction's function and input.
4. WHEN no Prediction is wrong, THE Brief_Builder SHALL give the predictions line the link target of the first Prediction's function and input.
5. THE Brief_Builder SHALL give the planted bug line the link target of the Planted_Bug_Screen.
6. THE Brief_Builder SHALL give each function name in the filed line and in the `Review tonight` line the link target of that function's first wrong Prediction's input.
7. WHEN a function named in the filed line has no wrong Prediction, THE Brief_Builder SHALL give that name the link target of that function's first input.
8. WHEN the line `No predictions yet.` shows, THE Brief_Screen SHALL show that line with no link.
9. THE Brief_Screen SHALL underline every link, so that a link never shows by color alone.
10. THE Brief_Screen SHALL allow every link from the keyboard with a visible focus ring.
11. WHEN a function named in the `Review tonight` line has no wrong Prediction, THE Brief_Builder SHALL give that name the link target of that function's first input.

### Requirement 15: Open a function with its input filled in

**User Story:** As a student, I want a brief link to open the function on the input it names, so that I land on the exact run.

#### Acceptance Criteria

1. WHEN the student activates a brief link to a function and an input, THE page SHALL open the Function_Screen for that function on that input in place of the function's first input.
2. WHEN the student activates the planted bug line AND the bug was exposed, THE page SHALL open the Planted_Bug_Screen with the Exposing_Input text in the input box.
3. WHEN the student activates the planted bug line AND the bug was not exposed, THE page SHALL open the Planted_Bug_Screen with an empty input box.
4. WHEN the Function_Screen opens on an input from a brief link, THE Function_Screen SHALL keep every other behavior of the second slice, so that the next input still comes from `nextInput(...)`.

### Requirement 16: The brief card

**User Story:** As a student presenting on a laptop, I want the brief as one card that fits any window, so that I can show it whole with no scrolling.

#### Acceptance Criteria

1. THE Brief_Card SHALL keep a 16 by 9 shape.
2. THE Brief_Card SHALL scale to fit the window, so that the whole card shows with no scrolling in every window from 1152 by 720 up to 1920 by 1080.
3. THE Brief_Card SHALL show one idea per line in large type.
4. THE Brief_Card SHALL size its type in container query units, so that the type scales with the card.
5. THE Brief_Card SHALL keep every line's type at 16 px or larger.
6. THE Brief_Card SHALL read cleanly as a 1920 by 1080 frame.
7. WHEN the container query unit size of a line's type falls below 16 px, THE Brief_Card SHALL set that line's type to 16 px in place of the container query unit size.

### Requirement 17: Save the brief in local mode

**User Story:** As a student, I want my brief saved in my repo, so that my defense result is kept with the project.

#### Acceptance Criteria

1. WHILE the page is in Local_Mode, WHEN the Brief_Screen opens, THE page SHALL send the Brief_Facts to `POST /api/defense` with the header `Content-Type: application/json` and the header `X-Ghost-Run: 1`.
2. WHILE the page is in Website_Mode, THE page SHALL send no request to `/api/defense`.
3. IF a `POST /api/defense` request fails, THEN THE Brief_Screen SHALL keep the brief on screen AND SHALL send no retry of that request.
4. THE page SHALL send no line text, no file text and no path in the body of `POST /api/defense`.
5. WHILE the page is in Local_Mode, THE page's code SHALL send `fetch` requests only to `/api/pack`, `/api/state`, `/api/flip` and `/api/defense` on the page's own origin, which extends the third slice's Requirement 16.6.
6. WHILE the page is in Local_Mode, THE page SHALL load its static assets, such as CSS, JavaScript, images and fonts, from the page's own origin.

### Requirement 18: Check and write the brief on the server

**User Story:** As a student, I want the server to save the brief only after the same checks as my state, so that no other site can write into my repo.

#### Acceptance Criteria

1. THE Local_Server SHALL apply to `POST /api/defense` the same Host check, `Content-Type` check, `X-Ghost-Run` check, 1 MB body limit and JSON check as `POST /api/state`, as the third slice's Requirements 6 and 7 set.
2. WHEN a valid `POST /api/defense` request arrives, THE Local_Server SHALL write the Brief_File and SHALL return 200.
3. THE Local_Server SHALL write the Brief_File as `{ "repo": <Repo_Folder_Name>, "facts": <Brief_Facts>, "lines": [<line text>, ...] }` with the lines built by the Brief_Builder from the checked Brief_Facts and the pack the Local_Server built.
4. WHEN a Brief_File already exists, THE Local_Server SHALL replace the Brief_File.
5. IF a Prediction's `roomId` names no Room with tier `"run"` in the pack, an `index` is not a position in that Room's `inputs`, a `right` or `found` or `test` field is not a boolean, `planted` names a `roomId` that is not the `roomId` of a DefenseBug in the pack or a Filed_Bug's `roomId` names no Room in the pack, THEN THE Local_Server SHALL return 400 AND SHALL write nothing.
6. THE Local_Server SHALL write only the Brief_File for a `POST /api/defense` request and SHALL write nothing else.
7. THE Local_Server SHALL apply the third slice's write checks in Requirement 8 to the Brief_File, so that a Brief_File path through a symbolic link or outside `<repo>/.ghost-run` is refused with 400 and nothing is written.
8. THE Local_Server SHALL write the Brief_File as UTF-8 text with line feed line ends and one line feed at the end.
9. THE Local_Server SHALL write no absolute path, user name or email into the Brief_File and SHALL send none in the response.
10. THE Local_Server SHALL add the Brief_File to the files the third slice's Requirement 8.1 lets it write and SHALL add `POST /api/defense` to the routes the third slice's Requirement 4.4 names.

### Requirement 19: Prove the planted bug and the brief

**User Story:** As a maintainer, I want tests for the expose check, the brief counts and the planter, so that a change that breaks them is caught.

#### Acceptance Criteria

1. THE Test_Suite SHALL include tests for the Expose_Check that cover a Copy that throws while the code returns, a code that throws while the Copy returns, two different results, two equal results and two throws.
2. THE Test_Suite SHALL include a fast-check property that the Expose_Check reports an Exposing_Input exactly when the Grader reports the two results different or exactly one side throws.
3. THE Test_Suite SHALL include tests for the Changed_Span that check `> became >=` for `if (a > b) {` and `if (a >= b) {` and check a change where one side would be empty.
4. THE Test_Suite SHALL include tests for the Brief_Builder that check the example lines in Requirement 13.15, the singular and plural forms, the absent lines and the `Review tonight` order and limit of 3.
5. THE Test_Suite SHALL include a fast-check property that for any Brief_Facts the predictions line's `<right>` equals the count of right Predictions, its `<total>` equals the count of Predictions and `<right>` is never above `<total>`.
6. THE Test_Suite SHALL include a test that the Brief_Builder's lines hold no `%` character and none of the words `Ready`, `score` and `percent`.
7. THE Test_Suite SHALL include a test that the Analyzer writes exactly 1 DefenseBug for a fixture repo that holds at least one comparison, whatever the count of comparisons in that fixture repo, and that the DefenseBug's Copy differs from the original on at least one stored input when both run in QuickJS.
8. THE Test_Suite SHALL include a test that `public/examples/buggy-1978.json` holds no DefenseBug.
9. THE Test_Suite SHALL include a test that Compare_Flip turns each of `>`, `>=`, `<` and `<=` into its flipped form at the first comparison in source order.

### Requirement 20: Prove the defense endpoint

**User Story:** As a maintainer, I want tests that start the server and attack the defense endpoint, so that its checks stay in place.

#### Acceptance Criteria

1. THE Test_Suite SHALL start the Local_Server on port 0 for the `/api/defense` tests and SHALL never start the Local_Server on port 4317.
2. THE Test_Suite SHALL run the `/api/defense` tests against an Analyzed_Repo in a temp folder made with `fs.mkdtemp` under `os.tmpdir()` and SHALL delete that folder when the tests end.
3. THE Test_Suite SHALL include a test that a `POST /api/defense` whose `Host` is not an Own_Host gets 403 and writes nothing.
4. THE Test_Suite SHALL include a test that a `POST /api/defense` without the header `X-Ghost-Run: 1` gets 403 and writes nothing.
5. THE Test_Suite SHALL include a test that a `POST /api/defense` whose `Content-Type` is not `application/json` gets 403 and writes nothing.
6. THE Test_Suite SHALL include a test that a valid `POST /api/defense` writes the Brief_File with the lines from the Brief_Builder and writes no other file.
7. THE Test_Suite SHALL include a test that a `POST /api/defense` whose Brief_Facts name a room that is not in the pack gets 400 and writes nothing.
8. THE Test_Suite SHALL include a test that a `POST /api/defense` whose Brief_File path is a symbolic link gets 400 and writes nothing.

### Requirement 21: The tokens (Part B, first task)

**User Story:** As a maintainer, I want every color, shadow, radius and font set once, so that the launch look is one set of values and no raw color hides in the CSS.

#### Acceptance Criteria

1. THE file `src/index.css` SHALL hold one Token_Block that sets every color, shadow, radius and font from quality.md as a CSS custom property.
2. THE CSS files under `src/` SHALL use the Token_Block's custom properties for every color, shadow, radius and font.
3. THE Token_Block SHALL map the old colors to the new tokens: the background `#0e1014` to the background `#000000`, the panel `#171a21` to the panel `#1c1c1e`, the raised `#1f2430` to the raised `#2c2c2e`, the text `#e8e6e3` to the text `#f5f5f7`, the muted `#9aa0a6` to the muted `#8e8e93` for labels and line numbers or to the soft `#a1a1a6` for second lines and the accent `#8ab4f8` to the glow `#ffffff`.
4. THE Token_Block SHALL set every alpha step quality.md uses as its own custom property, such as white at 8, 12, 20, 28, 32, 35, 55 and 70 percent and black at 72 percent.
5. THE Token_Block SHALL hold the line `#2c2c2e`, the strong line `#48484a`, the right `#4fa3ff`, the wrong `#f5a524` and the 1978 green `#8be78b` on `#0b0f0b` with the 1978 green's alpha steps.
6. WHERE a screen shows The_1978_Room, THE 1978 skin SHALL point the usual tokens at the 1978 green tokens with `var()`.
7. THE Color_Test SHALL read every `.css` file under `src/` with `node:fs` and SHALL never use a `?raw` import.
8. IF `src/index.css` has no `:root` block, THEN THE Color_Test SHALL fail.
9. IF text outside the Token_Block in any `.css` file under `src/` holds a `#` hex color or an `rgb(`, `rgba(`, `hsl(` or `hsla(` call, THEN THE Color_Test SHALL fail.
10. THE tokens task SHALL change how screens look and SHALL change no behavior, no class name and no words on screen.

### Requirement 22: The ghost mark (Part B)

**User Story:** As a student, I want one ghost character everywhere, so that Ghost Run looks like one product.

#### Acceptance Criteria

1. THE Ghost_Mark SHALL draw the SVG in Requirement 22.11 inline with React's attribute names, such as `strokeWidth`, `strokeLinecap` and `strokeOpacity`.
2. THE Ghost_Mark SHALL take a `size` prop that sets the width and the height in px.
3. THE Ghost_Mark SHALL take a `trail` prop and SHALL leave out the first `g` element, the trail, when `trail` is false.
4. THE Ghost_Mark SHALL set `aria-hidden="true"` and `focusable="false"` on its `svg` element.
5. THE Ghost_Mark SHALL carry the mark's glow from quality.md: a drop-shadow of 0 0 6px at 55 percent white, then 0 0 20px at 20 percent white, through the Token_Block's custom properties.
6. THE Glyph SHALL keep its file `src/player/glyph.tsx` and its `label` and `size` props AND SHALL draw the Ghost_Mark wherever the glyph shows.
7. THE Glyph SHALL take a new `trail` prop AND SHALL drop the trail unless `trail` is set.
8. THE Mirror's label and the "Ghost beaten" banner SHALL be the only places that set the Glyph's `trail` prop.
9. WHERE the Glyph has a `label`, THE Glyph SHALL put the label words, such as `matches your answer`, in a Visually_Hidden_Span beside the Ghost_Mark.
10. THE file `src/player/glyph.test.tsx` SHALL replace its stroke test, its favicon test and its label test with tests for the new mark.
11. THE Ghost_Mark SHALL draw exactly this SVG, with the first `g` as the trail:

```svg
<svg viewBox="0 0 64 64" aria-hidden="true" focusable="false">
  <g stroke="currentColor" stroke-width="3.2" stroke-linecap="round"><path d="M3 27h7"/><path d="M1.5 35h8" stroke-opacity=".7"/><path d="M4 43h5" stroke-opacity=".45"/></g>
  <g transform="translate(4 0) rotate(12 32 40)">
    <path fill="currentColor" d="M13 29A19 19 0 0 1 51 29L51 48C51 52.5 48.5 55.5 44.7 55.5C41.5 55.5 39.3 53.5 38.3 50.5C37.3 53.5 35.2 55.5 32 55.5C28.8 55.5 26.7 53.5 25.7 50.5C24.7 53.5 22.5 55.5 19.3 55.5C15.5 55.5 13 52.5 13 48Z"/>
    <ellipse cx="28.2" cy="31" rx="3.7" ry="5.4" fill="#000"/><ellipse cx="40.6" cy="31" rx="3.7" ry="5.4" fill="#000"/>
    <circle cx="29.4" cy="28.7" r="1.3" fill="#fff"/><circle cx="41.8" cy="28.7" r="1.3" fill="#fff"/>
    <path d="M31.6 39.4q2.9 2.5 5.8 0" stroke="#000" stroke-width="1.9" stroke-linecap="round" fill="none"/>
  </g>
</svg>
```

### Requirement 23: The favicon and the title (Part B)

**User Story:** As a student, I want the browser tab to show the ghost and the name, so that I can find Ghost Run among my tabs.

#### Acceptance Criteria

1. THE file `public/favicon.svg` SHALL be exactly this file:

```svg
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="14" fill="#000"/><g transform="translate(32 32.5) scale(0.92) translate(-32.3 -34.2) rotate(12 32 40)"><path fill="#fff" d="M13 29A19 19 0 0 1 51 29L51 48C51 52.5 48.5 55.5 44.7 55.5C41.5 55.5 39.3 53.5 38.3 50.5C37.3 53.5 35.2 55.5 32 55.5C28.8 55.5 26.7 53.5 25.7 50.5C24.7 53.5 22.5 55.5 19.3 55.5C15.5 55.5 13 52.5 13 48Z"/><ellipse cx="28.2" cy="31" rx="3.9" ry="5.6" fill="#000"/><ellipse cx="40.6" cy="31" rx="3.9" ry="5.6" fill="#000"/><path d="M31.6 39.6q2.9 2.5 5.8 0" stroke="#000" stroke-width="2.1" stroke-linecap="round" fill="none"/></g></svg>
```

2. THE file `index.html` SHALL set the title to `Ghost Run`.
3. THE file `index.html` SHALL hold `<meta name="theme-color" content="#000000">`.

### Requirement 24: The function list frame (Part B)

**User Story:** As a student, I want the function list to open with a large title and tidy panels, so that the first screen looks like a finished app.

#### Acceptance Criteria

1. THE function list screen SHALL open with the Large_Title: the Ghost_Mark at 48 px and `Ghost Run` at 48 px.
2. THE function list screen SHALL show its buttons as Pills on the right of the Large_Title, with the main action as the Filled_Pill.
3. THE function list screen SHALL show each group of functions as one rounded panel of rows with hairlines between the rows.
4. THE function list screen SHALL show in each row the function's name in the code font and the file in the muted color.
5. THE function list screen SHALL show a chevron on each row that opens a function.
6. THE function list screen SHALL show no Top_Bar.

### Requirement 25: The top bar (Part B)

**User Story:** As a student, I want a top bar on every other screen that takes me back to the list, so that I always know where I am and how to go back.

#### Acceptance Criteria

1. THE page SHALL show the Top_Bar on every screen except the function list screen.
2. THE Top_Bar SHALL be 48 px tall, black at 72 percent with a 20 px backdrop blur and a 1 px line of white at 8 percent under it, as quality.md sets.
3. THE Top_Bar SHALL show on its left the Ghost_Mark at 22 px without its trail and `Ghost Run` from `APP_NAME` in `src/player/copy.ts`, together as one link 44 px tall.
4. WHEN the student activates the Top_Bar's link, THE page SHALL show the function list screen of the loaded pack.
5. WHILE the page is in Local_Mode, THE Top_Bar SHALL show `Your repo: <folder name>` after the link, as the third slice shows it.
6. THE Top_Bar's link SHALL be the only new action Part B adds.

### Requirement 26: The screens in the launch look (Part B)

**User Story:** As a student, I want every screen built so far in the launch look, so that the whole app looks finished and calm.

#### Acceptance Criteria

1. THE function list screen, the Function_Screen, the Mirror, "Beat your ghost", "Ghost beaten", The_1978_Room, the Flip, the Ghost_Answer_Screen, the Write_Preview, the Copy_Box, the Planted_Bug_Screen and the Brief_Screen SHALL follow the Launch_Look in quality.md.
2. THE screens SHALL draw panels and cards on the panel color with 20 px corners and a 1 px border in the line color.
3. THE screens SHALL draw every button as a Pill.
4. EACH screen SHALL show at most one Filled_Pill at a time, as quality.md sets: Check until the answer is checked, then Next, `Expose the planted bug`, `Write the failing test` or `Show the failing test` and `The code's answer` when it stands alone.
5. WHILE the two choices under `Which one did you mean?` show, THE Flip SHALL draw both as equal Clear_Pills, so that neither looks like the right one.
6. THE Mirror, the band, the badge and "Ghost beaten" SHALL follow quality.md's race look.
7. THE Function_Screen SHALL draw the right half of the row as one panel that holds the results, the rule card, "Beat your ghost" or "Ghost beaten" and the question.
8. THE Planted_Bug_Screen SHALL show the Copy's code in a code panel with no band until the bug is exposed.
9. THE Flip's question and the Ghost_Answer_Screen's heading SHALL show at 28 px.
10. THE Brief_Card SHALL be a 16 by 9 card in the panel color with the Ghost_Mark and `Brief` at the top, then one line per idea in large type with a chevron, sized in container query units so that the card scales with the window and no line falls below 16 px.
11. THE screens SHALL use only the tokens in the Token_Block.

### Requirement 27: The 1978 room in the launch look (Part B)

**User Story:** As a demo host, I want the 1978 room's terminal skin over its code and card, so that the homage reads at a glance.

#### Acceptance Criteria

1. WHERE a screen shows The_1978_Room, THE 1978 skin SHALL cover the room's code and the room's card.
2. THE 1978 skin SHALL draw green text `#8be78b` on `#0b0f0b` in the monospace font with a soft green glow of text-shadow 0 0 8px at 35 percent of that green.
3. THE 1978 skin SHALL draw faint scan lines.
4. THE 1978 skin SHALL draw the band, the glows and the Ghost_Mark in that green in place of white.
5. THE 1978 skin SHALL draw its line numbers in that green at 70 percent.
6. THE 1978 skin SHALL keep every other part on the usual tokens.

### Requirement 28: Motion and focus (Part B)

**User Story:** As a student, I want calm motion and clear focus, so that the app feels alive without distracting me and works from the keyboard.

#### Acceptance Criteria

1. THE page SHALL draw all motion with CSS keyframes and CSS transitions only.
2. WHEN `fit(...)` names a ghost, THE Mirror SHALL play the race in from quality.md's motion section once.
3. WHEN "Ghost beaten" shows, THE banner SHALL play one 400 ms slide while its Ghost_Mark lights up, rises and fades to a faint after-image, as quality.md sets.
4. WHEN the student starts a Screen_Swap from an event handler AND the browser has `document.startViewTransition`, THE page SHALL run the Screen_Swap as a 200 ms cross fade through `document.startViewTransition` with the state change wrapped in `flushSync`.
5. THE page SHALL start a `document.startViewTransition` only from an event handler.
6. WHEN the browser has no `document.startViewTransition`, THE page SHALL swap screens at once.
7. THE page SHALL catch the `ready` promise and the `finished` promise of every view transition, so that a skipped transition logs no error.
8. THE page SHALL use the type TypeScript 6 gives `document.startViewTransition` AND SHALL never redeclare `document.startViewTransition`.
9. THE page SHALL give no element a `view-transition-name`.
10. WHILE the operating system requests reduced motion, THE page SHALL move nothing, SHALL show every part at once in its end state AND SHALL swap screens at once without `document.startViewTransition`.
11. THE page SHALL show quality.md's focus ring on every focusable element.
12. THE page SHALL give every click target a height of at least 44 px, with an invisible 6 px of extra hit area above and below each 32 px button.

### Requirement 29: Prove the mark and the glyph (Part B)

**User Story:** As a maintainer, I want tests for the mark and the glyph, so that the character and its screen reader words stay right.

#### Acceptance Criteria

1. THE Test_Suite SHALL render the Ghost_Mark with `renderToStaticMarkup` from `react-dom/server` and SHALL use no jsdom.
2. THE Test_Suite SHALL include a test that the Ghost_Mark renders the trail when `trail` is true and renders no trail when `trail` is false.
3. THE Test_Suite SHALL include a test that the Ghost_Mark carries `aria-hidden="true"`.
4. THE Test_Suite SHALL include a test that a Glyph with a `label` puts the label words in its Visually_Hidden_Span.
5. THE Test_Suite SHALL keep the Color_Test in the tokens task of Requirement 21.

### Requirement 30: Change looks only (Part B)

**User Story:** As a maintainer, I want Part B to change how screens look and never what they do, so that every earlier test keeps passing.

#### Acceptance Criteria

1. THE Part B tasks SHALL change no file under `src/engine` and no file under `tools/`, SHALL change no server behavior and SHALL change no pack format.
2. THE Part B tasks SHALL change no words on screen except the page title and the Top_Bar's `APP_NAME` from `src/player/copy.ts`.
3. THE Part B tasks SHALL keep every class name the earlier slices and Part A use.
4. THE Part B tasks SHALL keep the markup of the Mirror's rows, the result line and the buttons unchanged, so that the tests that match them keep passing.
5. THE Part B tasks SHALL add no package.
6. THE Part B tasks SHALL keep every behavior the earlier slices and Part A define, so that the Top_Bar's link in Requirement 25.4 is the only new action.

### Requirement 31: Keep the engine pure and add no package

**User Story:** As a maintainer, I want the new engine code pure and no new package, so that the engine guard passes and nothing is installed without my say.

#### Acceptance Criteria

1. THE Expose_Check and the Brief_Builder SHALL use no DOM, no Node APIs and no network AND SHALL import only relative paths, so that `tests/engine-guard.test.ts` passes.
2. THE Defense_Planter SHALL use only Node built in modules and the packages the Ghost Run folder already lists in `package.json`.
3. IF a task needs any package that `package.json` does not list, THEN THE feature SHALL ask the user to confirm the package with its name, the reason and its size before the install.
4. IF the user declines the package or gives no answer to the confirmation in Requirement 31.3, THEN THE feature SHALL build the task with only the packages `package.json` lists.
5. IF the user declines the package or gives no answer to the confirmation in Requirement 31.3, THEN THE feature SHALL skip the part of the task that needs the unlisted package.

### Requirement 32: Keep private paths out

**User Story:** As a student, I want nothing outside my repo stored or shown, so that sharing my brief reveals nothing private.

#### Acceptance Criteria

1. THE Planted_Bug_Screen and the Brief_Screen SHALL show no absolute path, user name or email.
2. THE Planted_Bug_Screen SHALL name the function's file only by its repo relative path `Room.file`.
3. THE Brief_File SHALL hold no absolute path, user name or email.

### Requirement 33: Pass the acceptance checks

**User Story:** As a maintainer, I want the stated end to end checks to pass, so that the slice is done.

#### Acceptance Criteria

1. WHEN `npm run local -- ../crosscheck-demo` runs, THE Planted_Bug_Screen SHALL let the student expose the crosscheck-demo pack's planted bug with one input.
2. THE Brief_Card SHALL render with no scrolling at 1920 by 1080, 1440 by 800 and 1152 by 720.
3. THE page SHALL show the Launch_Look on every screen built so far: the black page, panels in the panel color, Pills and the Ghost_Mark, with the frosted Top_Bar on every screen but the function list.
4. THE browser tab SHALL show the ghost favicon and `Ghost Run`.
5. WHEN the window is 1152 by 720, THE Function_Screen SHALL show the Mirror and the buttons together with no page scrolling for `topScores` and for The_1978_Room.
6. WHILE the operating system requests reduced motion, THE page SHALL move or slide nothing.
7. THE browser console SHALL show no errors on any screen.
8. THE slice SHALL pass `npm test`, `npx --no-install tsc -b` and `npm run lint`.
9. THE shipped code SHALL contain no `TODO`.
