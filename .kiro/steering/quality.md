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
- The launch look: black and glowing white, built like Apple's own apps in dark mode. Every working screen uses this app look. Every color, shadow, radius and font is set once as a CSS custom property in one :root block in src/index.css. Every other rule uses those properties and never a raw color value. The ghost mark's black eyes and white eye lights are part of its drawing and stay as written.
- Colors: background #000000, panel #1c1c1e (one step lighter than the black), raised #2c2c2e, line #2c2c2e, strong line #48484a, text #f5f5f7, soft #a1a1a6 (second lines), muted #8e8e93 (labels and line numbers), glow #ffffff (the ghost, the band, focus and the main button), right #4fa3ff with a check mark and the word Right, wrong #f5a524 with a cross mark and the words Not quite. The ghost panel is the same code with a dashed border. Its text is drawn at 55 percent opacity (60 percent on the 1978 room's green) except the changed line, which stays at full strength and glows. Fade the text, never the whole panel. The band and the badge then stay bright.
- Glow is white light and shows only here: the ghost mark (drop-shadow 0 0 6px at 55 percent white, then 0 0 20px at 20 percent white), the ghost's changed line (text-shadow 0 0 10px at 70 percent white) and the main button on hover (0 0 28px at 35 percent white).
- Type: system-ui, -apple-system, BlinkMacSystemFont, "Helvetica Neue", Arial, sans-serif for text (SF Pro on a Mac) and ui-monospace, "SF Mono", SFMono-Regular, Menlo, Consolas, monospace for code (SF Mono on a Mac). Sizes 14 (badges and the small lines under buttons), 16, 20, 28 and 48 px. Titles weigh 600 with letter spacing -0.02em at 48 px and -0.01em at 28 px. The brief scales its own type with its card. Code at 16 px with line height 1.5.
- Code is one color: the text color, with muted line numbers. The changed line's number takes the text color. No syntax colors. The band is the only light in the code.
- Spacing 8, 16, 24 and 40 px. Corners: 8 px for tags and small parts, 12 px for inputs, 20 px for panels and cards. Buttons and badges are pills (fully rounded). Panels and cards have a 1 px border in the line color.
- Buttons: each screen shows at most one filled pill (the text color with black words): the next step. Check is filled until the answer is checked. Then Next is filled. "The code's answer" is filled when it stands alone. While the two equal choices show, no pill is filled. Every other button is a clear pill with a 1 px strong line border and words in the text color. 44 px tall, 32 px for small ones like Functions. Every click target is at least 44 px tall: a 32 px button gets an invisible 6 px of extra hit area above and below. Disabled: raised fill and soft words. A link inside a line of text, like each name on the brief's "Review tonight" line, is underlined so it never shows by color alone.
- Focus: a 2 px white outline 3 px out with a soft white ring around it. In a box that clips or scrolls, draw the outline 2 px inside.
- Glass: only the top bar, a 48 px bar with the mark and "Ghost Run" on the left. It sits on every screen except the function list, which opens with a large title instead (the mark and "Ghost Run" at 48 px). The bar is black at 72 percent with a 20 px backdrop blur and a 1 px line of white at 8 percent under it. Nothing else is glass.
- Nothing loads from outside the site: no web fonts, no outside images and no animation library. Every picture is CSS or inline SVG.
- The changed line in the mirror is one band across both panels in white at 12 percent opacity. Above 900 px, build the mirror as one grid of rows (line number, real line, ghost line) so both sides always line up and scroll together. Code lines never wrap. Each side holds at least 50 characters at 1152 px wide, the home page's replay too. A longer line scrolls the whole mirror sideways.
- Under 900 px wide, the mirror's two panels stack.

## Layout (laptop first)
- Judges and the video use a laptop. With the mirror and the question both open, the function screen fits with no page scrolling in a 1152 by 720 window (the video's browser in full screen at 150 percent zoom) and in a 1440 by 800 window (a judge's laptop). It also fits 1920 by 1080. On the function screen use 16 px between parts and 8 px inside them. On a window 800 px tall or less the mirror shows up to 6 code lines around the changed line. If a screen still does not fit, as on a phone, the page scrolls as usual. Never hide overflow or shrink type to make it fit. Content sits at the top: on a taller window the free space stays at the bottom, where the video's captions go.
- On the function screen, the function list folds into a "Functions" button beside the function's name at every width. Wherever the list shows, it scrolls inside itself.
- The function screen, top to bottom: the function's name and file, then the code (the mirror once a ghost is named), then one row. The row's left half holds the input asked as a call, like "What does topScores([10, 9, 2]) return?", then the answer box, Check and Next on one row, then the result and the grader's where on one line. Its right half holds the rule card, the question and the buttons once a ghost is named. Before that it holds a room's own card when the room has one (the 1978 room).
- Code shows up to 12 lines and scrolls inside itself for longer functions, with the changed line in view.
- This is the finished screen. Each task builds only its own part of it and leaves out what a later task adds. No empty boxes and no placeholders.

## The race look (Ghost Run's signature)
- The mirror reads like a racing game's ghost lap: your ghost's code runs beside the real code. A small badge "Split at line N" sits in the ghost panel's label after "Your ghost". It never covers code. N is Ghost.line in file numbering. Both panels number their lines from Room.line.
- Beating a ghost ends like crossing a finish line: a short banner "Ghost beaten" with your two right answers beside the ghost's two wrong ones. Keep it calm: one 400 ms slide while the banner's ghost mark lights up, rises and fades to a faint after-image. The mark brightens to scale 1.1, rises 6 px and rests at 14 percent opacity, over 700 ms starting at 200 ms. No confetti. With reduced motion the banner and the faint mark simply show.
- The race look's parts: the badge is a 26 px pill with a white 8 percent fill and a 1 px border of white at 32 percent. The ghost panel's dashes are white at 28 percent. The "Ghost beaten" banner has a white gradient from 10 to 2 percent, a 1 px border of white at 28 percent, the mark at 32 px and its title at 28 px. Tags like "Planted for the demo" have the raised fill, no border, soft words at 14 px and 8 px corners. They never look like buttons.
- The 1978 room is an homage: green text #8be78b on #0b0f0b in the monospace font, like a 1978 terminal, with a soft green glow on its text (text-shadow 0 0 8px at 35 percent of that green) and faint scan lines. Its line numbers are that green at 70 percent. Its band and its glows use that green instead of white. Everything else keeps the tokens above.
- Never copy any game's logos, characters, sounds or names.
- The ghost mark is Ghost Run's one character: an original playful ghost leaning into a run, white with black eyes, a small smile and a three line trail behind it, drawn by src/player/GhostMark.tsx as inline SVG with the mark's glow. It replaces the ghost glyph wherever the glyph shows and also marks the top bar, the function list's title, "Ghost beaten", the brief and the favicon. Below 32 px it drops the trail (in the top bar and the favicon), except in the mirror's label, where the trail stretches as it races in. Same shape everywhere.

## Motion (calm, short, once)
- Only opacity and transform move, plus the band's light and the changed line's glow. Nothing changes the layout or the page height while it moves.
- State changes (a ghost named and "Ghost beaten") move on one gentle spring: linear(0, 0.07, 0.223, 0.401, 0.569, 0.711, 0.822, 0.902, 0.956, 0.99, 1.009, 1.018, 1.02, 1.019, 1.016, 1.012, 1.009, 1.006, 1.004, 1.002, 1.001, 1, 1, 1, 1). Hover and focus changes take 200 ms on cubic-bezier(0.2, 0.8, 0.2, 1).
- Screens swap with a 200 ms cross fade through document.startViewTransition where the browser has it and at once where it does not. The new screen has no enter animation of its own. Catch the transition's promises so a skipped transition never logs an error. Nothing waits on an animation: every button works the moment it shows.
- When a ghost is named: the ghost column slides 32 px to the right into place over 500 ms, the way the mark runs, while the mark in its label races in from the left with its trail stretched. The band lights at 300 ms and the badge settles at 500 ms. It all ends within 1 second and plays once.
- Nothing loops on the function screen or the brief.
- With prefers-reduced-motion, nothing moves: every part shows at once in its end state and screens swap at once, without startViewTransition.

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


## The home page (launch layout)
- The home page is the launch layer: laid out like an Apple product page in the launch look above. One idea per section, centered, with plenty of black. Every other screen keeps the app look.
- The first screen, top to bottom: the ghost mark at 80 px with its trail, HEADLINE as the title, ONE_LINE at 28 px in the soft color, the replay's caption at 16 px in the muted color, the replay as the product shot (the mirror with each side's result under it), then "Race this ghost yourself" as the page's one filled pill with its line under it at 14 px in the muted color. When TAGLINE is set, it sits under the title at 28 px in the text color and ONE_LINE drops to 20 px. At 1152 by 720 the first screen shows all of it with no scrolling.
- The title adds one size to the type in Design tokens, for the home page only: 80 px (56 px under 900 px wide), weight 600, letter spacing -0.03em, line height 1.05 and a soft glow (text-shadow 0 0 40px of white at 22 percent).
- The replay sits on a panel with a soft light under it: a blurred radial gradient of white at 16 percent. A second radial light of white at 9 percent sits behind the top of the first screen. The title's glow and these two lights join the glow list in Design tokens, for the home page only.
- Below the first screen, each section starts 120 px lower (the home page's one extra space). The home page is the one screen that scrolls: its first screen fits and the sections below it scroll.
- The next section opens with the link "New to code? Start with the 1978 room." at 28 px.
- Then the two example cards side by side (one column under 900 px). Each card is one link: a panel 160 px tall with 32 px padding, its name at 28 px, its line in the soft color and a round arrow on the right. The 1978 card wears the 1978 room's green.
- The top bar is the same frosted bar as on the other screens, with About on the right. On the website, the mark and "Ghost Run" in the top bar and in the function list's large title open the home page. The About panel uses the same panels: its 4 steps sit as numbered rows in one rounded group, like the function list.
- A thin footer ends the page: a hairline, then the mark at 18 px and "Ghost Run" in the muted color.
- Motion: the big mark floats 6 px up and back once, over 4 seconds, as the page opens. The replay's race plays once when the page opens. Each section below the first screen fades up 16 px over 600 ms, once, as it scrolls into view. The first screen never waits for a reveal. "Race this ghost yourself" works the moment it shows. With prefers-reduced-motion nothing moves: the mark rests and every section simply shows.
- The beginner adds on the function screen keep the app look. "Not sure? Pick one." and every choice are equal clear pills with values in the code font. No choice looks like the right one. The guess line is 14 px in the soft color. The purpose line is 14 px in the muted color on the name row after the file.
