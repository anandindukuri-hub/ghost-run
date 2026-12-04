# Requirements Document

## Introduction

This feature is the second slice of Ghost Run. It adds the ghost: the student's wrong idea written as code, fitted from the student's wrong answers and shown beside the real code in the mirror. It builds on the first slice `run-and-grade` and keeps the room pack contract from structure.md unchanged. The `run-and-grade` slice is being built in another folder right now. This spec is designed against that slice's `requirements.md` and `design.md` in `.kiro/specs/run-and-grade/`. It uses the file names, types and function names written there, such as the types `Room`, `Ghost`, `DefenseBug` and `RuleId` in `src/engine/types.ts` with the fields `Room.outputs`, `Room.ghosts`, `Room.planted`, `Room.startHere`, `Room.codeAnswerOnly`, `Ghost.line` and `Ghost.outputs`. This folder holds only the spec documents. No code is written here. This slice fills the ghost and output fields that the first slice left empty and reads them in the player. No field is added to or removed from the contract.

The slice has five parts:

- Part A, ghost rules: a set of rules at `tools/ghosts.ts`, each a small function over the TypeScript AST that returns text splices for one changed spot, with a plain words card for each rule at `src/engine/rules.ts`.
- Part B, inputs that prove each ghost: generated candidate inputs at `tools/inputs.ts`, run through QuickJS inside Node, that pick the inputs and fill `Room.outputs` and `Ghost.outputs`.
- Part C, the fit and the next input: `src/engine/fit.ts`, which names the student's ghost from their wrong answers and picks the input that tells the ideas apart.
- Part D, the mirror: the player screens in `src/player` that show the ghost beside the code, the flip, the answers table and the finish banner.
- Part E, the 1978 room: a hand written pack at `public/examples/buggy-1978.json` with the `subtract` function and its two historical bug ghosts, shown in the 1978 terminal skin.

Out of scope for this slice: the brief, the mock defense, the MCP server, local mode, hooks and the failing test that `My ghost's answer` leads to. The next spec adds the test to the `My ghost's answer` screen.

### Build order for the tasks phase

The tasks phase must follow this order, which the user set:

1. Build the `sort-numeric` rule and the `or-precedence` rule first.
2. Build the inputs, the fit, the next input and the mirror on those two rules.
3. Build the 1978 room so it works end to end.
4. Build the answers table in its own task, after the 1978 room works and before the four extra rules.
5. Build the four extra rules in the last tasks, after the mirror works, in this order: `plus-adds` first because a planted demo function needs it, then `sort-copy`, then `slice-inclusive`, then `or-keeps-zero`.

## Glossary

- **Ghost_Rules**: the module at `tools/ghosts.ts`. Each rule is a small function over the TypeScript AST that finds the spots in one function where a common wrong idea would change the code and returns a text splice `{ line, before, after }` for one changed spot.
- **Rule_Cards**: the module at `src/engine/rules.ts` that holds, for each of the rule ids `sort-numeric`, `or-precedence`, `sort-copy`, `slice-inclusive`, `or-keeps-zero`, `plus-adds`, `buggy-1978` and `buggy-no-decrement`, the wrong idea in one sentence, the truth in one sentence and the fix, in plain words. The module also holds the room card text for The_1978_Room (Requirement 35.3).
- **Analyzer**: the Node tool at `tools/analyze.ts` from the first slice that reads a repo and writes a room pack. This slice extends the Analyzer to add ghosts and fill outputs.
- **Input_Generator**: the module at `tools/inputs.ts` that builds candidate inputs for a function, runs the real function and each ghost on them and chooses the inputs that prove each ghost.
- **Sandbox**: the engine module at `src/engine/sandbox.ts` from the first slice that runs a bundle inside QuickJS. In Node it runs through `tools/node-sandbox.ts` with the QuickJS wasmfile variant. Repo code runs only inside QuickJS, never in plain Node.
- **Grader**: the engine module at `src/engine/grade.ts` from the first slice that compares two decoded values with `grade(expected, answer)`.
- **Fitter**: the engine module at `src/engine/fit.ts` that provides `fit(...)` and `nextInput(...)`.
- **Function_Screen**: the player screen from the first slice that shows one function, takes a prediction and shows the grade. This slice extends it with the Next control, the next input flow, the Mirror and the Answers_Table.
- **Mirror**: the side by side view inside the Function_Screen that shows the real code under the label "The code" beside the ghost code under the label "Your ghost" once a ghost is named.
- **Answers_Table**: the table titled "Your answers so far" in the left half of the row under the code, which lists every input the student has answered on the function.
- **Flip**: the "Which one did you mean?" moment where the student picks "The code's answer" or "My ghost's answer".
- **Rerun_Test**: the test that reruns every pack in `public/examples` except `local-*.json` inside QuickJS and checks the stored outputs.
- **Test_Suite**: the vitest tests and fast-check properties from the first slice, extended for this slice.
- **Room pack**, **Room**, **Ghost**, **Bundle**, **Tier**: as defined in structure.md and used by the first slice.
- **Room.outputs**: the field on a Room that holds the real function's encoded result for each input, in input order.
- **Ghost.outputs**: the field on a Ghost that holds the ghost's encoded result for each input, in input order, with `null` where the ghost throws.
- **Ghost.line**: the field on a Ghost that holds the changed line in file numbering, the same numbering as `Room.line` and `Room.code`.
- **Ghost_Throw**: a run of a ghost's `bundle` on one input that ends in a Sandbox `RunResult` of any failure kind the first slice defines for `runInSandbox`: `"error"`, `"timeout"` or `"memory"`. Wherever this document says a ghost throws or threw on an input, that run is a Ghost_Throw. A ghost returns on an input when that run ends in a `RunResult` with `ok` set to `true`. Ghost_Throw covers ghost runs only and leaves the treatment of the real function's runs unchanged.
- **Candidate**: one generated argument value from the fixed candidate sets in Requirement 10, used to build argument lists.
- **Witness**: an input where the real function returns, the ghost also returns and the Grader reports the two results differ.
- **Idea_In_Play**: one of the ideas the Fitter still considers for a function: "knows the code" or a ghost that has not missed 2 of the student's answers on that function.
- **The_1978_Room**: the hand written room for `subtract` in `public/examples/buggy-1978.json`, shown in the 1978 terminal skin from quality.md. A Room is The_1978_Room when that Room holds a Ghost with the rule id `buggy-1978`. The Function_Screen uses this one test to choose the 1978 terminal skin and to show the room card, so the room pack contract gains no field.
- **Planted function**: a function whose Room has `planted` set to `true`.
- **Changed line**: the one line a rule rewrites, shown in the Mirror as one band across both panels.

## Requirements

### Requirement 1: Shape of a ghost rule

**User Story:** As a builder, I want each ghost rule to return a single text splice over the AST, so that every ghost is the same function with exactly one changed spot.

#### Acceptance Criteria

1. THE Ghost_Rules SHALL provide each rule as a function over the TypeScript AST that returns a splice with the fields `line`, `before` and `after`, where `before` is the text of the Changed line as written and `after` is the text of the Changed line after the one change.
2. THE Ghost_Rules SHALL set `line` to the file line of the Changed line, counted from 1, in the same numbering as `Room.line` and `Room.code`.
3. WHEN a rule's wrong idea applies at one or more spots in a function, THE Ghost_Rules SHALL return a splice that changes exactly one spot.
4. WHERE a rule's wrong idea applies at more than one spot in a function, THE Ghost_Rules SHALL change the first spot in source order.
5. WHERE a rule's wrong idea does not apply in a function, THE Ghost_Rules SHALL return no splice for that rule.
6. THE Ghost_Rules SHALL read the AST with the TypeScript compiler API and SHALL perform no type checking.

### Requirement 2: The sort-numeric rule

**User Story:** As a student, I want a ghost for the idea that sort compares numbers, so that I can see what sort without a comparator really does.

#### Acceptance Criteria

1. WHEN a function holds a call `x.sort()` with no comparator argument, THE Ghost_Rules SHALL apply the `sort-numeric` rule at that call.
2. WHEN the `sort-numeric` rule applies at a call `x.sort()`, THE Ghost_Rules SHALL write the Changed line with that call replaced by `x.sort((a, b) => a - b)`.
3. WHEN the Analyzer records `topScores` from `src/lib/leaderboard.ts` in the crosscheck-demo repo, where line 3 is `return scores.sort().reverse();`, THE Ghost_Rules SHALL set the `sort-numeric` ghost's `line` to 3.

### Requirement 3: The or-precedence rule

**User Story:** As a student, I want a ghost for the idea that the logical or applies only to the last term, so that I can see how the or really groups.

#### Acceptance Criteria

1. WHEN a function holds an expression of the form `a + b + c || d`, THE Ghost_Rules SHALL apply the `or-precedence` rule at that expression.
2. WHEN the `or-precedence` rule applies, THE Ghost_Rules SHALL write the Changed line with the expression rewritten so that the logical or binds only the last added term, as in `a + b + (c || d)`.

### Requirement 4: The sort-copy rule

**User Story:** As a student, I want a ghost for the idea that sort returns a sorted copy, so that I can see that sort changes the array in place.

#### Acceptance Criteria

1. WHEN a function uses the result of `x.sort(...)` as a value AND the same `x` is used again later in the function, THE Ghost_Rules SHALL apply the `sort-copy` rule at that call.
2. WHEN the `sort-copy` rule applies at a call `x.sort(...)`, THE Ghost_Rules SHALL write the Changed line with that call replaced by `[...x].sort(...)`.

### Requirement 5: The slice-inclusive rule

**User Story:** As a student, I want a ghost for the idea that slice includes the end, so that I can see which element slice leaves out.

#### Acceptance Criteria

1. WHEN a function holds a call `s.slice(a, b)` or `s.substring(a, b)` with two arguments, THE Ghost_Rules SHALL apply the `slice-inclusive` rule at that call.
2. WHEN the `slice-inclusive` rule applies AND the second argument is anything other than a negative number literal, including a name or an expression, THE Ghost_Rules SHALL write the Changed line with the second argument replaced by that argument plus 1, so that `s.slice(0, n)` becomes `s.slice(0, n + 1)`.
3. WHEN the `slice-inclusive` rule applies AND the second argument is the literal `-1`, THE Ghost_Rules SHALL write the Changed line with the call reduced to `s.slice(a)`.
4. WHEN the `slice-inclusive` rule applies AND the second argument is a negative number other than `-1`, THE Ghost_Rules SHALL write the Changed line with the second argument replaced by that argument plus 1.
5. WHEN the `slice-inclusive` rule adds 1 to a second argument that is neither a name nor a number literal, THE Ghost_Rules SHALL wrap that second argument in parentheses before adding 1.

### Requirement 6: The or-keeps-zero rule

**User Story:** As a student, I want a ghost for the idea that the logical or keeps 0 and the empty string, so that I can see that the or treats them as missing.

#### Acceptance Criteria

1. WHEN a function holds an expression `v || fallback`, THE Ghost_Rules SHALL apply the `or-keeps-zero` rule at that expression.
2. WHEN the `or-keeps-zero` rule applies at `v || fallback`, THE Ghost_Rules SHALL write the Changed line with that expression replaced by `v ?? fallback`.

### Requirement 7: The plus-adds rule

**User Story:** As a student, I want a ghost for the idea that plus adds numbers even when one side is a string, so that I can see when plus joins text instead.

#### Acceptance Criteria

1. WHEN a function holds an expression `a + b` where one side is a parameter typed string, a string literal or a template literal, THE Ghost_Rules SHALL apply the `plus-adds` rule at that expression.
2. WHEN the `plus-adds` rule applies at `a + b`, THE Ghost_Rules SHALL write the Changed line with that expression replaced by `Number(a) + Number(b)`.
3. THE Test_Suite SHALL include a test that the fixture function `partySize(adults: string, kids: string) { return adults + kids; }` gets a `plus-adds` ghost.

### Requirement 8: The Analyzer adds a ghost for each rule that applies

**User Story:** As a student, I want each applicable wrong idea added to a function as a runnable ghost, so that the mirror can run my idea beside the code.

#### Acceptance Criteria

1. WHEN a rule applies to a function during analysis, THE Analyzer SHALL add a Ghost to that function's Room with the rule id, the `line`, the `before` and the `after` from the Ghost_Rules splice.
2. WHEN the Analyzer adds a Ghost, THE Analyzer SHALL build that Ghost's `bundle` from the function source with the one splice applied, using the same bundling the Analyzer uses for the real function.
3. THE Analyzer SHALL build each Ghost's bundle so that the bundle sets `globalThis.__room` to the changed function.
4. WHEN two or more rules apply to one function, THE Analyzer SHALL add one Ghost per applicable rule and SHALL order the ghosts in the Room by the order the Analyzer adds them.
5. THE Analyzer SHALL set `Ghost.line` from the file numbering of the Changed line and SHALL not derive `Ghost.line` from the separately built bundle.

### Requirement 9: A plain words card for each rule

**User Story:** As a student, I want each wrong idea explained in plain words, so that the mirror can tell me the idea, the truth and the fix.

#### Acceptance Criteria

1. THE Rule_Cards SHALL hold, for each of the rule ids `sort-numeric`, `or-precedence`, `sort-copy`, `slice-inclusive`, `or-keeps-zero`, `plus-adds`, `buggy-1978` and `buggy-no-decrement`, the wrong idea in one sentence, the truth in one sentence and the fix, in plain words that follow quality.md.
2. THE Rule_Cards SHALL set the `sort-numeric` wrong idea to `sort() compares numbers.`, the `sort-numeric` truth to `JavaScript compares them as text.` and the `sort-numeric` fix to `Pass a compare function to sort numbers: sort((a, b) => a - b).`
3. THE Rule_Cards SHALL set the `or-precedence` wrong idea to `the || applies only to the last term.`, the `or-precedence` truth to `JavaScript does every + first and applies || to the whole sum.` and the `or-precedence` fix to `Put parentheses around the part || should cover: a + b + (c || d).`
4. THE Rule_Cards SHALL set the `sort-copy` wrong idea to `sort() returns a sorted copy and leaves x alone.`, the `sort-copy` truth to `sort() reorders x itself and returns that same array.` and the `sort-copy` fix to `Sort a copy when you need x unchanged: [...x].sort(...).`
5. THE Rule_Cards SHALL set the `slice-inclusive` wrong idea to `slice includes the end.`, the `slice-inclusive` truth to `slice(a, b) stops before index b and leaves it out.` and the `slice-inclusive` fix to `Add 1 to the end to include it: slice(a, b + 1).`
6. THE Rule_Cards SHALL set the `or-keeps-zero` wrong idea to `|| keeps 0 and empty strings.`, the `or-keeps-zero` truth to `|| treats 0 and empty strings as missing and uses the fallback.` and the `or-keeps-zero` fix to `Use ?? to keep 0 and empty strings: v ?? fallback.`
7. THE Rule_Cards SHALL set the `plus-adds` wrong idea to `+ adds numbers even when one side is a string.`, the `plus-adds` truth to `When either side is a string, + joins them as text: "2" + "1" is "21".` and the `plus-adds` fix to `Turn both sides into numbers first: Number(a) + Number(b).`
8. THE Rule_Cards SHALL set the `buggy-1978` wrong idea to `take the smaller digit from the bigger one in every column.`, the `buggy-1978` truth to `Real subtraction borrows from the next column when the top digit is smaller.` and the `buggy-1978` fix to `Add 10 to the top digit and take 1 from the next column.`
9. THE Rule_Cards SHALL set the `buggy-no-decrement` wrong idea to `a borrow only adds 10 to the top digit.`, the `buggy-no-decrement` truth to `The 10 comes from the next column, which then has 1 less.` and the `buggy-no-decrement` fix to `After you add the 10, take 1 from the next column.`
10. THE Rule_Cards SHALL use no em dash, no en dash and no comma directly before "and" or "or".

### Requirement 10: Generate candidate inputs for simple functions

**User Story:** As a student, I want Ghost Run to try many inputs on a function, so that it can find the inputs that tell a ghost from the code.

#### Acceptance Criteria

1. WHERE a function has one to three parameters AND every parameter type is number, string, boolean or an array of one of those, THE Input_Generator SHALL generate candidate argument lists for that function.
2. THE Input_Generator SHALL use the number candidates `0`, `1`, `-1`, `2`, `9`, `10` and `0.5`.
3. THE Input_Generator SHALL use the string candidates `""`, `"a"`, `"Ana"`, `"wait..."` and `"7 PM"`.
4. THE Input_Generator SHALL use the boolean candidates `true` and `false`.
5. THE Input_Generator SHALL use the array candidates `[]`, `[1]`, `[10, 9, 2]`, `[100, 25, 3]`, `[5, 40, 300]`, `[1, 10, 2]`, `[3, 1, 2]` and `[0, 5]`.
6. WHEN a function has one parameter, THE Input_Generator SHALL build one argument list for each candidate of that parameter's type.
7. WHEN a function has two or three parameters, THE Input_Generator SHALL build one argument list for every combination of the first 4 candidates of each parameter's type.
8. THE Input_Generator SHALL build at most 64 generated argument lists for a function.

### Requirement 11: Functions without generated candidates keep only prepared inputs

**User Story:** As a student, I want functions Ghost Run cannot generate inputs for to keep the inputs I prepared, so that those functions still have the inputs I chose.

#### Acceptance Criteria

1. WHERE a function does not meet the parameter rule in Requirement 10, THE Input_Generator SHALL use only the prepared inputs from `examples/inputs/<repo folder name>.json` for that function.
2. THE Input_Generator SHALL read the prepared inputs the same way the first slice reads them.

### Requirement 12: Run the real function and each ghost in QuickJS

**User Story:** As a maintainer, I want every input run through the sandbox, so that the outputs come from running code and never from a server or plain Node.

#### Acceptance Criteria

1. THE Input_Generator SHALL run the real function and each ghost on every input inside QuickJS through `tools/node-sandbox.ts` and SHALL never run repo code in plain Node.
2. WHEN running a generated input, THE Input_Generator SHALL use a budget of 200 ms for that run.
3. THE Input_Generator SHALL use only the inputs where the real function returns.
4. IF the real function does not return on an input, THEN THE Input_Generator SHALL drop that input.

### Requirement 13: Prove each ghost with two witnesses

**User Story:** As a student, I want a ghost kept only when at least two inputs separate it from the code, so that every ghost shown is a real difference.

#### Acceptance Criteria

1. THE Input_Generator SHALL count an input as a Witness for a ghost WHEN the real function returns on that input, the ghost returns on that input AND the Grader reports the two results differ.
2. WHERE a ghost has 2 or more Witnesses among all the inputs tried for the function, THE Input_Generator SHALL pass that ghost on to the choice of kept inputs in Requirement 15, so that the check on the kept inputs in Requirement 15.11 decides whether that ghost stays in the Room.
3. WHERE a function meets the parameter rule in Requirement 10, WHEN a ghost of that function has fewer than 2 Witnesses from the generated candidates, THE Input_Generator SHALL draw 200 more argument lists with fast-check's `sample()` from the parameter types, using the seed `20261204`.
4. WHEN the Input_Generator draws the 200 more argument lists, THE Input_Generator SHALL add the shortest new Witnesses for that ghost.
5. IF a ghost still has fewer than 2 Witnesses after the 200 more argument lists, THEN THE Input_Generator SHALL drop that ghost.
6. WHERE a function does not meet the parameter rule in Requirement 10, THE Input_Generator SHALL skip the draw of 200 more argument lists for that function, so that the rule on Witnesses among the kept inputs in Requirement 15 alone decides which ghosts of that function are kept.

### Requirement 14: A function that fails on every input becomes read

**User Story:** As a student, I want a function that cannot run on any of its inputs marked as one Ghost Run can only show, so that the list stays honest.

#### Acceptance Criteria

1. IF a function has one or more inputs AND every run of the real function on its inputs ends in a Sandbox `RunResult` of the kind `"error"`, `"timeout"` or `"memory"`, THEN THE Analyzer SHALL set that function's Tier to `"read"`.
2. WHEN the Analyzer sets a function to `"read"` under Requirement 14.1, THE Analyzer SHALL write the plain message of the first failure as the reason in the `why` field, where the first failure is the failure on the first input in input order and input order for that function is the prepared inputs in file order followed by the generated candidate argument lists in the order the Input_Generator built them.

### Requirement 15: Choose up to eight inputs per room and store the outputs

**User Story:** As a student, I want each function to keep a small ordered set of inputs with their results, so that the screen can grade, show ghosts and pick the next input.

#### Acceptance Criteria

1. THE Input_Generator SHALL keep at most 8 inputs for a room.
2. THE Input_Generator SHALL order the kept inputs as prepared inputs first, then Witnesses, then inputs where every ghost agrees with the code.
3. THE Input_Generator SHALL store the real function's encoded result for each kept input as `Room.outputs`, in input order.
4. THE Input_Generator SHALL store each ghost's encoded result for each kept input as that ghost's `Ghost.outputs`, in input order.
5. WHERE a ghost's run on a kept input is a Ghost_Throw, THE Input_Generator SHALL store `null` at that input's position in the ghost's `Ghost.outputs`.
6. THE Input_Generator SHALL encode every stored result the same way a result is encoded in the first slice.
7. THE Input_Generator SHALL keep each input at most once.
8. WHEN an input is both a prepared input and a Witness, THE Input_Generator SHALL keep that input once, in its place among the prepared inputs.
9. WHEN the Input_Generator fills the Witness places among the kept inputs, THE Input_Generator SHALL give every ghost 2 Witnesses among the kept inputs before any ghost gets a third Witness.
10. WHEN the Input_Generator counts a ghost's Witnesses toward that ghost's 2, THE Input_Generator SHALL count the Witnesses already among the prepared inputs.
11. WHEN the Input_Generator has chosen the kept inputs for a room AND a ghost has fewer than 2 Witnesses among those kept inputs, THE Input_Generator SHALL drop that ghost from the Room and SHALL store no `Ghost.outputs` for that ghost.
12. WHEN the Grader reports the argument lists of two inputs equal, THE Input_Generator SHALL treat the two inputs as the same input in Requirement 15.7 and Requirement 15.8.
13. WHEN the 8 places for kept inputs in Requirement 15.1 run out before every ghost has 2 Witnesses among the kept inputs, THE Input_Generator SHALL give 2 Witnesses to the ghosts earlier in the room's order first.

### Requirement 16: Extend the summary line

**User Story:** As a demo host, I want the summary line to report the ghost work and the run cost, so that I can see what the analysis did at a glance.

#### Acceptance Criteria

1. WHEN the Analyzer finishes, THE Analyzer SHALL add to the summary line the count of ghosts proven and the count of ghosts dropped.
2. WHEN the Analyzer finishes, THE Analyzer SHALL add to the summary line the QuickJS load time, the count of sandbox runs and the total seconds those runs took.
3. THE Analyzer SHALL keep every count the first slice's summary line already reports.
4. THE Analyzer SHALL include in the count of ghosts dropped the ghosts whose bundle fails to build, the ghosts dropped under Requirement 13 after the 200 more argument lists, the ghosts dropped under Requirement 15 for having fewer than 2 Witnesses among the kept inputs and the ghosts of a function the Analyzer sets to `"read"` under Requirement 14.
5. THE Analyzer SHALL count as proven only the ghosts that remain in a Room after the Input_Generator has chosen the kept inputs for that Room, so that the count of ghosts proven plus the count of ghosts dropped equals the count of ghosts the rules found, which is one ghost for each rule that applies to a function under Requirement 8.1, counted before any drop under Requirement 13, Requirement 15 or Requirement 37.
6. WHEN a ghost meets more than one of the drop reasons in Requirement 16.4, THE Analyzer SHALL count that ghost once in the count of ghosts dropped.

### Requirement 17: Rerun the committed packs to check the stored outputs

**User Story:** As a maintainer, I want a test that reruns the committed packs, so that a stored output or a ghost that no longer matches is caught.

#### Acceptance Criteria

1. THE Rerun_Test SHALL rerun every pack in `public/examples` except the packs whose names start with `local-`.
2. THE Rerun_Test SHALL run every rerun inside QuickJS.
3. WHERE a room has no `outputs`, THE Rerun_Test SHALL skip that room.
4. IF a reran result differs from its stored `Room.outputs` for an input, THEN THE Rerun_Test SHALL fail.
5. IF a ghost differs from its real function on fewer than 2 of the stored inputs, THEN THE Rerun_Test SHALL fail.
6. WHEN the Rerun_Test reruns a room, THE Rerun_Test SHALL also rerun the bundle of every ghost of that room on every stored input inside QuickJS.
7. IF a ghost's reran result differs from that ghost's `Ghost.outputs` for an input, where `null` means a Ghost_Throw, THEN THE Rerun_Test SHALL fail.
8. IF a ghost's `Ghost.outputs` holds `null` for an input AND the ghost returns on that input, THEN THE Rerun_Test SHALL fail.
9. IF a ghost's `Ghost.outputs` holds a result for an input AND the ghost's rerun on that input is a Ghost_Throw, THEN THE Rerun_Test SHALL fail.
10. WHEN the Rerun_Test reruns `public/examples/buggy-1978.json`, THE Rerun_Test SHALL confirm from the QuickJS runs that the real function returns `115`, `35`, `399` and `72`, that the `buggy-1978` ghost returns `125`, `45`, `401` and `88` and that the `buggy-no-decrement` ghost returns `125`, `45`, `409` and `82` on the four inputs in order.

### Requirement 18: Record each attempt

**User Story:** As a student, I want each of my answers recorded with the code's result and every ghost's result, so that the fit and the table use the same facts.

#### Acceptance Criteria

1. WHEN a student answers an input on a function, THE Function_Screen SHALL record the input, the student's answer, the real result and every ghost's result on that input.
2. THE Function_Screen SHALL read each ghost's result for an input from that ghost's `Ghost.outputs` at the input's position.

### Requirement 19: Fit a ghost from the wrong answers

**User Story:** As a student, I want Ghost Run to name my wrong idea only when one idea clearly fits, so that the mirror shows the idea I actually hold.

#### Acceptance Criteria

1. THE Fitter SHALL count a ghost as fitting WHEN the ghost matches at least 2 of the student's wrong answers on the function exactly by the Grader AND at most 1 wrong answer on the function is one the ghost does not explain.
2. WHEN exactly one ghost fits, THE Fitter SHALL return that ghost from `fit(...)`.
3. WHEN two or more ghosts fit, THE Fitter SHALL return `"split"` from `fit(...)`.
4. WHEN no ghost fits, THE Fitter SHALL return `"none"` from `fit(...)`.
5. THE Fitter SHALL treat an answer as wrong WHEN the Grader reports the answer differs from the real result on that input.

### Requirement 20: Keep the ideas in play and pick the next input

**User Story:** As a student, I want the next input chosen to tell apart the ideas that still fit, so that each question I answer narrows things down.

#### Acceptance Criteria

1. THE Fitter SHALL treat the ideas in play for a function as "knows the code" together with every ghost of the function, minus any ghost that missed 2 of the student's answers on that function.
2. THE Fitter SHALL treat a ghost as having missed an answer WHEN the ghost's result on that input differs from the student's answer on that input by the Grader.
3. WHEN `nextInput(...)` is called, THE Fitter SHALL group the ideas in play by their result on each unused input, read from `Room.outputs` and `Ghost.outputs` and grouped with the Grader.
4. THE Fitter SHALL score each unused input as the sum over its answer groups of the group size divided by the count of ideas in play, times the base two logarithm of the group size.
5. THE Fitter SHALL return from `nextInput(...)` the unused input with the lowest score.
6. WHEN two or more unused inputs tie for the lowest score, THE Fitter SHALL return the input that comes earlier in input order.
7. WHEN no unused input is left, THE Fitter SHALL return `null` from `nextInput(...)`.

### Requirement 21: Prove the fit and the next input with properties

**User Story:** As a maintainer, I want properties that pin the fit and the next input, so that the behavior stays correct across many simulated students.

#### Acceptance Criteria

1. THE Test_Suite SHALL include a fast-check property that a simulated student who always answers like a ghost G gets G named after 2 inputs that separate G from the other ideas.
2. THE Test_Suite SHALL include a fast-check property that a simulated student who always answers right never gets a ghost named.
3. THE Test_Suite SHALL include a fast-check property that `nextInput(...)` never returns an input the student has already answered.

### Requirement 22: Move through the inputs on a function

**User Story:** As a student, I want to start on the first input and move to the next one after I answer, so that I work through the function one input at a time.

#### Acceptance Criteria

1. WHEN the Function_Screen opens a function, THE Function_Screen SHALL show the room's first input.
2. WHEN a student has answered the current input, THE Function_Screen SHALL show a "Next" control.
3. WHEN a student presses the "Next" control, THE Function_Screen SHALL move to the input that `nextInput(...)` returns.
4. WHEN a student presses Enter after answering AND the Flip is not open, THE Function_Screen SHALL move to the input that `nextInput(...)` returns.
5. WHEN `nextInput(...)` picked the current input AND 2 or more ghosts are in play, THE Function_Screen SHALL show `Picked to tell apart the wrong ideas that fit your answers so far.` under the input.
6. WHEN `nextInput(...)` returns `null`, THE Function_Screen SHALL show `That was the last input for this function.`

### Requirement 23: Handle a function with no inputs and a changed prepared result

**User Story:** As a student, I want a clear message when a function has no inputs or when its result changed since it was prepared, so that I am never graded against a stale value.

#### Acceptance Criteria

1. WHERE a function has no stored inputs, THE Function_Screen SHALL show `No inputs for this function yet.` and SHALL show no answer box.
2. WHEN a live real result differs from the `Room.outputs` for the current input, THE Function_Screen SHALL show `This function gave a different answer here than when it was prepared.` and SHALL grade nothing.

### Requirement 24: Show the mirror when a ghost is named

**User Story:** As a student, I want the real code and my ghost shown side by side with the one changed line lit, so that I can see my wrong idea as code beside the real code.

#### Acceptance Criteria

1. WHEN `fit(...)` names a ghost, THE Function_Screen SHALL show the Mirror.
2. THE Mirror SHALL show the real code on the left under the label `The code`.
3. THE Mirror SHALL show the ghost code drawn faint on the right under the label `Your ghost` with the ghost glyph.
4. THE Mirror SHALL show the badge `Split at line N` in the ghost panel's label, where N is `Ghost.line` in the file numbering both panels use.
5. WHEN the named ghost is the `sort-numeric` ghost of `topScores`, THE Mirror SHALL show the badge `Split at line 3`.
6. THE Mirror SHALL show the Changed line as one band across both panels.
7. THE Mirror SHALL number both panels' lines from `Room.line`.
8. THE Mirror SHALL show the input, the real result and the ghost's result.
9. THE Mirror SHALL show the rule card for the named ghost in the form `Your ghost:` then the wrong idea then the truth, as in `Your ghost: sort() compares numbers. JavaScript compares them as text.`
10. THE Mirror SHALL follow "The race look" in quality.md and SHALL use only the tokens in quality.md.

### Requirement 25: Show how well the idea fits

**User Story:** As a student, I want to see how many of my wrong answers the idea explains, so that I trust the ghost Ghost Run named.

#### Acceptance Criteria

1. WHEN the Mirror shows a named ghost, THE Mirror SHALL show under the rule card `This idea fits <matched> of your <wrong> wrong answers.` with the real count of answers the ghost matched as <matched> and the real count of wrong answers on the function as <wrong>.

### Requirement 26: Offer the flip

**User Story:** As a student, I want to say which answer I meant, so that Ghost Run either helps me beat the ghost or files the bug.

#### Acceptance Criteria

1. WHEN the Mirror shows a named ghost on a room that is not `codeAnswerOnly`, THE Function_Screen SHALL show the question `Which one did you mean?` above two buttons.
2. THE Function_Screen SHALL show a button `The code's answer` with the one line `The code is right. Beat my ghost on two more inputs.` under it.
3. THE Function_Screen SHALL show a button `My ghost's answer` with the one line `The code has the bug. Get the failing test.` under it.
4. WHERE the room is `codeAnswerOnly`, THE Function_Screen SHALL show only the button `The code's answer` with its one line AND SHALL show no question.
5. WHILE the flip buttons show, THE Function_Screen SHALL hide the "Next" control.
6. WHILE the flip buttons show, THE Function_Screen SHALL not move to the next input on Enter until the student picks a button.
7. WHEN 2 or more of the student's answers were wrong AND no ghost is left in play, THE Function_Screen SHALL show `No single wrong idea explains this. Here is what the code does.` and SHALL show the real result.

### Requirement 27: Beat the ghost or file the bug

**User Story:** As a student, I want "The code's answer" to let me beat the ghost and "My ghost's answer" to start the bug, so that each choice leads somewhere real.

#### Acceptance Criteria

1. WHEN a student picks `The code's answer`, THE Function_Screen SHALL start "Beat your ghost" on two inputs where the ghost and the code disagree, with inputs the student has not answered first.
2. WHEN a student answers both "Beat your ghost" inputs correctly, THE Function_Screen SHALL show the "Ghost beaten" finish banner from quality.md.
3. WHEN a student picks `My ghost's answer`, THE Function_Screen SHALL open a screen that shows `Then the code holds your wrong idea too.` with the ghost's Changed line.
4. THE Function_Screen SHALL leave the failing test on the `My ghost's answer` screen to the next spec.

### Requirement 28: List the answers so far

**User Story:** As a student, I want a table of every input I answered on this function, so that I can see my answers beside the code's answers.

#### Acceptance Criteria

1. THE Answers_Table SHALL sit in the left half of the row under the code, under the result, with the title `Your answers so far`.
2. THE Answers_Table SHALL list every input the student has answered on the function, from the first answer on, with the newest answer last.
3. THE Answers_Table SHALL show the columns `Input`, `You` and `The code`.
4. THE Answers_Table SHALL show in the `Input` column the argument values without the outer brackets.
5. THE Answers_Table SHALL show in the `You` cell the `Right` mark for a right answer and the `Not quite` mark for a wrong answer.
6. THE Answers_Table SHALL add a row only for an input the student has answered.
7. THE Answers_Table SHALL show no result for an input before the student answers it.
8. THE Answers_Table SHALL draw its cells in the text font.

### Requirement 29: Add a column for each wrong idea

**User Story:** As a student, I want each wrong idea shown as its own column once I get one wrong, so that I can see which idea matches my answers.

#### Acceptance Criteria

1. WHEN the student has given at least one wrong answer on the function, THE Answers_Table SHALL add one column for each ghost of the function, in the room's order, up to 4 ghost columns.
2. THE Answers_Table SHALL head the ghost columns `Wrong idea 1`, `Wrong idea 2` and so on in the room's order.
3. WHEN the Answers_Table shows one or more ghost columns, THE Answers_Table SHALL show the muted line `Each wrong idea runs as code on your inputs.` under the table.
4. WHEN `fit(...)` has named a ghost, THE Answers_Table SHALL head that ghost's column `Your ghost`.
5. THE Answers_Table SHALL show in a ghost cell that ghost's result for the row's input as stored with the attempt.
6. WHERE a ghost's run on the row's input was a Ghost_Throw, THE Answers_Table SHALL show `Error` in that ghost cell.
7. WHEN a ghost cell's result equals the student's answer for that row by the Grader, THE Answers_Table SHALL show the ghost glyph in that cell and SHALL read `matches your answer` to a screen reader.
8. WHERE a ghost has left the ideas in play, THE Answers_Table SHALL keep that ghost's column dimmed with the words `Ruled out` under its name.

### Requirement 30: Keep the table small and the screen fit

**User Story:** As a student on a laptop, I want the table to stay small and the screen to fit, so that the function screen never scrolls the page during a demo.

#### Acceptance Criteria

1. THE Answers_Table SHALL show up to 5 rows and SHALL scroll inside itself with the newest row in view.
2. WHILE the Answers_Table is open, THE Function_Screen SHALL fit the windows named in the Layout section of quality.md with no page scrolling.

### Requirement 31: Show the planted label and keep the word function

**User Story:** As a student, I want a planted function marked and the word function used everywhere, so that the screen is honest and reads plainly.

#### Acceptance Criteria

1. WHERE a function's Room has `planted` set to `true`, THE Function_Screen SHALL show the label `Planted for the demo` next to that function's name.
2. THE Function_Screen SHALL use the word "function" on screen and SHALL never use the word "room", except for the name "the 1978 room".

### Requirement 32: Ship the 1978 room by hand

**User Story:** As a demo host, I want the 1978 room committed as a hand written pack in the 1978 terminal skin, so that the historical subtraction bugs show without the Analyzer.

#### Acceptance Criteria

1. THE feature SHALL create `public/examples/buggy-1978.json` by hand as a room pack that matches the `RoomPack` type in structure.md.
2. THE_1978_Room SHALL use the 1978 terminal skin from quality.md.
3. THE_1978_Room SHALL hold the function `subtract(a, b)` that works column by column with borrowing.
4. THE_1978_Room SHALL write `subtract` in at most 12 lines of at most 44 characters each.
5. THE_1978_Room SHALL write the whole borrow, which adds 10 to the current digit and takes 1 from the next column, on one line.
6. THE_1978_Room SHALL set the room `codeAnswerOnly` to `true` and the room `startHere` to `true`.
7. THE_1978_Room SHALL carry a real `bundle` for `subtract` that sets `globalThis.__room` to `subtract` in the same way as every other Bundle.
8. WHERE a function's Room holds a Ghost with the rule id `buggy-1978`, THE Function_Screen SHALL show that function in the 1978 terminal skin from quality.md.
9. THE_1978_Room SHALL set the room `tier` to `"run"`.

### Requirement 33: The two 1978 ghosts

**User Story:** As a student, I want the two historical subtraction bugs as ghosts that each change one line, so that the mirror shows a single band for each.

#### Acceptance Criteria

1. THE_1978_Room SHALL hold two ghosts in this order: first the ghost with rule id `buggy-1978`, then the ghost with rule id `buggy-no-decrement`.
2. THE `buggy-1978` ghost SHALL subtract the smaller digit from the larger digit in each column instead of borrowing, by swapping the two digits on the borrow line.
3. THE `buggy-no-decrement` ghost SHALL add 10 to the top digit but never take 1 from the next column, by keeping the add 10 and dropping the take 1 on the borrow line.
4. THE `buggy-1978` ghost SHALL change only the borrow line.
5. THE `buggy-no-decrement` ghost SHALL change only the borrow line.
6. THE Mirror SHALL show one band for each 1978 ghost.
7. THE_1978_Room SHALL carry a real `bundle` for each of the two ghosts that sets `globalThis.__room` to that ghost's changed `subtract` in the same way as every other Bundle.

### Requirement 34: The 1978 inputs and stored results

**User Story:** As a student, I want the 1978 room to carry fixed inputs and results, so that the room grades and shows ghosts without running the Analyzer.

#### Acceptance Criteria

1. THE_1978_Room SHALL hold the inputs `[143, 28]`, `[52, 17]`, `[400, 1]` and `[81, 9]` in that order.
2. THE_1978_Room SHALL store the real results `115`, `35`, `399` and `72` as `Room.outputs` for those four inputs in order.
3. THE_1978_Room SHALL store the `buggy-1978` ghost results `125`, `45`, `401` and `88` as that ghost's `Ghost.outputs` for those four inputs in order.
4. THE_1978_Room SHALL store the `buggy-no-decrement` ghost results `125`, `45`, `409` and `82` as that ghost's `Ghost.outputs` for those four inputs in order.
5. THE_1978_Room SHALL encode every stored result the same way a result is encoded in the first slice.

### Requirement 35: The 1978 room card

**User Story:** As a student, I want the 1978 room to explain the BUGGY study, so that I understand why I should answer like the child who made the mistake.

#### Acceptance Criteria

1. WHILE no ghost is named in THE_1978_Room, THE Function_Screen SHALL show the room's own card in the rule card's place.
2. THE room card for THE_1978_Room SHALL read `In 1978 BUGGY (Brown and Burton) found the rules behind children's subtraction mistakes. One child takes the smaller digit from the bigger one in every column: 400 minus 1 becomes 401. Try it: answer like that child. Ghost Run runs each wrong rule as code and finds yours.`
3. THE Rule_Cards SHALL hold the text of the room card for THE_1978_Room in `src/engine/rules.ts`, with the rule cards.
4. THE feature SHALL keep the room card text out of the room pack, so that the `RoomPack`, `Room` and `Ghost` types in structure.md gain no field.
5. WHERE a function's Room holds a Ghost with the rule id `buggy-1978`, WHILE no ghost is named on that function, THE Function_Screen SHALL show the room card for THE_1978_Room in the rule card's place.

### Requirement 36: Pass the acceptance checks

**User Story:** As a maintainer, I want the stated end to end checks to pass, so that the slice is done.

#### Acceptance Criteria

1. WHEN the crosscheck-demo repo is reanalyzed, THE Analyzer SHALL add ghosts to the functions where rules apply AND SHALL print on the summary line the count of ghosts proven and the count of ghosts dropped.
2. WHEN the crosscheck-demo repo is reanalyzed, THE Analyzer SHALL give `topScores` a `sort-numeric` ghost with at least 2 Witnesses.
3. WHEN a student answers `[10, 9, 2]` for the input `[10, 9, 2]` on `topScores` then answers `[100, 25, 3]` for the next input `[100, 25, 3]`, THE Function_Screen SHALL open the Mirror with the sort line lit and the badge `Split at line 3`.
4. WHEN a student on that Mirror picks `The code's answer` and answers both "Beat your ghost" inputs correctly, THE Function_Screen SHALL show the "Ghost beaten" finish banner.
5. WHEN a student answers `[10, 9, 2]` then `[100, 25, 3]` on `topScores`, THE Function_Screen SHALL show `Which one did you mean?` above the two buttons AND SHALL keep the "Next" control hidden until the student picks a button.
6. WHEN a student answers `125` for `143 - 28` in THE_1978_Room, THE Function_Screen SHALL make `400 - 1` the next input with the line `Picked to tell apart the wrong ideas that fit your answers so far.` under it.
7. WHEN a student then answers `401` in THE_1978_Room, THE Function_Screen SHALL show the `buggy-1978` ghost and SHALL offer only `The code's answer`.
8. WHEN a student has answered `[10, 9, 2]` then `[100, 25, 3]` on `topScores`, THE Answers_Table SHALL show both rows with the ghost glyph in the `Your ghost` column.
9. WHEN a student has answered `125` in THE_1978_Room, THE Answers_Table SHALL show `Wrong idea 1` and `Wrong idea 2` both matching `125`.
10. WHEN a student has then answered `401` in THE_1978_Room, THE Answers_Table SHALL show only `Wrong idea 1` matching `401` AND SHALL head that column `Your ghost`.
11. THE slice SHALL pass `npm test`, `npx --no-install tsc -b` and `npm run lint`.
12. THE shipped code SHALL contain no `TODO`.

### Requirement 37: Drop ghosts that cannot be proven

**User Story:** As a student, I want a ghost that cannot be built or run left out of the function, so that every ghost shown runs as code beside the real code.

#### Acceptance Criteria

1. WHEN a ghost's bundle fails to build, THE Analyzer SHALL drop that ghost and SHALL add no Ghost for that ghost to the Room.
2. WHEN the Analyzer sets a function to `"read"` under Requirement 14, THE Analyzer SHALL drop every ghost of that function.
3. WHEN the Analyzer drops a ghost under Requirement 37.1 or Requirement 37.2, THE Analyzer SHALL count that ghost in the count of ghosts dropped in Requirement 16.4.
4. WHEN the Analyzer drops a ghost under Requirement 37.1 or Requirement 37.2, THE Analyzer SHALL continue with the other ghosts and the other functions.
