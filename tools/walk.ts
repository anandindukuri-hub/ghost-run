// Lists the repo's own source files. Reads no file content except .ghost-run/ignore.
import fs from "node:fs";
import path from "node:path";

export type WalkResult = {
  files: string[]; // source files the Analyzer reads
  skipped: string[]; // source files it never reads; a call into one counts as a network call
};

const SOURCE = /\.(ts|tsx|js|jsx)$/;
const MAX_BYTES = 200 * 1024;
// Never entered or listed. Imports into node_modules are packages anyway.
const UNLISTED_DIRS = new Set(["node_modules", ".git"]);
// Entered only to list their source files as skipped.
const SKIPPED_DIRS = new Set(["dist", "build", ".next", "coverage"]);

export function isTestFile(name: string): boolean {
  return name.includes(".test.") || name.includes(".spec.");
}

export function isConfigFile(name: string): boolean {
  if (/^tsconfig.*\.json$/.test(name) || name === "package.json") return true;
  if (name.includes(".config.")) return true;
  const stem = name.replace(SOURCE, "");
  return name.startsWith(".") && stem.endsWith("rc");
}

export function readIgnoreGlobs(root: string): string[] {
  const file = path.join(root, ".ghost-run", "ignore");
  let text: string;
  try {
    if (!fs.lstatSync(file).isFile()) return [];
    text = fs.readFileSync(file, "utf8");
  } catch {
    return [];
  }
  return text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line !== "" && !line.startsWith("#"))
    .map((line) => line.replace(/^\.\//, "").replace(/\/+$/, ""))
    .filter((line) => line !== "");
}

function inside(real: string, realRoot: string): boolean {
  return real === realRoot || real.startsWith(realRoot + path.sep);
}

export function walk(root: string): WalkResult {
  const realRoot = fs.realpathSync(root);
  const globs = readIgnoreGlobs(realRoot);
  const ignored = (rel: string) => globs.some((glob) => path.matchesGlob(rel, glob));
  const files: string[] = [];
  const skipped: string[] = [];

  // skip is true under a skipped folder or an ignored folder.
  const visit = (dir: string, relDir: string, skip: boolean) => {
    for (const name of fs.readdirSync(dir)) {
      const full = path.join(dir, name);
      const rel = relDir ? `${relDir}/${name}` : name;
      const stat = fs.lstatSync(full);
      if (stat.isSymbolicLink()) {
        if (SOURCE.test(name)) skipped.push(rel);
        continue;
      }
      if (stat.isDirectory()) {
        if (UNLISTED_DIRS.has(name)) continue;
        visit(full, rel, skip || SKIPPED_DIRS.has(name) || ignored(rel));
        continue;
      }
      if (!stat.isFile() || !SOURCE.test(name)) continue;
      const read =
        !skip &&
        !isTestFile(name) &&
        !isConfigFile(name) &&
        stat.size <= MAX_BYTES &&
        !ignored(rel) &&
        inside(fs.realpathSync(full), realRoot);
      (read ? files : skipped).push(rel);
    }
  };

  visit(realRoot, "", false);
  return { files: files.sort(), skipped: skipped.sort() };
}
