// The built web app: when to build it and which files to serve from dist/.
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

// True when index.html is missing (null) or any src/ file is newer.
export function needsBuild(indexMtime: number | null, srcMtimes: number[]): boolean {
  if (indexMtime === null) return true;
  return srcMtimes.some((time) => time > indexMtime);
}

function srcTimes(dir: string, out: number[]): number[] {
  for (const name of fs.readdirSync(dir)) {
    const full = path.join(dir, name);
    const stat = fs.lstatSync(full);
    if (stat.isDirectory()) srcTimes(full, out);
    else if (stat.isFile()) out.push(stat.mtimeMs);
  }
  return out;
}

export function distIsOld(ghostRunRoot: string): boolean {
  const index = fs.statSync(path.join(ghostRunRoot, "dist", "index.html"), { throwIfNoEntry: false });
  const indexMtime = index && index.isFile() ? index.mtimeMs : null;
  return needsBuild(indexMtime, srcTimes(path.join(ghostRunRoot, "src"), []));
}

// Builds Ghost Run's own app. The command is fixed, so the Windows shell gets no outside text.
export function buildWebApp(ghostRunRoot: string): boolean {
  const windows = process.platform === "win32";
  const result = spawnSync(windows ? "npm.cmd" : "npm", ["run", "build"], {
    cwd: ghostRunRoot,
    stdio: "inherit",
    shell: windows,
  });
  return !result.error && result.status === 0;
}

function inside(real: string, realRoot: string): boolean {
  return real === realRoot || real.startsWith(realRoot + path.sep);
}

// The real file for a request path, or null for 404. There is no fallback page.
export function distFile(distDir: string, pathname: string): string | null {
  let decoded: string;
  try {
    decoded = decodeURIComponent(pathname);
  } catch {
    return null;
  }
  if (decoded.includes("\0") || decoded.includes("\\")) return null;
  try {
    const realRoot = fs.realpathSync(distDir);
    const real = fs.realpathSync(path.join(distDir, decoded));
    if (!inside(real, realRoot)) return null;
    return fs.statSync(real).isFile() ? real : null;
  } catch {
    return null;
  }
}

const TYPES: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".svg": "image/svg+xml; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".map": "application/json; charset=utf-8",
  ".txt": "text/plain; charset=utf-8",
  ".png": "image/png",
  ".ico": "image/x-icon",
  ".wasm": "application/wasm",
};

export function contentType(file: string): string {
  const ext = path.extname(file).toLowerCase();
  return Object.hasOwn(TYPES, ext) ? TYPES[ext] : "application/octet-stream";
}
