import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import fc from "fast-check";
import { afterEach, describe, expect, it } from "vitest";
import { handoffPath, isIdentifier, testPath } from "../src/engine/flip.ts";
import { planWrites, writePlanned } from "../tools/safe-write.ts";

const TEST = "tests/ghost-run/topScores.test.ts";
const HANDOFF = ".ghost-run/bugs/topScores.md";
const STATE = ".ghost-run/state.json";

const cleanups: string[] = [];

afterEach(() => {
  for (const dir of cleanups.splice(0)) fs.rmSync(dir, { recursive: true, force: true });
});

// A temp folder with a repo and a folder outside it. root is the repo's Real path.
function setup(): { root: string; outside: string } {
  const base = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "ghost-run-safe-")));
  cleanups.push(base);
  const root = path.join(base, "repo");
  const outside = path.join(base, "outside");
  fs.mkdirSync(root);
  fs.mkdirSync(outside);
  return { root, outside };
}

// Every entry under dir with its kind and file text, without following links.
function snapshot(dir: string): string[] {
  const out: string[] = [];
  const walk = (folder: string) => {
    for (const name of fs.readdirSync(folder).sort()) {
      const full = path.join(folder, name);
      const stat = fs.lstatSync(full);
      const rel = path.relative(dir, full);
      if (stat.isSymbolicLink()) out.push(`link ${rel}`);
      else if (stat.isDirectory()) {
        out.push(`dir ${rel}`);
        walk(full);
      } else out.push(`file ${rel} ${fs.readFileSync(full, "utf8")}`);
    }
  };
  walk(dir);
  return out;
}

describe("planWrites and writePlanned", () => {
  it("makes the missing folders and writes the three files", () => {
    const { root } = setup();
    const plan = planWrites(root, [TEST, HANDOFF, STATE]);
    expect(plan.ok).toBe(true);
    if (!plan.ok) return;
    expect(plan.files.map((f) => f.exists)).toEqual([false, false, false]);
    expect(snapshot(root)).toEqual([]);

    const result = writePlanned(plan.files, ["test\n", "handoff\n", "{}\n"]);
    expect(result).toEqual({ ok: true, written: [TEST, HANDOFF, STATE] });
    expect(fs.readFileSync(path.join(root, TEST), "utf8")).toBe("test\n");
    expect(fs.readFileSync(path.join(root, HANDOFF), "utf8")).toBe("handoff\n");
    expect(fs.readFileSync(path.join(root, STATE), "utf8")).toBe("{}\n");
  });

  it("replaces a file that is already there", () => {
    const { root } = setup();
    fs.mkdirSync(path.join(root, ".ghost-run"));
    fs.writeFileSync(path.join(root, STATE), "old\n");
    const plan = planWrites(root, [STATE]);
    expect(plan.ok && plan.files[0].exists).toBe(true);
    if (!plan.ok) return;
    expect(writePlanned(plan.files, ["new\n"])).toEqual({ ok: true, written: [STATE] });
    expect(fs.readFileSync(path.join(root, STATE), "utf8")).toBe("new\n");
  });

  it("refuses a linked tests/ghost-run and changes nothing on either side", () => {
    const { root, outside } = setup();
    fs.mkdirSync(path.join(root, "tests"));
    fs.symlinkSync(outside, path.join(root, "tests", "ghost-run"));
    const before = [snapshot(root), snapshot(outside)];
    expect(planWrites(root, [HANDOFF, TEST])).toEqual({ ok: false });
    expect([snapshot(root), snapshot(outside)]).toEqual(before);
  });

  it("refuses a linked .ghost-run and a linked target file", () => {
    const { root, outside } = setup();
    fs.symlinkSync(outside, path.join(root, ".ghost-run"));
    expect(planWrites(root, [STATE])).toEqual({ ok: false });

    const other = setup();
    fs.mkdirSync(path.join(other.root, ".ghost-run"));
    fs.writeFileSync(path.join(other.outside, "x.json"), "x");
    fs.symlinkSync(path.join(other.outside, "x.json"), path.join(other.root, STATE));
    expect(planWrites(other.root, [STATE])).toEqual({ ok: false });
  });

  it("refuses a file where a folder should be", () => {
    const { root } = setup();
    fs.writeFileSync(path.join(root, "tests"), "");
    expect(planWrites(root, [TEST])).toEqual({ ok: false });
  });

  it("refuses paths outside the two folders and paths that are not plain", () => {
    const { root } = setup();
    const bad = [
      "",
      "/tmp/x.md",
      "src/lib/leaderboard.ts",
      "tests/other.test.ts",
      "tests/ghost-run",
      ".ghost-run",
      "tests/ghost-run/../x.ts",
      "tests/ghost-run/./x.ts",
      "tests//ghost-run/x.ts",
      ".ghost-run/bugs/a\\b.md",
    ];
    for (const rel of bad) expect(planWrites(root, [rel]), rel).toEqual({ ok: false });
    expect(snapshot(root)).toEqual([]);
  });

  it("refuses the whole request when one file is refused", () => {
    const { root } = setup();
    expect(planWrites(root, [HANDOFF, "src/a.ts"])).toEqual({ ok: false });
    expect(snapshot(root)).toEqual([]);
  });
});

// Feature: local-mode-and-flip, Property 7: A write never lands outside the two allowed folders
// **Validates: Requirements 8.2, 8.3, 8.4, 8.9, 8.11, 8.12, 8.13, 8.15, 8.16**
type Kind = "missing" | "dir" | "file" | "link";
type Tree = {
  tests: Kind;
  testsGhostRun: Kind;
  ghostRun: Kind;
  bugs: Kind;
  testFile: Kind;
  handoffFile: Kind;
  stateFile: Kind;
};

const folderKind = fc.constantFrom<Kind>("missing", "dir", "file", "link");
const targetKind = fc.constantFrom<Kind>("missing", "file", "link");
const treeArb: fc.Arbitrary<Tree> = fc.record({
  tests: folderKind,
  testsGhostRun: folderKind,
  ghostRun: folderKind,
  bugs: folderKind,
  testFile: targetKind,
  handoffFile: targetKind,
  stateFile: targetKind,
});
const identifierArb = fc.stringMatching(/^[A-Za-z_$][A-Za-z0-9_$]{0,7}$/);
const nonIdentifierArb = fc.oneof(
  fc.constantFrom("", "1a", "a-b", "a/b", "..", ".", "../x", "a b", "a\\b", "../../outside/x"),
  fc.string({ maxLength: 8 }).filter((s) => !isIdentifier(s)),
);
const nameArb = fc.oneof(identifierArb, nonIdentifierArb);
const pickArb = fc.subarray(["test", "handoff", "state"] as const, { minLength: 1 });

// Makes one entry. linkTo is a real folder or file outside the repo.
function make(at: string, kind: Kind, linkTo: string): void {
  if (kind === "dir") fs.mkdirSync(at);
  else if (kind === "file") fs.writeFileSync(at, "old\n");
  else if (kind === "link") fs.symlinkSync(linkTo, at);
}

function buildTree(repo: string, outside: string, tree: Tree, name: string): void {
  const secret = path.join(outside, "secret.txt");
  const at = (rel: string) => path.join(repo, rel);
  make(at("tests"), tree.tests, outside);
  if (tree.tests === "dir") {
    make(at("tests/ghost-run"), tree.testsGhostRun, path.join(outside, "ghost-run"));
    if (tree.testsGhostRun === "dir") make(at(testPath(name)), tree.testFile, secret);
  }
  make(at(".ghost-run"), tree.ghostRun, outside);
  if (tree.ghostRun === "dir") {
    make(at(STATE), tree.stateFile, secret);
    make(at(".ghost-run/bugs"), tree.bugs, path.join(outside, "bugs"));
    if (tree.bugs === "dir") make(at(handoffPath(name)), tree.handoffFile, secret);
  }
}

// The answer the write checks should give for one file of the tree.
function expectOk(folders: Kind[], target: Kind): boolean {
  for (const kind of folders) {
    if (kind === "missing") return true;
    if (kind !== "dir") return false;
  }
  return target !== "link";
}

// The Real path of p, through its nearest existing ancestor.
function realOf(p: string): string {
  let cur = p;
  const rest: string[] = [];
  while (fs.lstatSync(cur, { throwIfNoEntry: false }) === undefined) {
    rest.unshift(path.basename(cur));
    cur = path.dirname(cur);
  }
  return path.join(fs.realpathSync(cur), ...rest);
}

function insideAllowed(real: string, root: string): boolean {
  const allowed = [path.join(root, "tests", "ghost-run"), path.join(root, ".ghost-run")];
  return allowed.some((folder) => real.startsWith(folder + path.sep));
}

// True when no part from root down to target is a symbolic link.
function noLinkOnWay(root: string, target: string): boolean {
  let cur = root;
  for (const part of path.relative(root, target).split(path.sep)) {
    cur = path.join(cur, part);
    const stat = fs.lstatSync(cur, { throwIfNoEntry: false });
    if (stat?.isSymbolicLink()) return false;
  }
  return true;
}

function pathsOf(lines: string[]): Map<string, string> {
  return new Map(lines.map((line) => [line.split(" ")[1], line.split(" ")[0]]));
}

describe("Property 7: a write never lands outside the two allowed folders", () => {
  it("accepts only targets inside the allowed folders and a refusal changes nothing", () => {
    const base = fs.mkdtempSync(path.join(os.tmpdir(), "ghost-run-p7-"));
    let n = 0;
    try {
      fc.assert(
        fc.property(treeArb, nameArb, pickArb, (tree, name, pick) => {
          const iter = path.join(base, `i${n++}`);
          const repo = path.join(iter, "repo");
          const outside = path.join(iter, "outside");
          try {
            fs.mkdirSync(repo, { recursive: true });
            fs.mkdirSync(path.join(outside, "ghost-run"), { recursive: true });
            fs.mkdirSync(path.join(outside, "bugs"));
            fs.writeFileSync(path.join(outside, "secret.txt"), "secret\n");
            const safeName = isIdentifier(name) ? name : "x";
            buildTree(repo, outside, tree, safeName);
            const root = fs.realpathSync(repo);

            const rels = pick.map((p) =>
              p === "test" ? testPath(name) : p === "handoff" ? handoffPath(name) : STATE,
            );
            const repoBefore = snapshot(root);
            const outsideBefore = snapshot(outside);

            // The server refuses a name that is not an identifier before planWrites.
            if (!isIdentifier(name)) {
              expect(isIdentifier(name)).toBe(false);
              const plan = planWrites(root, rels);
              if (plan.ok) {
                for (const f of plan.files) {
                  expect(insideAllowed(realOf(f.target), root)).toBe(true);
                  expect(noLinkOnWay(root, f.target)).toBe(true);
                }
              }
              expect(snapshot(root)).toEqual(repoBefore);
              expect(snapshot(outside)).toEqual(outsideBefore);
              return;
            }

            const want = pick.every((p) =>
              p === "test"
                ? expectOk([tree.tests, tree.testsGhostRun], tree.testFile)
                : p === "handoff"
                  ? expectOk([tree.ghostRun, tree.bugs], tree.handoffFile)
                  : expectOk([tree.ghostRun], tree.stateFile),
            );
            const plan = planWrites(root, rels);
            expect(plan.ok).toBe(want);
            expect(snapshot(root)).toEqual(repoBefore);
            expect(snapshot(outside)).toEqual(outsideBefore);
            if (!plan.ok) return;

            for (const f of plan.files) {
              expect(f.target).toBe(path.join(root, f.rel));
              expect(insideAllowed(realOf(f.target), root)).toBe(true);
              expect(noLinkOnWay(root, f.target)).toBe(true);
            }

            const result = writePlanned(plan.files, rels.map((r) => `new ${r}\n`));
            expect(result).toEqual({ ok: true, written: rels });
            for (const f of plan.files) {
              const stat = fs.lstatSync(f.target);
              expect(stat.isFile()).toBe(true);
              expect(insideAllowed(fs.realpathSync(f.target), root)).toBe(true);
              expect(noLinkOnWay(root, f.target)).toBe(true);
              expect(fs.readFileSync(f.target, "utf8")).toBe(`new ${f.rel}\n`);
            }

            // Nothing outside changed. In the repo only the planned folders and files are new.
            expect(snapshot(outside)).toEqual(outsideBefore);
            const before = pathsOf(repoBefore);
            const after = pathsOf(snapshot(root));
            const made = new Set(
              plan.files.flatMap((f) => [f.rel, ...f.missingDirs.map((d) => path.relative(root, d))]),
            );
            for (const [rel, kind] of before) expect(after.get(rel)).toBe(kind);
            for (const rel of after.keys()) if (!before.has(rel)) expect(made.has(rel)).toBe(true);
          } finally {
            fs.rmSync(iter, { recursive: true, force: true });
          }
        }),
        { numRuns: 150 },
      );
    } finally {
      fs.rmSync(base, { recursive: true, force: true });
    }
  });
});
