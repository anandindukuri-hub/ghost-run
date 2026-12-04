# Requirements Document

## Introduction

This feature is the third slice of Ghost Run. It makes Ghost Run work on the student's own repo on their laptop and it builds the flip: when the student says the ghost's answer is what they meant, Ghost Run writes a failing test from their answers and a handoff file for a Kiro Bugfix spec.

It builds on the first slice `run-and-grade` and the second slice `ghosts-and-mirror` in `.kiro/specs/` and keeps their files, types and names unchanged, such as `src/engine/types.ts` with `RoomPack`, `Room`, `Ghost` and `RuleId`, `src/engine/encode.ts` with `decode`, `src/engine/grade.ts` with `grade(expected, answer)`, `src/engine/fit.ts` with `Attempt` and `fit(...)`, `tools/analyze.ts` with `analyze(repoPath, outPath)`, `tools/node-sandbox.ts` and `src/player/FunctionScreen.tsx`. The room pack contract in structure.md stays the same. No field is added to or removed from `RoomPack`, `Room` or `Ghost`.

The `ghosts-and-mirror` slice already builds the screen that `My ghost's answer` opens, with `Then the code holds your wrong idea too.` and the ghost's Changed line (its Requirement 27.3). It leaves the failing test to this spec (its Requirement 27.4). Part B adds to that screen.

The slice has three parts:

- Part A, local mode: the Node server at `tools/local.ts`, run with `npm run local -- <repo folder>`, that builds the room pack for the repo, builds the web app when needed and serves both at `http://localhost:4317`, plus the web app's local mode.
- Part B, the flip: the `My ghost's answer` screen text, the `Write the failing test` flow in local mode, the `Show the failing test` flow on the website and the writer that turns the student's answers into a vitest test and a Kiro Bugfix handoff.
- Part C, proof: tests for the writer and for the server.

Out of scope for this slice: the brief, the mock defense, the MCP server, hooks, running the written test, reading `state.json` back into the page, printing a value that holds a cycle and any change to the function under test.

### Assumptions

The request leaves these details open. Each is settled here in a way that fits the earlier specs and the code.

1. **Where the local pack goes.** The Local_Server calls the Analyzer with the output path `public/examples/local-<repo folder name>.json` in the Ghost Run folder, the place structure.md names for packs built while working, which git ignores. The Local_Server serves that pack at `GET /api/pack`. The Local_Server writes nothing into the analyzed repo except the three files in Requirement 8.
2. **Which inputs the test and the handoff use.** The request says "each input where the student's answer matched this ghost". This spec reads that as a Matched_Input: an answered input where the student's answer equals the ghost's stored result and differs from the code's stored result. An answered input where the ghost and the code agree adds nothing a test can catch, so it falls under the SHALL CONTINUE TO lines instead.
3. **What `POST /api/flip` receives.** The page sends the room id, the named ghost's rule id, each answered input's position in `Room.inputs` with the student's answer in the Tagged encoding and a `write` flag. The page never sends file text, a path or typed answer text. The Local_Server finds the Room and the Ghost in the pack it built itself, decodes every value and prints every value with the Value_Printer.
4. **How the preview is made.** "First shows what will be written and where" must match what the server would really write, including the not exported case and the no vitest case. So the page asks `POST /api/flip` with `write` set to `false` for the preview and with `write` set to `true` after the student confirms. Only the `true` call writes. This keeps the three endpoints the request names.
5. **How "no vitest" is found.** A repo has vitest when `<repo>/package.json` lists `vitest` in `dependencies` or `devDependencies`. The install line is `npm install --save-dev vitest`.
6. **How "exported" is found.** A function is exported when its file, read with the TypeScript compiler API, has a named export with the function's name. A function that is only a default export is not exported for this purpose, because the test imports it by name.
7. **How state.json is shaped.** `POST /api/state` sends one function's state: its room id, its attempts in the `Attempt` shape from `src/engine/fit.ts`, the rule ids of the ghosts the Fitter named and the rule ids of the ghosts the student beat. The Local_Server replaces that function's entry in `state.json` and keeps the other functions' entries.
8. **The import path in the test.** The Test_File imports the function by the relative path from `tests/ghost-run/` to `Room.file` with the file extension removed, such as `../../src/lib/leaderboard`, which vitest resolves for `.ts`, `.tsx`, `.js` and `.jsx` files.
9. **toBeCloseTo.** The request says "one number that is not an integer". `toBeCloseTo` fails on `NaN`, so this spec uses `toBeCloseTo(answer, 9)` only for one finite number that is not an integer and uses `toEqual` for `NaN`, `Infinity` and `-Infinity`.
10. **The handoff's order.** Kiro's Bugfix form groups the lines in three sections: Current Behavior, Expected Behavior and Unchanged Behavior. So the "returns" lines go in the first section and the "SHALL return" lines in the second, each in input order.
11. **New words on screen.** The request does not give words for a few states. This spec adds the fewest plain lines it needs and lists each one where it is used: the confirm button `Write the files` (Requirement 18.5), the `Copy` button (Requirement 21), `A file is already there. Writing replaces it.` (Requirement 18.3), `This repo has no vitest yet. Install it, then try again:` (Requirement 14.3), `Could not write the files.` (Requirement 18.9), `Could not load the functions from your repo. Check the terminal where Ghost Run runs.` (Requirement 16.5), `A test cannot check a function value.` (Requirement 22.7), the handoff's Introduction sentence and `## Suggested Fix` lines (Requirements 24.1, 24.7) and the terminal lines `Give the repo folder to run.`, `Usage: npm run local -- <repo folder>`, `Could not build the web app.` and `Port 4317 is in use. Stop the program using it and try again.` (Requirements 1.4, 2.4, 3.3).
12. **A known limit of toEqual.** The Grader treats a missing key as different from a key set to `undefined` and a hole as different from `undefined`. vitest's `toEqual` treats each pair as equal. So in rare cases a written test can pass on the code even though the Grader found a difference. The request asks for `toEqual`, so this spec keeps it.

## Glossary

- **Local_Server**: the Node server at `tools/local.ts`, started with `npm run local -- <repo folder>`.
- **Analyzed_Repo**: the repo folder given to `npm run local`. Written `<repo>` in paths.
- **Repo_Folder_Name**: the last part of the Analyzed_Repo's path, the value the Analyzer writes as `RoomPack.repo`.
- **Local_Mode**: the state of the web app when the page is served from port 4317.
- **Website_Mode**: the state of the web app when the page is served from any other port, such as the website, `npm run dev` and `npm run preview`.
- **Own_Host**: a `Host` header that is exactly `127.0.0.1:<port>` or `localhost:<port>`, where `<port>` is the port the Local_Server listens on.
- **Analyzer**: the Node tool at `tools/analyze.ts` from the first slice, as extended by the second slice.
- **Sandbox**, **Grader**, **Encoder**, **Answer_Reader**, **Function_List**, **Function_Screen**, **Test_Suite**: as defined in the first slice.
- **Fitter**, **Mirror**, **Flip**, **Ghost_Throw**, **Changed line**: as defined in the second slice.
- **Attempt**: the type in `src/engine/fit.ts` from the second slice that records one answered input: `index`, `answer`, `real` and `ghosts`.
- **Room pack**, **Room**, **Ghost**, **Room.outputs**, **Ghost.outputs**, **Ghost.line**, **Argument list literal**, **Tagged encoding**, **Real path**, **Invisible character**: as defined in structure.md and the earlier specs.
- **Named_Ghost**: the Ghost that `fit(...)` returned for the function when the student picked `My ghost's answer`.
- **Ghost_Answer_Screen**: the screen that `My ghost's answer` opens, built in the second slice (its Requirement 27.3) and extended here.
- **Matched_Input**: an input the student answered on the function where the Grader reports the student's answer equal to the Named_Ghost's result in `Ghost.outputs` at that input's position AND reports the student's answer different from the result in `Room.outputs` at that position. A `null` in `Ghost.outputs` never makes a Matched_Input.
- **Unchanged_Input**: a stored input of the function that is not a Matched_Input, where the Grader reports the Named_Ghost's result in `Ghost.outputs` equal to the result in `Room.outputs` at that input's position. A `null` in `Ghost.outputs` never makes an Unchanged_Input.
- **Value_Printer**: the engine module at `src/engine/literal.ts` that prints a decoded value as JavaScript literal source text.
- **Input_Text**: the text of one input with the argument values printed by the Value_Printer, joined by `, ` and without the argument list's outer brackets. `topScores`'s input `[[10, 9, 2]]` has the Input_Text `[10, 9, 2]`.
- **Flip_Writer**: the engine module at `src/engine/flip.ts` that builds the Test_File text and the Handoff_File text from the Room, the Named_Ghost and the decoded values. The Local_Server and the website both use it.
- **Test_File**: the file `<repo>/tests/ghost-run/<function>.test.ts`, where `<function>` is `Room.name`.
- **Handoff_File**: the file `<repo>/.ghost-run/bugs/<function>.md`, where `<function>` is `Room.name`.
- **State_File**: the file `<repo>/.ghost-run/state.json`.
- **Flip_Request**: the JSON body the page sends to `POST /api/flip`.
- **Write_Preview**: the view that `Write the failing test` opens, which shows what will be written and where before anything is written.
- **Copy_Box**: a read only block of text in the code font with a `Copy` button that copies the whole text.
- **Next_Step_Line**: the text `In Kiro chat, pick Bug Fix, attach .ghost-run/bugs/<function>.md with # and ask for the bugfix spec.` with `<function>` as `Room.name`.
- **Exported**: a function whose file, read with the TypeScript compiler API, has a named export with the function's name.
- **Has_Vitest**: an Analyzed_Repo whose `package.json` lists `vitest` in `dependencies` or `devDependencies`.

## Requirements

### Requirement 1: Start local mode on a repo

**User Story:** As a student, I want one command that opens Ghost Run on my own repo, so that I can practice on the code I must explain.

#### Acceptance Criteria

1. THE package SHALL define a `local` script that runs `node tools/local.ts`, so that `npm run local -- <repo folder>` starts the Local_Server.
2. WHEN the Local_Server starts with a repo folder, THE Local_Server SHALL build the room pack for that folder with `analyze(repoPath, outPath)` from `tools/analyze.ts`, with `outPath` set to `public/examples/local-<Repo_Folder_Name>.json` in the Ghost Run folder.
3. WHEN the Analyzer finishes, THE Local_Server SHALL print the Analyzer's summary line.
4. IF no repo folder is given, THEN THE Local_Server SHALL print `Give the repo folder to run.` with the usage line `Usage: npm run local -- <repo folder>` and SHALL exit with code 1.
5. IF a repo folder is given AND the Analyzer stops with an error, THEN THE Local_Server SHALL print only the Analyzer's message and SHALL exit with code 1.
6. THE Local_Server SHALL print the usage line `Usage: npm run local -- <repo folder>` only in the case in Requirement 1.4.

### Requirement 2: Build the web app when it is missing or old

**User Story:** As a student, I want the web app built for me only when it needs it, so that local mode starts fast and never serves an old page.

#### Acceptance Criteria

1. WHEN the Local_Server starts AND `dist/index.html` in the Ghost Run folder does not exist, THE Local_Server SHALL build the web app with `npm run build` before serving.
2. WHEN the Local_Server starts AND any file under `src/` in the Ghost Run folder has a modified time later than the modified time of `dist/index.html`, THE Local_Server SHALL build the web app with `npm run build` before serving.
3. WHEN `dist/index.html` exists AND no file under `src/` has a later modified time, THE Local_Server SHALL serve the existing `dist/` without a build.
4. IF the web app build fails, THEN THE Local_Server SHALL print `Could not build the web app.` and SHALL exit with code 1.

### Requirement 3: Listen on the laptop only

**User Story:** As a student, I want the server reachable only from my own laptop, so that no other machine can read or write my repo through it.

#### Acceptance Criteria

1. THE Local_Server SHALL listen on port 4317 bound to the address `127.0.0.1` only.
2. WHEN the Local_Server is listening, THE Local_Server SHALL print the address `http://localhost:4317`.
3. IF port 4317 is in use, THEN THE Local_Server SHALL print `Port 4317 is in use. Stop the program using it and try again.` and SHALL exit with code 1.
4. THE Local_Server SHALL accept a port option for tests, so that a test can start the Local_Server on port 0 and read the port it got.

### Requirement 4: Serve the web app files

**User Story:** As a student, I want the server to hand my browser the built web app, so that the page opens at one address.

#### Acceptance Criteria

1. WHEN a `GET` request asks for `/`, THE Local_Server SHALL return `dist/index.html`.
2. WHEN a `GET` request asks for a path that names a file inside `dist/`, THE Local_Server SHALL return that file with a content type that matches its extension.
3. IF a `GET` request asks for a path whose Real path lies outside `dist/`, THEN THE Local_Server SHALL return 404.
4. IF a request asks for any method and path not named in Requirement 4, Requirement 5, Requirement 9 or Requirement 11, THEN THE Local_Server SHALL return 404.
5. IF a `GET` request asks for a path other than `/` and `/api/pack` that names no existing file inside `dist/`, such as a missing file or a folder, THEN THE Local_Server SHALL return 404.
6. THE Local_Server SHALL return `dist/index.html` only for the path `/` and SHALL return no fallback page for any other path.

### Requirement 5: Return the room pack

**User Story:** As a student, I want the page to get my repo's functions from the server, so that I practice on my own code.

#### Acceptance Criteria

1. WHEN a `GET /api/pack` request arrives, THE Local_Server SHALL return the room pack it built in Requirement 1.2 as JSON with the content type `application/json`.
2. THE Local_Server SHALL return the room pack without any change, so that the response matches the `RoomPack` type in structure.md.

### Requirement 6: Refuse requests from any other host

**User Story:** As a student, I want requests that do not come to my server's own address refused, so that a web page I visit cannot reach my repo through a renamed address.

#### Acceptance Criteria

1. IF a request's `Host` header is not an Own_Host, THEN THE Local_Server SHALL return 403 and SHALL do nothing else for that request.
2. THE Local_Server SHALL apply the check in Requirement 6.1 to every request, including `GET /`, the web app files and `GET /api/pack`.
3. THE Local_Server SHALL compare the `Host` header with the port the Local_Server listens on, so that a test on port 0 checks against the port it got.

### Requirement 7: Refuse posts without the page's headers

**User Story:** As a student, I want every write request to prove it came from the Ghost Run page, so that another site cannot make my browser write into my repo.

#### Acceptance Criteria

1. IF a `POST` request's `Content-Type` media type is not `application/json`, THEN THE Local_Server SHALL return 403 and SHALL write nothing.
2. IF a `POST` request has no header `X-Ghost-Run` with the value `1`, THEN THE Local_Server SHALL return 403 and SHALL write nothing.
3. THE Local_Server SHALL accept a `Content-Type` of `application/json` with parameters, such as `application/json; charset=utf-8`.
4. THE Local_Server SHALL send no `Access-Control-Allow-Origin` header and no other `Access-Control-Allow-` header on any response.
5. IF a `POST` body is larger than 1 MB, THEN THE Local_Server SHALL return 413 and SHALL write nothing.
6. IF a `POST` body is not valid JSON, THEN THE Local_Server SHALL return 400 and SHALL write nothing.
7. WHEN the page sends a `POST` request in Local_Mode, THE Function_Screen SHALL send the header `Content-Type: application/json` and the header `X-Ghost-Run: 1`.
8. WHILE the page is in Website_Mode, THE Function_Screen SHALL send no `POST` request, so that the headers in Requirement 7.7 apply in Local_Mode only.

### Requirement 8: Write only Ghost Run's own files

**User Story:** As a student, I want the server to write only Ghost Run's own files in my repo, so that my code is never changed behind my back.

#### Acceptance Criteria

1. THE Local_Server SHALL write in the Analyzed_Repo only the State_File, the Test_File and the Handoff_File.
2. IF a write's target Real path lies outside `<repo>/tests/ghost-run` and outside `<repo>/.ghost-run`, THEN THE Local_Server SHALL refuse the write, SHALL write nothing for that request and SHALL return 400.
3. IF `Room.name` is not a JavaScript identifier made of letters, digits, `_` and `$` that does not start with a digit, THEN THE Local_Server SHALL refuse to write a Test_File or a Handoff_File for that Room and SHALL return 400.
4. IF any folder inside the Analyzed_Repo on the path to the target file is a symbolic link, such as `<repo>/tests`, `<repo>/tests/ghost-run`, `<repo>/.ghost-run` or `<repo>/.ghost-run/bugs`, THEN THE Local_Server SHALL refuse the write, SHALL write nothing for that request and SHALL return 400.
5. WHEN a folder on the path to an allowed file does not exist AND the checks in Requirement 8.2, 8.3, 8.4 and 8.9 have passed for that request, THE Local_Server SHALL create that folder inside the Analyzed_Repo.
6. THE Local_Server SHALL never edit the function under test or any other file of the Analyzed_Repo.
7. THE Local_Server SHALL never run the Test_File or any other repo code, so that repo code runs only inside QuickJS as product.md requires.
8. THE Local_Server SHALL write each file as UTF-8 text with line feed line ends and one line feed at the end.
9. IF the target file is a symbolic link, THEN THE Local_Server SHALL refuse the write, SHALL write nothing for that request and SHALL return 400.
10. WHEN the Local_Server starts, THE Local_Server SHALL take the Real path of the Analyzed_Repo once and SHALL use that Real path as the repo root for every check in Requirement 8.
11. THE Local_Server SHALL decide whether a target lies inside `<repo>/tests/ghost-run` or `<repo>/.ghost-run` by comparing the target's Real path with those folders under the Real path of the Analyzed_Repo from Requirement 8.10, where a path lies inside a folder when the path equals the folder or starts with the folder followed by the path separator.
12. WHEN a target file does not exist yet, THE Local_Server SHALL take as the target's Real path the Real path of the target's folder joined with the file name.
13. WHEN a folder on the path to a target does not exist yet, THE Local_Server SHALL take as that folder's Real path the Real path of the folder's nearest existing ancestor joined with the remaining path parts.
14. THE Local_Server SHALL apply the symbolic link checks in Requirement 8.4 and 8.9 only to folders and files inside the Real path of the Analyzed_Repo, so that a symbolic link above the Analyzed_Repo, such as `/var` on macOS, causes no refusal.
15. WHEN a write request arrives, THE Local_Server SHALL run the checks in Requirement 8.2, 8.3, 8.4 and 8.9 before Requirement 8.5 creates any missing folder.
16. IF the Local_Server refuses a write under Requirement 8.2, 8.3, 8.4 or 8.9, THEN THE Local_Server SHALL create no folder and no file for that request.

### Requirement 9: Save the student's state

**User Story:** As a student, I want my attempts, ghosts and beaten ghosts saved in my repo, so that my practice is kept with the project.

#### Acceptance Criteria

1. WHEN a valid `POST /api/state` request arrives, THE Local_Server SHALL save the function's state to the State_File and SHALL return 200.
2. THE Local_Server SHALL accept as the body of `POST /api/state` one function's state: `roomId`, `attempts` as a list of `Attempt` values, `ghosts` as the list of rule ids the Fitter named on that function and `beaten` as the list of rule ids of the ghosts the student beat on that function.
3. THE Local_Server SHALL write the State_File as `{ "repo": <Repo_Folder_Name>, "rooms": { <room id>: { "attempts": [...], "ghosts": [...], "beaten": [...] } } }`.
4. WHEN the State_File already holds entries for other functions, THE Local_Server SHALL keep those entries and SHALL replace only the entry for the posted `roomId`.
5. IF the State_File exists but cannot be read as that shape, THEN THE Local_Server SHALL write a new State_File that holds only the posted function's entry.
6. IF the `roomId` names no Room in the pack, an `Attempt.index` is not a position in that Room's `inputs`, an `Attempt.answer` or `Attempt.real` cannot be decoded, the length of `Attempt.ghosts` differs from the count of that Room's ghosts or a rule id in `ghosts` or `beaten` names no Ghost of that Room, THEN THE Local_Server SHALL return 400 and SHALL write nothing.
7. THE Local_Server SHALL write no absolute path, user name or email into the State_File.

### Requirement 10: Send the state from the page

**User Story:** As a student, I want the page to save my progress as I go, so that nothing I did is lost when I close the tab.

#### Acceptance Criteria

1. WHILE the page is in Local_Mode, WHEN the Function_Screen records an Attempt, THE Function_Screen SHALL send that function's state to `POST /api/state`.
2. WHILE the page is in Local_Mode, WHEN `fit(...)` names a ghost, THE Function_Screen SHALL send that function's state to `POST /api/state`.
3. WHILE the page is in Local_Mode, WHEN the Function_Screen shows the "Ghost beaten" finish banner, THE Function_Screen SHALL send that function's state to `POST /api/state`.
4. WHILE the page is in Website_Mode, THE Function_Screen SHALL send no request to `/api/state`.
5. IF a `POST /api/state` request fails, THEN THE Function_Screen SHALL keep the attempt on screen and SHALL let the student continue.
6. IF a `POST /api/state` request fails, THEN THE Function_Screen SHALL send no retry of that request.
7. WHEN a `POST /api/state` request has failed, THE Function_Screen SHALL send the function's state again only at the next event in Requirement 10.1, 10.2 or 10.3.

### Requirement 11: Accept the flip request

**User Story:** As a student, I want the server to build the test from the facts it holds itself, so that what it writes never depends on text a page sent.

#### Acceptance Criteria

1. THE Local_Server SHALL accept as the Flip_Request of `POST /api/flip` the fields `roomId`, `rule`, `answers` as a list of `{ index, answer }` with `answer` in the Tagged encoding and `write` as `true` or `false`.
2. WHEN a Flip_Request arrives, THE Local_Server SHALL read the Room, its `Room.outputs`, the Ghost with the rule id `rule` and that Ghost's `Ghost.outputs` from the room pack the Local_Server built.
3. WHEN a Flip_Request arrives, THE Local_Server SHALL decode each `answer`, each needed `Room.outputs` entry and each needed `Ghost.outputs` entry with `decode` from `src/engine/encode.ts`.
4. WHEN a Flip_Request arrives, THE Local_Server SHALL read each needed Argument list literal of the Room into its argument values inside QuickJS through `tools/node-sandbox.ts`.
5. THE Local_Server SHALL find the Matched_Inputs and the Unchanged_Inputs itself with the Grader.
6. IF the `roomId` names no Room with tier `"run"` and `outputs`, the `rule` names no Ghost of that Room with `outputs`, an `index` is not a position in that Room's `inputs`, an `index` appears twice or an `answer` cannot be decoded, THEN THE Local_Server SHALL return 400 and SHALL write nothing.
7. IF the Flip_Request yields no Matched_Input, THEN THE Local_Server SHALL return 400 and SHALL write nothing.

### Requirement 12: Preview and write the two files

**User Story:** As a student, I want to see the exact files before they are written, so that I decide what lands in my repo.

#### Acceptance Criteria

1. WHEN a valid Flip_Request has `write` set to `false`, THE Local_Server SHALL return the repo relative path and the text of each file it would write together with any message from Requirement 13 or Requirement 14 AND SHALL write nothing.
2. WHEN a valid Flip_Request has `write` set to `true`, THE Local_Server SHALL write the Test_File and the Handoff_File with the texts the Flip_Writer builds AND SHALL return the repo relative path of each file it wrote.
3. THE Local_Server SHALL build every value in both files with the Value_Printer from the decoded value and SHALL never copy text the student typed into either file.
4. WHEN the Test_File or the Handoff_File already exists, THE Local_Server SHALL report that file as already there in the response to a Flip_Request with `write` set to `false`.
5. WHEN a valid Flip_Request has `write` set to `true` AND a target file already exists, THE Local_Server SHALL replace that file.
6. IF writing a file fails, THEN THE Local_Server SHALL return 500 with the repo relative path of each file it did write.

### Requirement 13: A function that is not exported

**User Story:** As a student, I want to be told when the test cannot import my function, so that I still get the handoff and know what to change.

#### Acceptance Criteria

1. IF the function is not Exported, THEN THE Local_Server SHALL return the message `This test needs <function> exported from <file>.` with `<function>` as `Room.name` and `<file>` as `Room.file`.
2. IF the function is not Exported, THEN THE Local_Server SHALL write only the Handoff_File when `write` is `true` AND SHALL leave the Test_File out of the files it previews and writes.
3. THE Local_Server SHALL decide Exported by reading the function's file with the TypeScript compiler API through `ts.createSourceFile`, with no type checking.

### Requirement 14: A repo with no vitest

**User Story:** As a student, I want the exact install line when my repo has no vitest, so that I can fix it and try again.

#### Acceptance Criteria

1. IF the Analyzed_Repo does not Has_Vitest, THEN THE Local_Server SHALL return the install line `npm install --save-dev vitest` AND SHALL write nothing, whatever the value of `write`.
2. THE Local_Server SHALL decide Has_Vitest by reading `<repo>/package.json` as JSON and SHALL treat a missing or unreadable `package.json` as no vitest.
3. WHEN the Analyzed_Repo does not Has_Vitest, THE Write_Preview SHALL show `This repo has no vitest yet. Install it, then try again:` above a Copy_Box that holds `npm install --save-dev vitest` AND SHALL show no `Write the files` button.
4. WHEN the Analyzed_Repo does not Has_Vitest AND the function is not Exported, THE Local_Server SHALL apply Requirement 14.1 and SHALL write nothing.

### Requirement 15: Keep private paths out of every response

**User Story:** As a student, I want nothing outside my repo sent to the page, so that sharing my screen reveals nothing private.

#### Acceptance Criteria

1. THE Local_Server SHALL send no absolute path, user name or email in any response.
2. THE Local_Server SHALL name every file in a response, a message and both written files by its repo relative path.
3. THE Test_File and the Handoff_File SHALL hold no absolute path, user name or email.
4. IF a file to name in a response or a message lies outside the Analyzed_Repo, so that the file has no repo relative path, THEN THE Local_Server SHALL leave that file out of the response and the message.
5. IF the Local_Server leaves a file out under Requirement 15.4, THEN THE Local_Server SHALL put no other name for that file in its place.

### Requirement 16: The web app's local mode

**User Story:** As a student, I want the page to know it is running on my repo, so that it loads my functions and shows which repo it is.

#### Acceptance Criteria

1. WHEN the page is served from port 4317, THE Function_List SHALL load the room pack from `GET /api/pack` and SHALL ignore any `pack` value in the address.
2. WHEN the page is served from any port other than 4317, THE Function_List SHALL load the room pack the way the first slice does and SHALL send no request to `/api/`.
3. WHILE the page is in Local_Mode, THE Function_List and the Function_Screen SHALL show `Your repo: <folder name>` in the header with `RoomPack.repo` as `<folder name>`.
4. THE Function_List and the Function_Screen SHALL never show the full path of the Analyzed_Repo.
5. IF `GET /api/pack` fails or its body cannot be read as a room pack, THEN THE Function_List SHALL show `Could not load the functions from your repo. Check the terminal where Ghost Run runs.`
6. WHILE the page is in Local_Mode, THE Function_List and the Function_Screen SHALL fetch only `/api/pack`, `/api/state` and `/api/flip` from the page's own origin, which extends the first slice's Requirement 17.3 for Local_Mode only.

### Requirement 17: Say what "My ghost's answer" means

**User Story:** As a student, I want the screen after "My ghost's answer" to show my matching answers beside the code's results, so that I see the bug I am about to file.

#### Acceptance Criteria

1. WHEN the student picks `My ghost's answer`, THE Ghost_Answer_Screen SHALL show the heading `You meant your ghost's answer.`
2. THE Ghost_Answer_Screen SHALL show under the heading `Then the code holds your wrong idea too. Ghost Run will write a test from your answers.` in place of the second slice's line `Then the code holds your wrong idea too.`
3. THE Ghost_Answer_Screen SHALL show the Named_Ghost's Changed line.
4. THE Ghost_Answer_Screen SHALL list each Matched_Input in input order with the columns `Input`, `You` and `The code`, showing the Input_Text, the student's answer and the result in `Room.outputs`.
5. THE Ghost_Answer_Screen SHALL show each value with the first slice's `showValue`, so that Invisible characters show as markers.
6. WHILE the page is in Local_Mode, THE Ghost_Answer_Screen SHALL show the button `Write the failing test`.
7. WHILE the page is in Website_Mode, THE Ghost_Answer_Screen SHALL show the button `Show the failing test`.

### Requirement 18: Write the failing test in local mode

**User Story:** As a student, I want to confirm before Ghost Run writes into my repo, so that I can cancel if it is not what I want.

#### Acceptance Criteria

1. WHEN the student presses `Write the failing test`, THE Function_Screen SHALL send a Flip_Request with `write` set to `false` and SHALL open the Write_Preview with the response.
2. THE Write_Preview SHALL show each file that will be written as its repo relative path above a Copy_Box that holds its text.
3. WHEN a file the Write_Preview shows already exists, THE Write_Preview SHALL show `A file is already there. Writing replaces it.` under that file's path.
4. WHEN the Local_Server returns the message in Requirement 13.1, THE Write_Preview SHALL show that message.
5. THE Write_Preview SHALL show a `Write the files` button and a `Cancel` button.
6. WHEN the student presses `Cancel`, THE Function_Screen SHALL close the Write_Preview, SHALL return to the Ghost_Answer_Screen and SHALL send no Flip_Request with `write` set to `true`.
7. WHEN the student presses `Write the files`, THE Function_Screen SHALL send the same Flip_Request with `write` set to `true`.
8. WHEN the Local_Server reports the files written, THE Function_Screen SHALL list the repo relative path of each file written.
9. IF the Flip_Request with `write` set to `true` fails, THEN THE Function_Screen SHALL show `Could not write the files.` with the repo relative path of each file the Local_Server reports it did write.
10. THE Function_Screen SHALL build the Flip_Request from each recorded Attempt's `index` and `answer` AND SHALL send no file text and no path.

### Requirement 19: Show the next step

**User Story:** As a student, I want the exact next step after the files are written, so that I can start the bugfix spec in Kiro right away.

#### Acceptance Criteria

1. WHEN the Local_Server reports that it wrote the Handoff_File, THE Function_Screen SHALL show the Next_Step_Line in a Copy_Box.
2. WHEN the Local_Server wrote nothing, THE Function_Screen SHALL show no Next_Step_Line.

### Requirement 20: Show the failing test on the website

**User Story:** As a visitor on the website, I want to see the test and the handoff Ghost Run would write, so that I understand the flip without a local server.

#### Acceptance Criteria

1. WHEN the student presses `Show the failing test` in Website_Mode, THE Function_Screen SHALL show the line `The website can't save these files. Run Ghost Run on your own repo to save them.`
2. WHEN the student presses `Show the failing test`, THE Function_Screen SHALL show under that line the Test_File text and the Handoff_File text from the Flip_Writer, each in its own Copy_Box labeled with its repo relative path.
3. THE Function_Screen SHALL build both texts in the browser with the Flip_Writer and the Value_Printer from the decoded values in the room pack and the Attempts.
4. THE Function_Screen SHALL read each needed Argument list literal into its argument values inside QuickJS through the Sandbox_Worker.
5. WHILE the page is in Website_Mode, THE Function_Screen SHALL write no file and SHALL send no request to `/api/flip`.

### Requirement 21: The copy box

**User Story:** As a student, I want to copy a test, a handoff or a command in one press, so that I can paste it where it goes.

#### Acceptance Criteria

1. THE Copy_Box SHALL show its text in the code font with line breaks kept and SHALL scroll inside itself for long text.
2. WHEN the student presses the `Copy` button, THE Copy_Box SHALL copy its whole text to the clipboard.
3. THE Copy_Box SHALL allow the `Copy` action from the keyboard with a visible focus ring.
4. THE Copy_Box SHALL use only the tokens in quality.md.

### Requirement 22: Print a value as a JavaScript literal

**User Story:** As a maintainer, I want every value printed as exact JavaScript source, so that the test checks the very value the grade used.

#### Acceptance Criteria

1. THE Value_Printer SHALL provide `printValue(value)` that takes a decoded value and returns JavaScript literal source text.
2. THE Value_Printer SHALL print `undefined`, `null`, booleans, numbers, `NaN`, `-0`, `Infinity`, `-Infinity`, `BigInt` values with the suffix `n`, strings, arrays with holes, Plain objects, `Map`, `Set` and `Date` values as source text that builds that value.
3. THE Value_Printer SHALL print a string in double quotes and SHALL write every Invisible character, every lone surrogate, every double quote and every backslash in it as a JavaScript escape, so that the printed text stays on one line.
4. THE Value_Printer SHALL print an array and an argument list with `, ` between items, so that `[10, 9, 2]` prints as `[10, 9, 2]`.
5. THE Value_Printer SHALL print an object key `__proto__` as a computed key `["__proto__"]`, so that the printed object keeps that key as its own property.
6. FOR ALL values the Test_Suite's value arbitrary in `tests/value-arb.ts` makes, evaluating `printValue(v)` inside QuickJS then encoding and decoding the result SHALL give a value that the Grader reports equal to `v` (round-trip property).
7. IF a value to print is a function, THEN THE Flip_Writer SHALL return the message `A test cannot check a function value.` and no file text.
8. THE Value_Printer SHALL print every value that holds no cycle, and the result of `printValue` on a value that holds a cycle is left unspecified as out of scope for this slice.

### Requirement 23: Build the test file text

**User Story:** As a student, I want a vitest test that expects my answers from the real function, so that the test fails while the code holds my wrong idea.

#### Acceptance Criteria

1. THE Flip_Writer SHALL start the Test_File text with `import { describe, expect, it } from "vitest";` then `import { <function> } from "<path>";`, with `<function>` as `Room.name` and `<path>` as the relative path from `tests/ghost-run/` to `Room.file` with the file extension removed.
2. WHEN `Room.file` is `src/lib/leaderboard.ts` AND `Room.name` is `topScores`, THE Flip_Writer SHALL write the import `import { topScores } from "../../src/lib/leaderboard";`.
3. THE Flip_Writer SHALL put every test in one `describe` block named `Room.name`.
4. THE Flip_Writer SHALL write one `it` block for each Matched_Input in input order, named `<function> gets <Input_Text>` printed as a string by the Value_Printer.
5. WHEN the student's answer on a Matched_Input is one finite number that is not an integer, THE Flip_Writer SHALL write `expect(<function>(<Input_Text>)).toBeCloseTo(<answer>, 9);` with `<answer>` printed by the Value_Printer.
6. WHEN the student's answer on a Matched_Input is any other value, THE Flip_Writer SHALL write `expect(<function>(<Input_Text>)).toEqual(<answer>);` with `<answer>` printed by the Value_Printer.
7. WHEN the Matched_Input of `topScores` is `[[10, 9, 2]]` with the student's answer `[10, 9, 2]`, THE Flip_Writer SHALL write `expect(topScores([10, 9, 2])).toEqual([10, 9, 2]);`.
8. THE Flip_Writer SHALL write only repo relative paths in the Test_File text.

### Requirement 24: Build the handoff text in Kiro's Bugfix form

**User Story:** As a student, I want a handoff file Kiro's Bug Fix spec can read as it is, so that the bugfix starts from my answers and the code's real results.

#### Acceptance Criteria

1. THE Flip_Writer SHALL start the Handoff_File text with the heading `# Bugfix Requirements Document` then the section `## Introduction` that holds `<function> in <file> does not return what its author meant on the inputs below. Ghost Run wrote this from the author's answers.` with `<function>` as `Room.name` and `<file>` as `Room.file`.
2. THE Flip_Writer SHALL write the section `## Bug Analysis` with the subsections `### Current Behavior (Defect)`, `### Expected Behavior (Correct)` and `### Unchanged Behavior (Regression Prevention)` in that order.
3. THE Flip_Writer SHALL write under `### Current Behavior (Defect)`, for each Matched_Input in input order, the line `1.<n> WHEN <function> gets <Input_Text> THEN the system returns <actual>.` with `<n>` counted from 1 and `<actual>` as the result in `Room.outputs` printed by the Value_Printer.
4. THE Flip_Writer SHALL write under `### Expected Behavior (Correct)`, for each Matched_Input in input order, the line `2.<n> WHEN <function> gets <Input_Text> THEN the system SHALL return <answer>.` with `<n>` counted from 1 and `<answer>` as the student's answer printed by the Value_Printer.
5. THE Flip_Writer SHALL write under `### Unchanged Behavior (Regression Prevention)`, for each Unchanged_Input in input order, the line `3.<n> WHEN <function> gets <Input_Text> THEN the system SHALL CONTINUE TO return <result>.` with `<n>` counted from 1 and `<result>` as the result in `Room.outputs` printed by the Value_Printer.
6. WHERE the function has no Unchanged_Input, THE Flip_Writer SHALL write under that subsection the one line `3.1 WHEN <function> gets an input whose result is already correct THEN the system SHALL CONTINUE TO return that result.`
7. THE Flip_Writer SHALL end the Handoff_File text with the section `## Suggested Fix` that holds the lines `- File: <file>`, `- Ghost rule: <rule id>` and `- Change line <N> from:` above a fenced code block holding `Ghost.before`, then `- to:` above a fenced code block holding `Ghost.after`, with `<N>` as `Ghost.line`.
8. THE Flip_Writer SHALL make each fence longer than the longest run of backticks inside `Ghost.before` or `Ghost.after`.
9. WHEN the Room is `topScores` with the `sort-numeric` ghost, THE Flip_Writer SHALL write `1.1 WHEN topScores gets [10, 9, 2] THEN the system returns [9, 2, 10].` and `2.1 WHEN topScores gets [10, 9, 2] THEN the system SHALL return [10, 9, 2].` for the Matched_Input `[[10, 9, 2]]`.
10. THE Flip_Writer SHALL write only repo relative paths in the Handoff_File text.

### Requirement 25: Prove the writer

**User Story:** As a maintainer, I want tests that pin the written text, so that a change to the writer that breaks the test or the handoff is caught.

#### Acceptance Criteria

1. THE Test_Suite SHALL include tests for the Flip_Writer that check the written text only and SHALL write no file.
2. THE Test_Suite SHALL check that the Test_File text and the Handoff_File text hold only repo relative paths, with a sample repo path that starts with `/tmp/` absent from both texts.
3. THE Test_Suite SHALL check that the Test_File text and the Handoff_File text hold the Input_Text and the student's value printed by the Value_Printer.
4. THE Test_Suite SHALL check that a Handoff_File text holds a `THEN the system returns` line, a `THEN the system SHALL return` line and a `THEN the system SHALL CONTINUE TO return` line.
5. THE Test_Suite SHALL check that an answer that is one finite number that is not an integer gets `toBeCloseTo(<answer>, 9)`.
6. THE Test_Suite SHALL include the round-trip property in Requirement 22.6 as a fast-check property.
7. THE Test_Suite SHALL never write a generated test file inside the Ghost Run folder.
8. THE Test_Suite SHALL start every sample absolute path in a test with `/tmp/`.
9. THE Test_Suite SHALL check that an answer that is an integer gets `toEqual(<answer>)` and no `toBeCloseTo`.
10. THE Test_Suite SHALL check that an answer that is `NaN`, `Infinity`, a string, an array or a Plain object gets `toEqual(<answer>)` and no `toBeCloseTo`.

### Requirement 26: Prove the server

**User Story:** As a maintainer, I want tests that start the server and attack it, so that the write limits and the request checks stay in place.

#### Acceptance Criteria

1. THE Test_Suite SHALL start the Local_Server on port 0 and SHALL never start the Local_Server on port 4317.
2. THE Test_Suite SHALL run the server tests against an Analyzed_Repo in a temp folder made with `fs.mkdtemp` under `os.tmpdir()` and SHALL delete that folder when the tests end.
3. THE Test_Suite SHALL include a test that a request whose `Host` is not an Own_Host gets 403.
4. THE Test_Suite SHALL include a test that a `POST` without the header `X-Ghost-Run: 1` gets 403 and writes nothing.
5. THE Test_Suite SHALL include a test that a `POST` whose `Content-Type` is not `application/json` gets 403 and writes nothing.
6. THE Test_Suite SHALL include a test that the Local_Server refuses a write whose target lies outside `tests/ghost-run` and `.ghost-run`, both through a `Room.name` that is not an identifier and through a symbolic link AND writes nothing.
7. THE Test_Suite SHALL include a test that a valid Flip_Request with `write` set to `true` writes the Test_File and the Handoff_File and that a Flip_Request with `write` set to `false` writes nothing.
8. THE Test_Suite SHALL include a test that a repo without vitest gets the install line and writes nothing.
9. THE Test_Suite SHALL include one test that, for a function that is not Exported and a Flip_Request with `write` set to `true`, checks together that the response holds the message `This test needs <function> exported from <file>.`, that the Handoff_File is written and that no Test_File is written.
10. THE Test_Suite SHALL include a test that `POST /api/state` writes the State_File and keeps the entries of other functions.

### Requirement 27: Keep the engine pure and add no package

**User Story:** As a maintainer, I want the new engine code pure and no new package, so that the engine guard passes and nothing is installed without my say.

#### Acceptance Criteria

1. THE Value_Printer and the Flip_Writer SHALL use no DOM, no Node APIs and no network AND SHALL import only relative paths, so that `tests/engine-guard.test.ts` passes.
2. THE Local_Server SHALL use only Node built in modules and the packages the Ghost Run folder already lists in `package.json`.
3. IF a task needs any package that `package.json` does not list, THEN THE feature SHALL ask the user to confirm the package with its name, the reason and its size before the install.

### Requirement 28: Pass the acceptance checks

**User Story:** As a maintainer, I want the stated end to end checks to pass, so that the slice is done.

#### Acceptance Criteria

1. WHEN `npm run local -- ../crosscheck-demo` runs, THE Local_Server SHALL serve the web app at `http://localhost:4317`.
2. WHEN a student on `topScores` in Local_Mode gives two answers like the `sort-numeric` ghost, THE Function_Screen SHALL show the Mirror.
3. WHEN the student then picks `My ghost's answer`, presses `Write the failing test` and presses `Write the files`, THE Local_Server SHALL create `tests/ghost-run/topScores.test.ts` and `.ghost-run/bugs/topScores.md` in crosscheck-demo.
4. THE Handoff_File for `topScores` SHALL hold at least one `THEN the system returns` line, at least one `THEN the system SHALL return` line and at least one `THEN the system SHALL CONTINUE TO return` line.
5. WHEN `npm test` runs in crosscheck-demo after the Test_File is written, THE written test SHALL fail on `topScores`.
6. WHEN the page runs under `npm run preview` with no Local_Server, THE Ghost_Answer_Screen SHALL offer `Show the failing test`.
7. THE slice SHALL pass `npm test`, `npx --no-install tsc -b` and `npm run lint` in the Ghost Run folder.
8. THE shipped code SHALL contain no `TODO`.
9. WHEN the student presses `Show the failing test` under `npm run preview` with no Local_Server, THE Function_Screen SHALL show the Test_File text and the Handoff_File text on the page, each in its own Copy_Box.
10. WHILE the page runs under `npm run preview` with no Local_Server, THE Function_Screen SHALL write no file.
