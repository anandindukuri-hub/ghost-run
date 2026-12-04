## Thu Dec 3, 2:00 PM to 5:45 PM (setup: Kiro, sandbox, steering, hooks)
- The line that shaped it: "Hooks see only file tool edits." I added it to tech.md after my first hook test came back empty.
- What surprised me: my first hook never ran. The folder wasn't trusted yet. Kiro had also made its edits with sed in the terminal, which a hook can't see. With str_replace the hook fired on both edits. The file path comes as JSON on the hook's input, not through {{filePath}}.
- Numbers: 2 log lines for 2 str_replace edits, none for the sed edits or my own saves. The engine guard blocked 2 of 2 tries to put a URL in src/engine. Credits left: 3,998 of 4,000.

## Thu Dec 3, 5:40 PM to Fri Dec 4, 4:10 AM (spec 1: run and grade)
- The spec line that shaped it: every run gets a fresh QuickJS context with a time limit and a 96 KB stack. A student's code can loop forever or recurse too deep and the page keeps working.
- What surprised me: the round trip property test found a real bug in Node 24's JSON.parse (nodejs/node#66916). Some escaped one character keys came back wrong. decode now reads JSON itself and a test guards the exact case.
- Numbers: tests passing 103, functions found 424 (155 run, 269 read), credits left 2325.