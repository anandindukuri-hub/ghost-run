## Thu Dec 3, 2:00 PM to 5:45 PM (setup: Kiro, sandbox, steering, hooks)
- The line that shaped it: "Hooks see only file tool edits." I added it to tech.md after my first hook test came back empty.
- What surprised me: my first hook never ran. The folder wasn't trusted yet. Kiro had also made its edits with sed in the terminal, which a hook can't see. With str_replace the hook fired on both edits. The file path comes as JSON on the hook's input, not through {{filePath}}.
- Numbers: 2 log lines for 2 str_replace edits, none for the sed edits or my own saves. The engine guard blocked 2 of 2 tries to put a URL in src/engine. Credits left: 3,998 of 4,000.

## Thu Dec 3, 5:40 PM to Fri Dec 4, 4:10 AM (spec 1: run and grade)
- The spec line that shaped it: every run gets a fresh QuickJS context with a time limit and a 96 KB stack. A student's code can loop forever or recurse too deep and the page keeps working.
- What surprised me: the round trip property test found a real bug in Node 24's JSON.parse (nodejs/node#66916). Some escaped one character keys came back wrong. decode now reads JSON itself and a test guards the exact case.
- Numbers: tests passing 103, functions found 424 (155 run, 269 read), credits left 2325.

## Fri Dec 4, 4:10 AM to 6:15 AM (spec 2: ghosts and the mirror)
- The spec line that shaped it: a ghost is named only when it fits at least two of the student's wrong answers. One wrong answer is a slip. Two that a single wrong rule explains are an idea.
- What surprised me: Run all Tasks marked the task 11 checkpoint done without stopping for my hand check. I ran those checks in the app afterward and they passed.
- Numbers: tests passing 302 (103 after spec 1). The analyzer proved 11 ghosts and dropped 28 across 424 CrossCheck functions. Run all Tasks took 95 minutes for 64 tasks on High. Credits left 1800. 

## Fri Dec 4, 6:15 AM to 8:00 AM (spec 3: local mode and the flip)
- The spec line that shaped it: the bug handoff uses the three sections of Kiro's Bugfix form (Current Behavior, Expected Behavior and Unchanged Behavior). The file Ghost Run writes is ready for a Kiro bugfix spec.
- What surprised me: one server test failed at random. The server answered a 1 MB upload with 413 and closed the connection while the test was still sending. Sometimes the reset beat the answer. Kiro changed the test to send only the size header. Kiro's own sandbox can't open a port. The server tests ran in Terminal instead: 10 of 10 runs passed.
- Numbers: tests passing 486 (302 after spec 2). Run all Tasks took 67 minutes for 53 tasks on High. Credits left 1400.

## Fri Dec 4, 8:00 AM to 10:05 AM (spec 4: the planted bug, the brief and the launch look)
- The spec line that shaped it: the planted bug screen says "This copy of <name> from <file> has one hidden change." Then: "Find an input where the copy and the code give different results."
- What surprised me: the planter changed one character. In listJoin it turned < 2 into <= 2. Two items are enough to catch it: the code says "a and b" and the planted copy says "ab".
- Numbers: tests passing 672 (486 after spec 3). Run all Tasks took 103 minutes for 91 tasks. Credits left 900.

## Fri Dec 4, 10:05 AM to 12:40 PM (spec 5: the website, the deploy and the final debugging pass)
- The spec line that shaped it: "Fix each fault by layout, never by hiding overflow or shrinking type."
- What surprised me: my own browser check found a fault the layout tests missed. In the 1978 room the single "The code's answer" button was a 44 px pill holding two lines. Its second line was grey on white at 2.4:1. The cause was a flex rule meant for the row of two choices. Kiro's fix took the contrast to 8.4:1 and a test now checks the height and the color. My commit guard also stopped the spec's own commit: the text of task 3.2 named my home folder path.
- Numbers: tests passing 842 on my Mac (672 after spec 4). Kiro's sandbox can't open a port, which fails 17 server tests there and skips 16. Run all Tasks took 134 minutes for 72 tasks, counting two stops for my checks. Credits left 390.