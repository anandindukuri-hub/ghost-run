---
inclusion: always
---

# Ghost Run: quality bar

## Words on screen
- Plain words a first year student understands. Short sentences.
- No em dashes or en dashes anywhere in the UI or docs. No comma directly before "and" or "or".
- Every result says what happened with the real values, never a score. Example: "You said [10, 9, 2]. The code returned [9, 2, 10]."
- Show invisible characters in values (a non breaking space shows as a visible marker) so a grade is never a surprise.

## Design tokens (use these and nothing else)
- Colors: background #0e1014, panel #171a21, raised #1f2430, text #e8e6e3, muted #9aa0a6, accent #8ab4f8 (the ghost and links), right #4fa3ff with a check mark and the word Right, wrong #f5a524 with a cross mark and the words Not quite. The ghost panel is the same code drawn at 55 percent opacity with a dashed border.
- Type: system UI font for text, ui-monospace for code. Sizes 16, 20, 28 and 48 px. Code at 16 px with line height 1.5.
- Spacing 8, 16, 24 and 40 px. Corner radius 8 px.
- The changed line in the mirror is one band across both panels in the accent color at 20 percent opacity.
- Under 900 px wide, the mirror's two panels stack.

## The race look (Ghost Run's signature)
- The mirror reads like a racing game's ghost lap: your ghost's code runs beside the real code. On the ghost's changed line, a small badge sits in the band: "Split at line N". N is Ghost.line in file numbering. Both panels number their lines from Room.line.
- Beating a ghost ends like crossing a finish line: a short banner "Ghost beaten" with your two right answers beside the ghost's two wrong ones. Keep it calm: one 400 ms slide, no confetti, none at all with reduced motion.
- The 1978 room is an homage: green text #8be78b on #0b0f0b in the monospace font, like a 1978 terminal. Everything else keeps the tokens above.
- Never copy any game's logos, characters, sounds or names.
- The ghost glyph is Ghost Run's one character: a simple original ghost (rounded top, wavy bottom, two oval eyes) drawn as an inline SVG with a 2 px stroke in the accent color and a faint fill. It marks the ghost panel, the split badge, "Ghost beaten" and the favicon. Same shape everywhere.

## Access
- States use a shape and a word, never color alone. Blue and orange, never red and green.
- Every action works from the keyboard with a visible focus ring. Respect prefers-reduced-motion. Results are announced to screen readers.
- The brief reads cleanly as a 1920 by 1080 frame.

## Privacy
Never show or store absolute paths, user names, emails or anything outside the analyzed repo.

## Done means
- npm test, npx --no-install tsc -b and npm run lint pass.
- The spec's acceptance checks pass by hand.
- No TODO left in shipped code.