---
inclusion: always
---

# Ghost Run: quality bar

## Words on screen
- Plain words a first year student understands. Short sentences.
- No em dashes or en dashes anywhere in the UI or docs. No comma directly before "and" or "or".
- Every result says what happened with the real values, never a score. Example: "You said [10, 9, 2]. The code returned [9, 2, 10]."
- Show invisible characters in values (a non breaking space shows as a visible marker) so a grade is never a surprise.
- The two sides always have the same names: "The code" and "Your ghost". Use them on the mirror's panels and in every result.
- No dead buttons. Until the sandbox says ready, Check is disabled and reads "Starting the sandbox…". A run that takes longer than half a second shows "Running…" until it ends.

## Design tokens (use these and nothing else)
- Colors: background #0e1014, panel #171a21, raised #1f2430, text #e8e6e3, muted #9aa0a6, accent #8ab4f8 (the ghost and links), right #4fa3ff with a check mark and the word Right, wrong #f5a524 with a cross mark and the words Not quite. The ghost panel is the same code with a dashed border. Its text is drawn at 55 percent opacity except the changed line, which stays at full strength. Fade the text, never the whole panel. The band and the badge then stay bright.
- Type: system UI font for text, ui-monospace for code. Sizes 16, 20, 28 and 48 px. Code at 16 px with line height 1.5.
- Code is one color: the text color, with muted line numbers. No syntax colors. The band is the only color in the code.
- Spacing 8, 16, 24 and 40 px. Corner radius 8 px.
- The changed line in the mirror is one band across both panels in the accent color at 20 percent opacity. Above 900 px, build the mirror as one grid of rows (line number, real line, ghost line) so both sides always line up and scroll together. Code lines never wrap. Each side holds at least 50 characters at 1152 px wide, the home page's replay too. A longer line scrolls the whole mirror sideways.
- Under 900 px wide, the mirror's two panels stack.

## Layout (laptop first)
- Judges and the video use a laptop. With the mirror and the question both open, the function screen fits with no page scrolling in a 1152 by 720 window (the video's browser in full screen at 150 percent zoom) and in a 1440 by 800 window (a judge's laptop). It also fits 1920 by 1080. On the function screen use 16 px between parts and 8 px inside them. On a window 800 px tall or less the mirror shows up to 6 code lines around the changed line. If a screen still does not fit, as on a phone, the page scrolls as usual. Never hide overflow or shrink type to make it fit. Content sits at the top: on a taller window the free space stays at the bottom, where the video's captions go.
- On the function screen, the function list folds into a "Functions" button beside the function's name at every width. Wherever the list shows, it scrolls inside itself.
- The function screen, top to bottom: the function's name and file, then the code (the mirror once a ghost is named), then one row. The row's left half holds the input asked as a call, like "What does topScores([10, 9, 2]) return?", then the answer box, Check and Next on one row, then the result and the grader's where on one line. Its right half holds the rule card, the question and the buttons once a ghost is named. Before that it holds a room's own card when the room has one (the 1978 room).
- Code shows up to 12 lines and scrolls inside itself for longer functions, with the changed line in view.
- This is the finished screen. Each task builds only its own part of it and leaves out what a later task adds. No empty boxes and no placeholders.

## The race look (Ghost Run's signature)
- The mirror reads like a racing game's ghost lap: your ghost's code runs beside the real code. A small badge "Split at line N" sits in the ghost panel's label after "Your ghost". It never covers code. N is Ghost.line in file numbering. Both panels number their lines from Room.line.
- Beating a ghost ends like crossing a finish line: a short banner "Ghost beaten" with your two right answers beside the ghost's two wrong ones. Keep it calm: one 400 ms slide, no confetti, none at all with reduced motion.
- The 1978 room is an homage: green text #8be78b on #0b0f0b in the monospace font, like a 1978 terminal. Everything else keeps the tokens above.
- Never copy any game's logos, characters, sounds or names.
- The ghost glyph is Ghost Run's one character: a simple original ghost (rounded top, wavy bottom, two oval eyes) drawn as an inline SVG with a 2 px stroke in the accent color and a faint fill. It marks the ghost panel, the split badge, "Ghost beaten" and the favicon. Same shape everywhere.

## Access
- States use a shape and a word, never color alone. Blue and orange, never red and green.
- Every action works from the keyboard with a visible focus ring. Respect prefers-reduced-motion. Results are announced to screen readers.
- The brief reads cleanly as a 1920 by 1080 frame and in any window down to 1152 by 720: it scales to fit with no scrolling.

## Privacy
Never show or store absolute paths, user names, emails or anything outside the analyzed repo.

## Done means
- npm test, npx --no-install tsc -b and npm run lint pass.
- The spec's acceptance checks pass by hand.
- No TODO left in shipped code.
