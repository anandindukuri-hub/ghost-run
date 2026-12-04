# ghost-run-fixture

A tiny repo the Analyzer tests read as data. Nothing here ever runs in plain Node.

tests/fixture-copy.ts copies it to a temp folder and adds the files git cannot hold:
.ghost-run/ignore, node_modules, dist, build, .next, coverage, a test file, a spec file,
a file over 200 KB and a symbolic link to a file outside the copy.
