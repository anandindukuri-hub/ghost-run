# defense-fixture

A tiny repo the planter's Analyzer test reads as data. Nothing here ever runs in plain Node.

src/limits.ts holds a planted function the planter must skip, isFull, whose flipped comparison
differs on the candidate 10, and seatBand with three comparisons. The Analyzer must write
exactly 1 planted bug for this repo. It needs no inputs file: the generated number candidates
include 0 and 10.
