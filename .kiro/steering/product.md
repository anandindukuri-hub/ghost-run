---
inclusion: always
---

# Ghost Run: product

Ghost Run runs your wrong idea beside your real code; when your idea was what you meant, it files the bug.

## Who it is for
A CS student who built a project with AI and must explain it soon: a hackathon demo, an internship interview, an oral exam or a code review.

## The loop
1. Open a project. Ghost Run lists the functions it can run safely, most used first. For every other function it says why not in plain words ("needs a browser", "calls the network", "uses a package").
2. Predict. It shows a real input. The student types what comes back as a JavaScript value. The function runs in a sandbox and an exact match grades the answer.
3. Meet your ghost. When two wrong answers on a function share one wrong idea from the rule list, Ghost Run shows that idea as code: the same function with one changed line, beside the real code, with the changed line lit and both results shown.
4. One question: "Which one did you mean?"
   - "The code's answer": the student beats the ghost on two new inputs where the ghost and the code disagree.
   - "My ghost's answer": the code holds the student's wrong idea too. Ghost Run writes a failing test from the student's answer and a handoff file for a Kiro Bugfix spec.
5. Mock defense: a few questions on the weakest functions (predict, expose a planted bug with one input), then a one page brief where every line links to the run that proves it.

## Rules that never bend
- No model grades anything. Every grade comes from running code in the QuickJS sandbox.
- Repo code never runs on a server or in plain Node. It runs only inside QuickJS (in the browser Worker or in QuickJS inside Node when picking inputs).
- Say what is real. A planted bug says "Planted for the demo". A function we cannot run says why. Simulated things are labeled.
- "The code is wrong" appears only when a test written from the student's chosen answer fails on the code or when an existing project test fails on the code.
- Never store or show absolute paths, user names or anything outside the analyzed repo. Paths are repo relative.

## Words we use (and nothing else)
- ghost: the student's wrong idea written as code (one changed spot). Never "doppelganger".
- mirror: the side by side view of the real code and the ghost.
- flip: the "Which one did you mean?" moment.
- brief: the one page result of a mock defense.
- room: the word in code and data for one function the student can be asked about. On screen always say "function", except for "the 1978 room".

## Out of scope for this build
Line by line stepping, Python, timed review schedules, accounts, databases, any AI model inside the product, a server that loads public repos.