# Requirements Document

## Introduction

This feature is the fifth slice of Ghost Run. It builds the public website judges will open: the home page, the two example packs, the beginner helpers on the function screen ("Try a common wrong answer", "Not sure? Pick one." and the purpose line), the About panel, keyboard and motion access, the deploy file `vercel.json` with its security headers and a final debugging pass. Every page is built in the launch look from `.kiro/steering/quality.md`.

It builds on the first slice `run-and-grade`, the second slice `ghosts-and-mirror`, the third slice `local-mode-and-flip` and the fourth slice `mock-defense-and-brief` in `.kiro/specs/` and keeps their files, types and names unchanged, such as `src/engine/types.ts` with `RoomPack`, `Room`, `Ghost`, `DefenseBug` and `RuleId`, the fields `Room.inputs`, `Room.outputs`, `Room.ghosts`, `Room.planted`, `Room.startHere`, `Room.codeAnswerOnly`, `Ghost.line` and `Ghost.outputs`, `src/engine/encode.ts` with `encode` and `decode`, `src/engine/grade.ts` with `grade(expected, answer)`, `src/engine/answer.ts` with `readAnswer`, `src/engine/literal.ts` with `printValue` (the Value_Printer), `src/engine/fit.ts` with `fit`, `nextInput` and `Attempt`, `src/engine/rules.ts` with `RULE_CARDS` and `ROOM_1978_CARD`, `src/player/showValue.ts` with `showValue`, `src/player/pack.ts` with `packValue`, `loadPack` and `loadLocalPack`, `src/player/local.ts` with `modeOf`, `src/player/runner.ts` with `Runner`, `src/player/FunctionList.tsx` with `FunctionList` and `HomeScreen`, `src/player/FunctionScreen.tsx`, `src/player/Mirror.tsx`, `src/player/GhostMark.tsx`, `src/player/copy.ts` with `APP_NAME`, `tools/analyze.ts` with `analyze(repoPath, outPath)`, `tools/pack.ts` with `assertNoPrivatePaths` and `tools/local.ts`. The room pack contract in structure.md stays the same. No field is added to or removed from `RoomPack`, `Room`, `Ghost` or `DefenseBug`.

The slice has five parts:

- Part A, words and example data: the marketing words and purpose lines in `src/player/copy.ts`, the CrossCheck inputs file, `npm run build:examples` and the committed pack `public/examples/crosscheck.json`.
- Part B, the website pages: which screen opens, the Home_Page with its Replay, its button and its Example_Cards, the Start_Here_List on the function list and the About_Panel.
- Part C, the beginner helpers on the Function_Screen: the Common_Answer_Button, the Guess_Line, the Pick_One_Button with its Choices and the Purpose_Line.
- Part D, access and deploy: keyboard, focus, motion, screen readers, no sound, grading offline, `vercel.json` and the same headers in `npm run preview`.
- Part E, the final debugging pass: the last tasks, which add no behavior and no package.

Out of scope for this slice: the MCP server, hooks, the ledger, any server code on the website, any new package and any change to the function under test.

### Build order for the tasks phase

The tasks phase must follow this order, which the user set:

1. Parts A to D come first, in the order of the user's request: the Home_Page (Requirements 1 and 6 to 11), the examples and Start here (Requirements 2 to 5 and 13), the Common_Answer_Button (Requirement 14), the Guess_Line and the Choices (Requirements 15 to 19), the Purpose_Line (Requirement 20), the About_Panel (Requirement 12), access (Requirements 21 to 23), no sound (Requirement 24), then `vercel.json` and the preview headers (Requirements 26 and 27).
2. Part E, the final debugging pass (Requirements 30 to 38), is the last group of tasks, after everything in step 1 works. Its tasks run in the user's order: the W7 and W8 findings first (Requirement 31), then the end to end flows, the video paths, the fit, keyboard and motion, the console, the user's check in `npm run preview` (Requirement 37) and the final commands last (Requirement 38).
3. Requirement 31.1 and Requirement 37.1 each stop the task for the user's answer. Neither task may be marked done before the user answers.

### Assumptions

The request leaves these details open. Each is settled here in a way that fits the earlier specs and the code. Items marked **(settled)** were confirmed by the user. No item waits for the user's word.

1. **This slice is built after the fourth slice.** The fourth slice exists as a spec. This spec uses the names it gives, such as the Ghost_Mark, the Top_Bar, the Large_Title, the Planted_Bug_Screen, the Brief_Screen, `Expose the planted bug` and `Brief`.
2. **What "no ?pack=" means (settled).** In Website_Mode an address with no `pack` value, or an empty one, shows the Home_Page. This replaces the first slice's Requirement 14.2, which loaded the Hand_Written_Pack `smart` when no `pack` value was given. `/?pack=smart` still loads `smart`. A `pack` value that cannot be loaded still shows the first slice's `Could not load` message.
3. **Where the Replay's data comes from.** The Replay is the real Mirror drawn read only from the `topScores` Room in `public/examples/crosscheck.json` and its `sort-numeric` Ghost, at the input `[[10, 9, 2]]`. Its two results come from `Room.outputs` and `Ghost.outputs`, which QuickJS produced when the pack was built. So nothing on the Replay is made up and the Replay needs no Sandbox run.
4. **What the example card lines say (settled).** The request gives each card's line in brackets. The card lines are `BUGGY's subtraction ghosts` and `An app I built in October, used as an example repo`.
5. **The Start here order (settled).** `Room.startHere` is a boolean, so the pack cannot say in what order the Start here functions come. The Examples_Builder writes the Start here Rooms first in the order of `startHere` in `examples/inputs/crosscheck-demo.json`, then `topScores`. The Start_Here_List shows Start here functions in pack order, so CrossCheck lists `partySize` then `clock`.
6. **Start here and the other groups.** The Start_Here_List is the first group on the function list. A function in it is left out of the groups below it, so no function shows twice. The Start_Here_List shows wherever the pack has a Room with `startHere` set to `true`, in both modes.
7. **The CrossCheck pack's planted bug (settled).** The final debugging pass runs the mock defense on the website. The fourth slice's Defense_Planter skips planted functions. `partySize` and `topScores` are planted. So the Examples_Builder keeps only the chosen Rooms before the Defense_Planter runs, which leaves `clock` for the planted bug: its first comparison `h < 12` flips to `h <= 12` and differs at the input `[720]`. The pack then holds one Usable_Defense_Bug for a Room it contains.
8. **Which functions are example functions (settled).** "Try a common wrong answer" shows on Example_Functions: functions of a pack loaded from `/examples/<name>.json` in Website_Mode. The Guess_Line and the Choices work the same in both modes, as the request says for the Choices. The Purpose_Line shows wherever `PURPOSE` holds the Room's id, which in Local_Mode happens only on the crosscheck-demo repo.
9. **"Labeled as exactly that".** The button's words say what it fills in: `Try a common wrong answer`. It fills the box and checks nothing. The student presses Check, as the acceptance check says.
10. **When the helpers stop (settled).** The Common_Answer_Button, like the Pick_One_Button, shows only while an input waits for an answer and only before a ghost is named on the function. Once a ghost is named the Mirror takes over and "Beat your ghost" asks for the code's answers, where a wrong answer button would get in the way.
11. **How long the Choices stay open.** Once opened, the Choices stay open for the rest of that function until the Function_Screen opens another function. Opening a function starts with the Choices closed.
12. **The text the box gets.** A Choice and the Common_Answer_Button put the Value_Printer's text of the value in the answer box, so that the Answer_Reader reads back a value the Grader reports equal. A value the Value_Printer cannot print (a value that holds a function) gives no Choice and no Common_Answer_Button.
13. **Choice order.** "Plain string order" compares the Choices' shown text by UTF-16 code units, the order of JavaScript's default `sort()`. The rotation by the input's position wraps around the list. With the real pack data this gives exactly the acceptance orders: `[10, 9, 2]` then `[9, 2, 10]` for `topScores` at position 0, `115` then `125` for `subtract(143, 28)` at position 0 and `409`, `399` then `401` for `subtract(400, 1)` at position 2 (sorted `399`, `401`, `409`, rotated left by 2).
14. **Focus after a Choice (settled).** A picked Choice checks at once and the Choices for that input go away. Focus then moves to the answer box, so that Enter moves to the next input as the second slice sets.
15. **J and K (settled).** J opens the next function and K the previous one in Function_Order, on the Function_Screen only. They act only when focus is not in a text box and no modifier key is held. They do not wrap at either end.
16. **Where About shows (settled).** quality.md puts About on the right of the Home_Page's Top_Bar. About shows there only. The fourth slice's Top_Bar on the other screens keeps its one link.
17. **Where the Top_Bar link goes (settled).** quality.md says the mark and `Ghost Run` in the Top_Bar and in the Large_Title open the Home_Page on the website. So in Website_Mode both open the Home_Page. In Local_Mode the Top_Bar link keeps the fourth slice's Requirement 25.4 and opens the function list.
18. **The About words (settled).** The user gave the About panel's four steps and its two lines on what is real and what is planted. Requirement 12 holds them verbatim.
19. **The repo link (settled).** `REPO_URL` in `src/player/copy.ts` is `https://github.com/anandindukuri-hub/ghost-run`. The link reads `See the code`.
20. **The W7 and W8 findings (settled).** W7 and W8 are the user's own checks of the mock-defense-and-brief build: W7 is a browser check at phone and laptop widths and W8 is a demo path audit. They are not waves of this spec's task run. This spec does not hold their findings, so the first debugging task asks the user for them.

## Glossary

- **Web_App**: the React app in `src/App.tsx` and `src/player/`, served by `npm run dev`, `npm run preview`, the Local_Server and the website.
- **Website**: the Web_App as deployed with `vercel.json`: the files of `dist/` served as plain files with no server code.
- **Home_Page**: the screen the Web_App shows in Website_Mode when the address has no `pack` value, laid out as "The home page (launch layout)" in quality.md.
- **First_Screen**: the part of the Home_Page from the top down to the line under `Race this ghost yourself`.
- **Replay**: the read only Mirror on the Home_Page that replays a student's race on `topScores`.
- **Race_Button**: the Home_Page's one Filled_Pill `Race this ghost yourself`.
- **Example_Card**: one of the two cards on the Home_Page, each one link to an example pack.
- **CrossCheck_Pack**: the committed room pack `public/examples/crosscheck.json`.
- **Pack_1978**: the hand written room pack `public/examples/buggy-1978.json` from the second slice.
- **Examples_Builder**: the script `npm run build:examples` that analyzes `../crosscheck-demo` into the CrossCheck_Pack.
- **Inputs_File**: the file `examples/inputs/crosscheck-demo.json`.
- **Start_Here_List**: the group headed `Start here` at the top of the function list screen that lists the functions whose Room has `startHere` set to `true`.
- **Function_Order**: the order in which run functions first appear on the function list screen: the Start_Here_List, then the groups below it.
- **Example_Function**: a function of a pack the Web_App loaded from `/examples/<name>.json` in Website_Mode.
- **Waiting_Input**: the input the Function_Screen shows when the student has not yet answered it.
- **Input_Position**: the index of an input in `Room.inputs`, counted from 0.
- **Named_Ghost_State**: the state of a function on the Function_Screen after `fit(...)` has named a ghost on it in the current page load.
- **Common_Answer_Button**: the Clear_Pill `Try a common wrong answer` on the Function_Screen.
- **Common_Answer**: the result of the Room's first Ghost at the Waiting_Input, read from that Ghost's `Ghost.outputs`.
- **Guess_Line**: the line `Take a guess. Even a wrong guess helps you learn.` under the question on the Function_Screen.
- **Help_Row**: the row under the answer box row on the Function_Screen that holds the Pick_One_Button, the Common_Answer_Button or the Choices.
- **Pick_One_Button**: the Clear_Pill `Not sure? Pick one.` in the Help_Row.
- **Choice**: one value offered as a Clear_Pill in the Help_Row once the Pick_One_Button was pressed.
- **Choice_Builder**: the pure module that builds the Choices for one input from the Room and the Input_Position.
- **Printable**: a decoded value the Value_Printer can print, which is any value that holds no function.
- **Purpose_Line**: the muted sentence from `PURPOSE` in `src/player/copy.ts` on the Function_Screen's name row after the file.
- **About_Panel**: the panel that `About` on the Home_Page's Top_Bar opens.
- **Security_Headers**: the three headers `Content-Security-Policy`, `X-Content-Type-Options` and `Referrer-Policy` with the values in Requirement 26.
- **Preview_Server**: the server `npm run preview` starts from `dist/`.
- **Debug_Pass**: the final debugging tasks in Part E.
- **Fit_Windows**: the windows 1152 by 720, 1440 by 800 and 1920 by 1080.
- **Video_Paths**: the demo paths of the video shots in Requirement 33.
- **Sandbox**, **Grader**, **Encoder**, **Answer_Reader**, **Sandbox_Worker**, **Function_List**, **Function_Screen**, **Test_Suite**, **Hand_Written_Pack**, **Invisible character**: as defined in the first slice.
- **Fitter**, **Mirror**, **Flip**, **Ghost_Throw**, **Changed line**, **Rule_Cards**, **The_1978_Room**, **Answers_Table**, **Rerun_Test**: as defined in the second slice.
- **Local_Server**, **Local_Mode**, **Website_Mode**, **Ghost_Answer_Screen**, **Write_Preview**, **Copy_Box**, **Value_Printer**: as defined in the third slice.
- **Defense_Planter**, **Usable_Defense_Bug**, **Planted_Bug_Screen**, **Brief_Screen**, **Brief_Card**, **Launch_Look**, **Token_Block**, **Ghost_Mark**, **Top_Bar**, **Large_Title**, **Pill**, **Filled_Pill**, **Clear_Pill**, **Screen_Swap**: as defined in the fourth slice.
- **Room pack**, **Room**, **Ghost**, **DefenseBug**, **Argument list literal**, **Tagged encoding**: as defined in structure.md and the earlier specs.

## Requirements

### Requirement 1: The marketing words and purpose lines

**User Story:** As a builder, I want every marketing word and purpose line in one file, so that I can change the words without touching the screens.

#### Acceptance Criteria

1. THE file `src/player/copy.ts` SHALL export `APP_NAME`, `HEADLINE`, `TAGLINE`, `ONE_LINE` and `PURPOSE`.
2. THE file `src/player/copy.ts` SHALL set `HEADLINE` to `Ghost Run`.
3. THE file `src/player/copy.ts` SHALL set `TAGLINE` to the empty string.
4. THE file `src/player/copy.ts` SHALL set `ONE_LINE` to `Ghost Run runs your wrong idea beside your real code. When your wrong idea is what you meant, it files the bug.`
5. THE file `src/player/copy.ts` SHALL set `PURPOSE` to a map from a room id to one plain sentence.
6. THE `PURPOSE` map SHALL map `src/lib/leaderboard.ts#topScores` to `Meant to put the highest score first on the leaderboard.`
7. THE `PURPOSE` map SHALL map `src/lib/booking.ts#partySize` to `Meant to count the guests: adults plus kids.`
8. THE `PURPOSE` map SHALL map `src/components/new/hours.ts#clock` to `Writes a restaurant's hours as clock times, like 12:30 PM.`
9. THE `PURPOSE` map SHALL map `subtract.js#subtract` to `Subtracts the second number from the first, column by column.`
10. THE `PURPOSE` map SHALL hold for each function a sentence that stays true of the function's code.
11. WHERE a function is planted, THE `PURPOSE` map SHALL hold for that function a sentence that says what the function was meant to do.
12. THE Web_App SHALL take the Home_Page's headline, tagline, one line and purpose lines only from `src/player/copy.ts`.
13. THE file `src/player/copy.ts` SHALL export `REPO_URL` set to `https://github.com/anandindukuri-hub/ghost-run`.

### Requirement 2: The CrossCheck inputs file

**User Story:** As a demo host, I want the CrossCheck inputs file to name both Start here functions with prepared inputs, so that the example opens on functions that show a ghost.

#### Acceptance Criteria

1. THE Inputs_File SHALL list `"startHere"` as `["src/lib/booking.ts#partySize", "src/components/new/hours.ts#clock"]`, with `src/components/new/hours.ts#clock` added after partySize.
2. THE Inputs_File SHALL map `src/components/new/hours.ts#clock` to the inputs `"[750]"`, `"[30]"`, `"[720]"` and `"[45]"` in that order.
3. THE Inputs_File SHALL keep every other entry as it is: `src/components/kit/typo.ts#smart` with `"[\"wait...\"]"` and `"[\"it's here\"]"`, `src/lib/leaderboard.ts#topScores` with `"[[10, 9, 2]]"` and `"[[100, 25, 3]]"` and `src/lib/booking.ts#partySize` with `"[\"2\", \"1\"]"`, `"[\"4\", \"0\"]"`, `"[\"1\", \"3\"]"` and `"[\"10\", \"2\"]"`.

### Requirement 3: Build the CrossCheck example pack

**User Story:** As a demo host, I want one command that builds the CrossCheck example pack, so that the website ships a pack I can rebuild and commit.

#### Acceptance Criteria

1. THE file `package.json` SHALL define the script `build:examples`.
2. WHEN `npm run build:examples` runs, THE Examples_Builder SHALL analyze `../crosscheck-demo` with the Analyzer and SHALL write the result to `public/examples/crosscheck.json`.
3. THE Examples_Builder SHALL write `RoomPack.repo` as `crosscheck-demo`, the analyzed repo's folder name.
4. THE Examples_Builder SHALL keep in the CrossCheck_Pack only the Rooms listed in `startHere` in the Inputs_File and the Room `src/lib/leaderboard.ts#topScores`.
5. THE Examples_Builder SHALL write the Start here Rooms first, in the order of `startHere` in the Inputs_File, then the `topScores` Room.
6. THE Examples_Builder SHALL leave `public/examples/buggy-1978.json` unchanged.
7. THE Examples_Builder SHALL pass the whole CrossCheck_Pack through `assertNoPrivatePaths` before writing it.
8. THE CrossCheck_Pack SHALL sit outside the git ignore rule `public/examples/local-*.json`, so that the user can commit it.
9. IF `../crosscheck-demo` is missing or is not a folder, THEN THE Examples_Builder SHALL print the reason, SHALL write no file and SHALL exit with code 1.
10. IF a function named in `startHere` or the `topScores` function is not found in `../crosscheck-demo`, THEN THE Examples_Builder SHALL print the missing room id, SHALL write no file and SHALL exit with code 1.
11. THE script `npm run build` SHALL run no Analyzer and no Examples_Builder.

### Requirement 4: Every Start here function shows a ghost

**User Story:** As a judge, I want every Start here function to lead to a ghost on its prepared inputs, so that the first function I try shows the product.

#### Acceptance Criteria

1. THE CrossCheck_Pack SHALL mark `src/lib/booking.ts#partySize` and `src/components/new/hours.ts#clock` with `startHere` set to `true`.
2. THE CrossCheck_Pack SHALL give each Start here Room its prepared inputs from the Inputs_File as the first entries of `Room.inputs`, in file order.
3. THE CrossCheck_Pack SHALL give each Start here Room at least one Ghost whose result in `Ghost.outputs` the Grader reports different from the result in `Room.outputs` on at least 2 of that Room's prepared inputs.
4. THE Pack_1978 SHALL keep `subtract` as its Start here Room with the four inputs and the two ghosts the second slice sets.
5. THE Test_Suite SHALL include a test that checks Requirement 4.3 on every Start here Room of the CrossCheck_Pack and of the Pack_1978.
6. THE Rerun_Test SHALL rerun the CrossCheck_Pack inside QuickJS with every other pack in `public/examples` except `local-*.json`.

### Requirement 5: The CrossCheck pack's planted bug

**User Story:** As a judge, I want the CrossCheck example to carry a planted bug, so that the mock defense works on the website.

#### Acceptance Criteria

1. THE Examples_Builder SHALL run the Defense_Planter on the Rooms the CrossCheck_Pack keeps under Requirement 3.4.
2. THE CrossCheck_Pack SHALL hold exactly one Usable_Defense_Bug whose `roomId` names a Room in the CrossCheck_Pack.
3. THE Test_Suite SHALL include a test that checks Requirement 5.2 on the committed CrossCheck_Pack.

### Requirement 6: Which screen opens

**User Story:** As a judge, I want the website to open on the home page and a student's repo to open on its functions, so that each audience lands in the right place.

#### Acceptance Criteria

1. WHILE the Web_App is in Website_Mode, WHEN the address has no `pack` value or an empty `pack` value, THE Web_App SHALL show the Home_Page.
2. WHILE the Web_App is in Website_Mode, WHEN the address has a non empty `pack` value, THE Web_App SHALL load `/examples/<name>.json` as the first slice sets and SHALL show the function list screen.
3. WHILE the Web_App is in Local_Mode, THE Web_App SHALL load `/api/pack` and SHALL open on the function list screen of the student's repo, whatever the address holds.
4. WHILE the Web_App is in Local_Mode, THE Web_App SHALL show no Home_Page.
5. WHILE the Web_App is in Website_Mode, WHEN the student activates the Top_Bar's link or the Large_Title, THE Web_App SHALL show the Home_Page.
6. WHILE the Web_App is in Local_Mode, WHEN the student activates the Top_Bar's link, THE Web_App SHALL show the function list screen of the loaded pack, as the fourth slice sets.

### Requirement 7: The home page's first screen

**User Story:** As a judge, I want the home page to say what Ghost Run is and show it working at once, so that I understand it before I scroll.

#### Acceptance Criteria

1. THE First_Screen SHALL show, top to bottom: the Ghost_Mark at 80 px with its trail, `HEADLINE` as the title, `ONE_LINE` at 28 px in the soft color, the Replay's caption at 16 px in the muted color, the Replay, the Race_Button and the Race_Button's line at 14 px in the muted color.
2. THE First_Screen SHALL draw the title at 80 px (56 px under 900 px wide), weight 600, letter spacing -0.03em, line height 1.05, with text-shadow 0 0 40px of white at 22 percent.
3. WHERE `TAGLINE` is not empty, THE First_Screen SHALL show `TAGLINE` under the title at 28 px in the text color AND SHALL show `ONE_LINE` at 20 px.
4. WHERE `TAGLINE` is empty, THE First_Screen SHALL render no element for the tagline.
5. THE First_Screen SHALL show the Replay's caption `A student said topScores([10, 9, 2]) returns [10, 9, 2]. Their wrong idea runs on the right.`
6. THE Home_Page SHALL draw the Replay on a panel with a blurred radial gradient of white at 16 percent under it and a second radial light of white at 9 percent behind the top of the First_Screen.
7. WHEN the window is 1152 by 720, THE First_Screen SHALL show all of its parts with no page scrolling.
8. THE Home_Page SHALL show the Top_Bar with the Ghost_Mark and `Ghost Run` on the left and `About` on the right.

### Requirement 8: The replay

**User Story:** As a judge, I want a real mirror replaying a student's race, so that I see the ghost without typing anything.

#### Acceptance Criteria

1. THE Replay SHALL draw the Mirror for the `topScores` Room of the CrossCheck_Pack with its `sort-numeric` Ghost at the input `[[10, 9, 2]]`.
2. THE Replay SHALL show the label `The code` on the real panel and `Your ghost` with the badge `Split at line 3` on the ghost panel.
3. THE Replay SHALL light the Changed line `return scores.sort().reverse();` as one band across both panels.
4. THE Replay SHALL show under each panel that side's result: `[9, 2, 10]` under `The code` from `Room.outputs` and `[10, 9, 2]` under `Your ghost` from `Ghost.outputs`, each shown with `showValue`.
5. WHEN the Home_Page opens, THE Replay SHALL play the Mirror's race in from quality.md once.
6. THE Replay SHALL hold no answer box and no button.
7. THE Replay SHALL give each side room for at least 50 characters at 1152 px wide.
8. IF the CrossCheck_Pack cannot be loaded, THEN THE Home_Page SHALL show the first slice's message `Could not load "crosscheck". Check the name in the address.` in the Replay's place and SHALL show the rest of the Home_Page.

### Requirement 9: Race this ghost yourself

**User Story:** As a judge, I want one button that puts me on the function from the replay, so that I can make the same mistake myself.

#### Acceptance Criteria

1. THE Home_Page SHALL show the Race_Button `Race this ghost yourself` right under the Replay as the page's one Filled_Pill.
2. THE Home_Page SHALL show the line `Make the same mistake twice and your ghost appears.` under the Race_Button.
3. WHEN the student presses the Race_Button, THE Web_App SHALL open the Function_Screen for `topScores` from the CrossCheck_Pack.
4. THE Race_Button SHALL work the moment it shows.

### Requirement 10: The 1978 link and the example cards

**User Story:** As a judge new to code, I want a plain way into the 1978 room and both examples, so that I can pick where to start.

#### Acceptance Criteria

1. THE Home_Page SHALL show the link `New to code? Start with the 1978 room.` at 28 px at the top of the section after the First_Screen, above the two Example_Cards.
2. WHEN the student activates `New to code? Start with the 1978 room.`, THE Web_App SHALL open the Function_Screen for `subtract` from the Pack_1978.
3. THE Home_Page SHALL show two Example_Cards side by side, in one column under 900 px wide: `The 1978 room` with the line `BUGGY's subtraction ghosts` and `CrossCheck` with the line `An app I built in October, used as an example repo`.
4. WHEN the student activates the `The 1978 room` Example_Card, THE Web_App SHALL open the function list screen of the Pack_1978.
5. WHEN the student activates the `CrossCheck` Example_Card, THE Web_App SHALL open the function list screen of the CrossCheck_Pack.
6. THE Home_Page SHALL draw each Example_Card as one link: a panel 160 px tall with 32 px padding, its name at 28 px, its line in the soft color and a round arrow on the right.
7. THE Home_Page SHALL draw the `The 1978 room` Example_Card in the 1978 room's green.
8. THE Home_Page SHALL start each section below the First_Screen 120 px lower than the part above it.

### Requirement 11: The home page's footer and motion

**User Story:** As a judge, I want the home page to end calmly and move only once, so that it feels finished and never distracts.

#### Acceptance Criteria

1. THE Home_Page SHALL end with a footer: a hairline, then the Ghost_Mark at 18 px and `Ghost Run` in the muted color.
2. WHEN the Home_Page opens, THE Home_Page SHALL float the big Ghost_Mark 6 px up and back once over 4 seconds.
3. WHEN a section below the First_Screen first scrolls into view, THE Home_Page SHALL fade that section up 16 px over 600 ms once.
4. THE Home_Page SHALL show the First_Screen without waiting for any reveal.
5. THE Home_Page SHALL be the one screen that scrolls the page, only below the First_Screen.

### Requirement 12: The About panel

**User Story:** As a judge, I want a short About panel, so that I know how Ghost Run works, what is real and where the idea comes from.

#### Acceptance Criteria

1. WHEN the student activates `About` on the Home_Page's Top_Bar, THE Web_App SHALL open the About_Panel and SHALL move focus into the About_Panel.
2. THE About_Panel SHALL show how Ghost Run works in 4 steps as numbered rows in one rounded group: `Pick a function. Ghost Run asks what it returns for one input.`, `Give your answer. Ghost Run runs the real code in a sandbox in your browser and grades it.`, `Make the same mistake twice and your ghost appears: your wrong idea as code beside the real code.` and `Say which one you meant. If it was the code's answer, beat your ghost. If it was yours, Ghost Run writes the failing test for the bug.`
3. THE About_Panel SHALL say what is real and what is planted: `Every grade comes from running the code in a sandbox. No AI model grades anything.` and `Functions marked "Planted for the demo" hold a bug put there on purpose.`
4. THE About_Panel SHALL list the rules: for each entry of `RULE_CARDS` in `src/engine/rules.ts`, in that object's order, the wrong idea and the truth.
5. THE About_Panel SHALL show `Inspired by BUGGY (Brown and Burton, 1978). Borrow without decrement is from Brown and VanLehn (1980).`
6. THE About_Panel SHALL show the link `See the code` to the address `REPO_URL` from `src/player/copy.ts`.
7. WHEN the student presses Escape or the About_Panel's `Close` button, THE Web_App SHALL close the About_Panel and SHALL return focus to `About`.
8. THE About_Panel SHALL use the panels, Pills and tokens of the Launch_Look.

### Requirement 13: The Start here list

**User Story:** As a judge, I want each example to open on the functions to try first, so that I do not have to choose from a long list.

#### Acceptance Criteria

1. WHERE the loaded pack has at least one Room with `startHere` set to `true`, THE function list screen SHALL show the Start_Here_List headed `Start here` as its first group.
2. THE Start_Here_List SHALL list the Rooms with `startHere` set to `true` in pack order.
3. THE function list screen SHALL leave each function in the Start_Here_List out of the groups below it.
4. WHEN the function list screen opens the CrossCheck_Pack, THE Start_Here_List SHALL show `partySize` then `clock`.
5. WHEN the function list screen opens the Pack_1978, THE Start_Here_List SHALL show `subtract`.
6. THE Start_Here_List SHALL draw its rows as the fourth slice draws the function list's rows.

### Requirement 14: Try a common wrong answer

**User Story:** As a judge, I want a button that fills in a typical wrong answer, so that I can meet a ghost without knowing the code.

#### Acceptance Criteria

1. WHILE the Web_App is in Website_Mode, THE Function_Screen SHALL show the Common_Answer_Button on an Example_Function only when all of these hold: the Waiting_Input exists, the function is not in Named_Ghost_State, the Room has at least one Ghost, `Room.outputs` holds a result at the Input_Position, the first Ghost's `Ghost.outputs` holds a non null result at the Input_Position, the Grader reports the Common_Answer different from the code's result and the Common_Answer is Printable.
2. THE Common_Answer_Button SHALL read `Try a common wrong answer`.
3. WHEN the student presses the Common_Answer_Button, THE Function_Screen SHALL replace the answer box's text with the Value_Printer's text of the Common_Answer and SHALL check nothing.
4. WHEN the student checks the filled answer, THE Function_Screen SHALL grade the answer in the same way as a typed answer.
5. WHEN the student has given the Common_Answer on two inputs of the function, THE Function_Screen SHALL show the Mirror for the Room's first Ghost as the second slice sets.
6. THE Function_Screen SHALL show the Common_Answer_Button in the Help_Row as a Clear_Pill.
7. WHILE the Choices are open on the function, THE Function_Screen SHALL show no Common_Answer_Button.

### Requirement 15: The guess line

**User Story:** As a student new to code, I want to be told that a wrong guess is fine, so that I answer instead of freezing.

#### Acceptance Criteria

1. WHILE the student has not answered any input of the function in the current page load, THE Function_Screen SHALL show the Guess_Line `Take a guess. Even a wrong guess helps you learn.` under the question.
2. WHEN the student has answered the first input of the function, THE Function_Screen SHALL hide the Guess_Line.
3. THE Function_Screen SHALL draw the Guess_Line at 14 px in the soft color.
4. THE Function_Screen SHALL show the Guess_Line in both Website_Mode and Local_Mode.

### Requirement 16: When "Not sure? Pick one." shows

**User Story:** As a student who has no idea, I want a short list of likely answers, so that I can still take part.

#### Acceptance Criteria

1. THE Function_Screen SHALL show the Pick_One_Button `Not sure? Pick one.` in the Help_Row only when all of these hold: the Waiting_Input exists, the function is not in Named_Ghost_State, the Choices are not open on the function and the Choice_Builder returns at least 2 Choices for the Waiting_Input.
2. WHERE the Common_Answer_Button also shows, THE Function_Screen SHALL show the Pick_One_Button beside the Common_Answer_Button in the Help_Row.
3. THE Function_Screen SHALL show the Pick_One_Button and the Choices in both Website_Mode and Local_Mode with the same rules.
4. THE Function_Screen SHALL draw the Pick_One_Button and every Choice as equal Clear_Pills, with each Choice's value in the code font, so that no Choice looks like the right one.

### Requirement 17: Build the choices

**User Story:** As a student, I want the choices to be the code's answer and the wrong ideas' answers in a fair order, so that the place of a choice never gives away the right one.

#### Acceptance Criteria

1. THE Choice_Builder SHALL take the candidate values in this order: the code's result at the Input_Position from `Room.outputs`, then each Ghost's result at the Input_Position from `Ghost.outputs` in the Room's ghost order, each decoded from the Tagged encoding.
2. THE Choice_Builder SHALL skip a Ghost whose `Ghost.outputs` holds `null` at the Input_Position.
3. THE Choice_Builder SHALL skip a candidate that the Grader reports equal to a candidate it already kept, so that each value shows once.
4. THE Choice_Builder SHALL skip a candidate that is not Printable.
5. THE Choice_Builder SHALL keep at most 4 Choices, the first 4 kept in candidate order.
6. THE Choice_Builder SHALL give each Choice the text `showValue` gives its value.
7. THE Choice_Builder SHALL sort the kept Choices by their text in plain string order, comparing UTF-16 code units.
8. THE Choice_Builder SHALL then rotate the sorted list left by the Input_Position modulo the count of Choices.
9. IF `Room.outputs` holds no result at the Input_Position, THEN THE Choice_Builder SHALL return no Choices.
10. THE Choice_Builder SHALL use no DOM, no Node APIs and no network.

### Requirement 18: Pick a choice

**User Story:** As a student, I want a picked choice to count as my answer at once, so that picking feels the same as typing.

#### Acceptance Criteria

1. WHEN the student presses the Pick_One_Button, THE Function_Screen SHALL replace the Pick_One_Button and the Common_Answer_Button in the Help_Row with the Choices for the Waiting_Input.
2. WHEN the student picks a Choice, THE Function_Screen SHALL put the Value_Printer's text of that Choice's value in the answer box and SHALL check the answer at once in the same way as a typed answer checked with Check.
3. WHEN a picked Choice has been checked, THE Function_Screen SHALL hide the Choices for that input and SHALL move focus to the answer box.
4. WHILE the Choices are open on the function, WHEN a later input of that function becomes the Waiting_Input AND the function is not in Named_Ghost_State AND the Choice_Builder returns at least 2 Choices for it, THE Function_Screen SHALL show that input's Choices in the Help_Row without another press.
5. WHILE the function is in Named_Ghost_State, THE Function_Screen SHALL show no Choices and no Pick_One_Button.
6. WHEN the Function_Screen opens a function, THE Function_Screen SHALL start that function with the Choices closed.
7. WHILE Check is disabled because the Sandbox is not ready, THE Function_Screen SHALL disable every Choice.
8. THE Function_Screen SHALL announce the result of a picked Choice to a screen reader in the same way as a typed answer's result.

### Requirement 19: Prove the choices

**User Story:** As a maintainer, I want tests that pin the choices, so that the order and the rules stay as set.

#### Acceptance Criteria

1. THE Test_Suite SHALL include a fast-check property that the Choice_Builder returns at most 4 Choices, that no two Choices are equal by the Grader and that the code's result is one of the Choices whenever the Choice_Builder returns any.
2. THE Test_Suite SHALL include a fast-check property that the Choices at Input_Position `i` equal the Choices sorted by text and rotated left by `i` modulo their count.
3. THE Test_Suite SHALL include a fast-check property that a Ghost with `null` at the Input_Position adds no Choice.
4. THE Test_Suite SHALL include a test that the Choices for `topScores` at the input `[[10, 9, 2]]` in the CrossCheck_Pack read `[10, 9, 2]` then `[9, 2, 10]`.
5. THE Test_Suite SHALL include a test that the Choices for `subtract(143, 28)` in the Pack_1978 read `115` then `125`.
6. THE Test_Suite SHALL include a test that the Choices for `subtract(400, 1)` in the Pack_1978 read `409`, `399` then `401`.
7. THE Test_Suite SHALL include a fast-check property that for every Printable value the Answer_Reader reads the Value_Printer's text of that value back as a value the Grader reports equal.

### Requirement 20: The purpose line

**User Story:** As a judge, I want one plain sentence on what an example function is for, so that I can predict it without reading every line.

#### Acceptance Criteria

1. WHERE `PURPOSE` holds the Room's id, THE Function_Screen SHALL show that sentence as the Purpose_Line on the name row after the file.
2. THE Function_Screen SHALL draw the Purpose_Line at 14 px in the muted color.
3. WHERE `PURPOSE` holds no entry for the Room's id, THE Function_Screen SHALL render no Purpose_Line element.
4. WHEN the Function_Screen shows `topScores` from the CrossCheck_Pack, THE Function_Screen SHALL show `Meant to put the highest score first on the leaderboard.` on its name row.

### Requirement 21: Keyboard access

**User Story:** As a student using a keyboard, I want every action reachable by keys, so that I never need the mouse.

#### Acceptance Criteria

1. THE Web_App SHALL allow every action on every screen from the keyboard.
2. WHEN the student presses Enter in the answer box before the input is answered, THE Function_Screen SHALL check the answer.
3. WHEN the student presses Enter in the answer box after the input is answered AND the Flip is not open, THE Function_Screen SHALL move to the next input as the second slice sets.
4. WHILE focus is not in a text box AND no modifier key is held, WHEN the student presses J on the Function_Screen, THE Web_App SHALL open the next run function in Function_Order.
5. WHILE focus is not in a text box AND no modifier key is held, WHEN the student presses K on the Function_Screen, THE Web_App SHALL open the previous run function in Function_Order.
6. WHEN the student presses J on the last run function or K on the first run function in Function_Order, THE Function_Screen SHALL stay on the current function.
7. WHILE the About_Panel is open, THE Web_App SHALL ignore J and K.

### Requirement 22: Focus, motion, screen readers and color

**User Story:** As a student with access needs, I want visible focus, calm motion, spoken results and signals that never rest on color, so that the website works for me.

#### Acceptance Criteria

1. THE Web_App SHALL show quality.md's focus ring on every focusable element of every screen, the Home_Page and the About_Panel included.
2. WHILE the operating system requests reduced motion, THE Web_App SHALL move nothing on any screen: the Home_Page's float, section fade ups and Replay race, the Mirror's race in, "Ghost beaten" and every Screen_Swap.
3. WHILE the operating system requests reduced motion, THE Web_App SHALL show every part at once in its end state.
4. WHEN a result shows, THE Web_App SHALL announce the result to a screen reader.
5. THE Web_App SHALL mark every state with a shape and a word, never with color alone.
6. THE Web_App SHALL underline every link inside a line of text, so that a link never shows by color alone.

### Requirement 23: Launch look on the new parts

**User Story:** As a judge, I want the new pages to match the rest of the app, so that the website looks like one product.

#### Acceptance Criteria

1. THE Home_Page, the Replay, the Example_Cards, the About_Panel, the Start_Here_List, the Help_Row, the Guess_Line and the Purpose_Line SHALL follow the Launch_Look in quality.md.
2. THE new parts SHALL use only the tokens in the Token_Block, so that the Color_Test passes.
3. EACH new screen SHALL show at most one Filled_Pill at a time.
4. THE new parts SHALL load nothing from outside the site: no web fonts, no outside images and no animation library.

### Requirement 24: No sound

**User Story:** As a judge in a quiet room, I want the website silent, so that it never surprises me.

#### Acceptance Criteria

1. THE Web_App SHALL play no sound on any screen.
2. THE Web_App SHALL contain no `audio` element, no `Audio` object and no Web Audio API use.

### Requirement 25: Grade with no network after load

**User Story:** As a judge on a weak connection, I want answers graded once the page has loaded, so that losing Wi-Fi does not stop the demo.

#### Acceptance Criteria

1. WHILE the network is off after the Web_App has loaded a pack, THE Function_Screen SHALL grade answers on that pack's functions.
2. THE Sandbox_Worker SHALL load QuickJS from the site's own files with no request at grading time.

### Requirement 26: The deploy file

**User Story:** As the builder, I want a deploy file with strict security headers, so that the website serves only its own code.

#### Acceptance Criteria

1. THE file `vercel.json` at the repo root SHALL be exactly:

```json
{
  "$schema": "https://openapi.vercel.sh/vercel.json",
  "outputDirectory": "dist",
  "headers": [
    {
      "source": "/(.*)",
      "headers": [
        { "key": "Content-Security-Policy", "value": "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; worker-src 'self'; img-src 'self' data:; connect-src 'self'" },
        { "key": "X-Content-Type-Options", "value": "nosniff" },
        { "key": "Referrer-Policy", "value": "no-referrer" }
      ]
    }
  ]
}
```

2. THE Website SHALL run no server code.
3. THE Test_Suite SHALL include a test that `vercel.json` holds exactly the content in Requirement 26.1.

### Requirement 27: The same headers in npm run preview

**User Story:** As the builder, I want npm run preview to send the real policy, so that I test the website as judges will get it.

#### Acceptance Criteria

1. THE file `vite.config.ts` SHALL set the Security_Headers under `preview.headers` with the same keys and values as `vercel.json`.
2. WHEN the Preview_Server serves any file, THE Preview_Server SHALL send the Security_Headers.
3. THE Test_Suite SHALL include a test that the headers under `preview.headers` in `vite.config.ts` equal the headers in `vercel.json`.
4. IF the Sandbox fails to start under the Content-Security-Policy, THEN THE feature SHALL report the exact browser console error to the user before any change to the policy.
5. IF the Sandbox fails to start under the Content-Security-Policy, THEN THE feature SHALL keep the policy in `vercel.json` and `vite.config.ts` unchanged until the user approves a change.

### Requirement 28: Same origin, no new package

**User Story:** As a maintainer, I want the website to fetch only its own files and add nothing to install, so that the security policy holds and nothing is added without my say.

#### Acceptance Criteria

1. WHILE the Web_App is in Website_Mode, THE Web_App SHALL fetch only `/examples/*.json` from its own origin.
2. THE feature SHALL add no package.
3. IF a task needs any package that `package.json` does not list, THEN THE feature SHALL ask the user to confirm the package with its name, the reason and its size before the install.
4. THE Choice_Builder and every new module under `src/engine` SHALL import only relative paths, so that `tests/engine-guard.test.ts` passes.

### Requirement 29: Keep private paths out

**User Story:** As the builder, I want nothing private in the committed pack or on the website, so that publishing reveals nothing outside the repo.

#### Acceptance Criteria

1. THE CrossCheck_Pack SHALL hold only repo relative paths and no absolute path, user name or email.
2. THE Home_Page and the About_Panel SHALL show no absolute path and no user name, home folder or email of the computer that built the site, with one allowed exception: the public GitHub address in `REPO_URL`, which holds the GitHub account name.

### Requirement 30: Final debugging pass scope

**User Story:** As the builder, I want the last tasks to fix what is broken and nothing more, so that the website ships stable.

#### Acceptance Criteria

1. THE Debug_Pass SHALL run after every requirement in Parts A to D works.
2. THE Debug_Pass SHALL add no new behavior and no new package.
3. WHEN the Debug_Pass fixes a fault, THE Debug_Pass SHALL keep every acceptance check of this spec and the four earlier specs passing.

### Requirement 31: Fix the W7 and W8 findings

**User Story:** As the builder, I want the findings from the mock-defense-and-brief build fixed first, so that known faults do not hide new ones.

#### Acceptance Criteria

1. WHEN the Debug_Pass starts, THE Debug_Pass SHALL first ask the user for the W7 and W8 findings from the mock-defense-and-brief build (W7: the user's browser check at phone and laptop widths, W8: the user's demo path audit) and SHALL wait for the answer.
2. WHEN the user gives the W7 and W8 findings, THE Debug_Pass SHALL fix each one.
3. IF the user reports no W7 or W8 finding, THEN THE Debug_Pass SHALL record that answer and SHALL continue with Requirement 32.

### Requirement 32: Run every flow end to end

**User Story:** As the builder, I want every flow walked from start to end, so that judges never hit a broken step.

#### Acceptance Criteria

1. THE Debug_Pass SHALL run each of these flows end to end and SHALL fix what breaks: local mode on `../crosscheck-demo`, the Home_Page and both examples, a function from the first answer to the Mirror with both outcomes, "Beat your ghost" and the "Ghost beaten" banner, The_1978_Room, the Flip (`Write the failing test` in Local_Mode and `Show the failing test` on the Website), the mock defense and the brief.

### Requirement 33: Walk the video paths

**User Story:** As the builder, I want each video shot's demo path walked with its exact inputs, so that the recording goes right the first time.

#### Acceptance Criteria

1. THE Debug_Pass SHALL walk the Home_Page Replay and SHALL check that it shows `Split at line 3`.
2. THE Debug_Pass SHALL walk The_1978_Room with `125` for 143 minus 28, then `401` for 400 minus 1, the ghost and `The code's answer`.
3. THE Debug_Pass SHALL walk `topScores` with `[10, 9, 2]` then `[100, 25, 3]`, `My ghost's answer` and `Write the failing test`.
4. THE Debug_Pass SHALL walk the defense exposing a planted bug with one input, then the brief.
5. WHEN a step of a Video_Path breaks, THE Debug_Pass SHALL fix the fault and SHALL walk that Video_Path again.

### Requirement 34: Fit every window

**User Story:** As a judge on a laptop, I want every screen to fit my window, so that nothing is cut off or scrolls during the demo.

#### Acceptance Criteria

1. WHEN the window is one of the Fit_Windows, THE Web_App SHALL show every screen with no clipping, no overflow and no page scrolling, except the Home_Page below its First_Screen.
2. WHEN the window is 1152 by 720, THE Function_Screen SHALL show the Mirror and the buttons together with no page scrolling on `topScores` and in The_1978_Room.
3. WHEN the window is 1152 by 720 or 1920 by 1080, THE Brief_Card SHALL fit with no scrolling.
4. WHEN the window is 390 px wide, THE Web_App SHALL stack the panels and SHALL cut nothing off.
5. THE Debug_Pass SHALL check Requirements 34.1 to 34.4 on every screen and SHALL fix each fault by layout, never by hiding overflow or shrinking type.

### Requirement 35: Check keyboard and motion

**User Story:** As the builder, I want keyboard use and reduced motion checked on every screen, so that the access promises hold.

#### Acceptance Criteria

1. THE Debug_Pass SHALL check that every action on every screen works by keyboard with visible focus and SHALL fix each fault.
2. THE Debug_Pass SHALL check that with prefers-reduced-motion on nothing moves or slides and SHALL fix each fault.

### Requirement 36: Check the console under the policy

**User Story:** As the builder, I want a clean console under the real policy, so that the website shows no hidden faults to judges who open the developer tools.

#### Acceptance Criteria

1. THE Debug_Pass SHALL check that `npm run preview` serves the Content-Security-Policy from Requirement 26.1.
2. WHILE the Web_App runs under the Preview_Server, THE browser console SHALL show no errors and no warnings on any screen.
3. WHEN the browser console shows an error or a warning, THE Debug_Pass SHALL fix its cause, applying Requirement 27.4 and 27.5 before any change to the policy.

### Requirement 37: The user's check in npm run preview

**User Story:** As the builder, I want to check the website myself before the last commands, so that I sign off on what judges will see.

#### Acceptance Criteria

1. WHEN Requirements 32 to 36 are done, THE Debug_Pass SHALL ask the user to check steps 2 to 6 of the final debugging pass (Requirements 32 to 36) in `npm run preview` and SHALL wait for the answer.
2. WHEN the user reports a fault, THE Debug_Pass SHALL fix that fault.
3. WHEN the Debug_Pass has fixed every fault the user reported, THE Debug_Pass SHALL tell the user what it changed.

### Requirement 38: Pass the final commands

**User Story:** As a maintainer, I want the test, type and lint commands to pass at the end, so that the slice is done.

#### Acceptance Criteria

1. WHEN the user's check in Requirement 37 is done, THE Debug_Pass SHALL run `npm test`, `npx --no-install tsc -b` and `npm run lint` and SHALL fix each failure until all three pass.
2. THE shipped code SHALL contain no `TODO`.

### Requirement 39: Pass the acceptance checks

**User Story:** As a maintainer, I want the stated end to end checks to pass, so that the website is done.

#### Acceptance Criteria

1. WHEN `npm run build` then `npm run preview` run, THE Web_App SHALL show the Home_Page with both Example_Cards.
2. WHEN `npm run build` then `npm run preview` run, THE Replay SHALL show `topScores` with the sort line lit.
3. WHILE the network is off after the page loads, THE Function_Screen SHALL grade answers.
4. WHEN `npm run local -- ../crosscheck-demo` runs, THE Web_App SHALL open on the CrossCheck functions and SHALL show no Home_Page.
5. WHEN the student presses `Race this ghost yourself` on the Home_Page, THE Web_App SHALL open `topScores`.
6. WHEN the student on `topScores` presses `Try a common wrong answer` and Check, then Next and the same again, THE Function_Screen SHALL open the Mirror with `Which one did you mean?`.
7. THE Home_Page SHALL show `New to code? Start with the 1978 room.` above the two Example_Cards.
8. WHEN the student activates `New to code? Start with the 1978 room.`, THE Web_App SHALL open The_1978_Room.
9. WHEN the student on `topScores` presses `Not sure? Pick one.`, THE Function_Screen SHALL show `[10, 9, 2]` and `[9, 2, 10]` in the row where `Try a common wrong answer` was.
10. WHEN the student on `topScores` picks `[10, 9, 2]`, then presses Next and picks `[100, 25, 3]`, THE Function_Screen SHALL open the Mirror with `Which one did you mean?` and no Choices.
11. WHEN the student opens the Choices in The_1978_Room on `subtract(143, 28)`, THE Function_Screen SHALL show the Choices `115` and `125`.
12. WHEN the Choices show in The_1978_Room on `subtract(400, 1)`, THE Function_Screen SHALL show the Choices reading `409`, `399` and `401`.
13. WHEN the Function_Screen shows `topScores`, THE Function_Screen SHALL show `Meant to put the highest score first on the leaderboard.` on its name row.
14. WHEN the function list screen opens the CrossCheck_Pack, THE Start_Here_List SHALL show `partySize` and `clock`.
15. WHEN the Debug_Pass ends, THE Web_App SHALL leave no open fault at 1152 by 720, 1440 by 800, 1920 by 1080 and 390 px wide.
16. THE browser console SHALL show no errors.
17. THE slice SHALL pass `npm test`, `npx --no-install tsc -b` and `npm run lint`.
