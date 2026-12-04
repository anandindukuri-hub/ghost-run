import fs from "node:fs";
import path from "node:path";

// rel is repo relative with forward slashes. target and missingDirs are absolute under root.
export type Planned = { rel: string; target: string; exists: boolean; missingDirs: string[] };
export type Plan = { ok: true; files: Planned[] } | { ok: false };

const ALLOWED: string[][] = [["tests", "ghost-run"], [".ghost-run"]];

// On a system without O_NOFOLLOW, writeOne still checks the target with lstat just before the open.
const NOFOLLOW = fs.constants.O_NOFOLLOW ?? 0;
const WRITE_FLAGS = fs.constants.O_WRONLY | fs.constants.O_CREAT | fs.constants.O_TRUNC | NOFOLLOW;

// Runs every check for all files of one request. Reads the disk only and creates nothing.
// root must be the Real path of the Analyzed_Repo.
export function planWrites(root: string, rels: string[]): Plan {
  const files: Planned[] = [];
  for (const rel of rels) {
    const planned = planOne(root, rel);
    if (planned === null) return { ok: false };
    files.push(planned);
  }
  return { ok: true, files };
}

// Makes the missing folders, then writes each file. Stops at the first failure.
export function writePlanned(plan: Planned[], texts: string[]): { written: string[]; ok: boolean } {
  const written: string[] = [];
  if (texts.length !== plan.length) return { written, ok: false };
  const made = new Set<string>();
  for (let i = 0; i < plan.length; i++) {
    try {
      for (const dir of plan[i].missingDirs) {
        if (made.has(dir)) continue;
        fs.mkdirSync(dir);
        made.add(dir);
      }
      writeOne(plan[i].target, texts[i]);
      written.push(plan[i].rel);
    } catch {
      return { written, ok: false };
    }
  }
  return { written, ok: true };
}

function planOne(root: string, rel: string): Planned | null {
  const parts = partsOf(rel);
  if (parts === null) return null;
  try {
    // Step 1: walk the folders below root. Links above root are never looked at.
    let dir = root;
    const missingDirs: string[] = [];
    for (const part of parts.slice(0, -1)) {
      const next = path.join(dir, part);
      if (missingDirs.length > 0) {
        missingDirs.push(next);
      } else {
        const stat = fs.lstatSync(next, { throwIfNoEntry: false });
        if (stat === undefined) missingDirs.push(next);
        else if (stat.isSymbolicLink() || !stat.isDirectory()) return null;
      }
      dir = next;
    }

    // Step 2: the target itself.
    const target = path.join(dir, parts[parts.length - 1]);
    let exists = false;
    if (missingDirs.length === 0) {
      const stat = fs.lstatSync(target, { throwIfNoEntry: false });
      if (stat !== undefined) {
        if (stat.isSymbolicLink() || !stat.isFile()) return null;
        exists = true;
      }
    }

    // Step 3: the target's Real path.
    let real: string;
    if (exists) {
      real = fs.realpathSync(target);
    } else {
      const existing = missingDirs.length > 0 ? path.dirname(missingDirs[0]) : dir;
      real = path.join(fs.realpathSync(existing), path.relative(existing, target));
    }

    // Step 4: a file must sit below an allowed folder, never be the folder itself.
    const allowed = ALLOWED.map((p) => path.join(root, ...p));
    if (!allowed.some((folder) => real.startsWith(folder + path.sep))) return null;

    return { rel, target, exists, missingDirs };
  } catch {
    return null;
  }
}

// The plain parts of a repo relative path, or null when it is empty, absolute or holds
// an empty part, ".", "..", a backslash, a colon or a NUL.
function partsOf(rel: string): string[] | null {
  if (rel === "" || rel.startsWith("/") || path.isAbsolute(rel)) return null;
  const parts = rel.split("/");
  for (const part of parts) {
    if (part === "" || part === "." || part === "..") return null;
    if (/[\\:\0]/.test(part)) return null;
  }
  return parts;
}

function writeOne(target: string, text: string): void {
  const stat = fs.lstatSync(target, { throwIfNoEntry: false });
  if (stat !== undefined && (stat.isSymbolicLink() || !stat.isFile())) {
    throw new Error("The target is not a plain file.");
  }
  const fd = fs.openSync(target, WRITE_FLAGS, 0o644);
  try {
    fs.writeFileSync(fd, text, { encoding: "utf8" });
  } finally {
    fs.closeSync(fd);
  }
}
