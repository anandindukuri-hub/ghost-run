// Resolves import specifiers in an analyzed repo: own file, asset, package or missing.
// Reads only the repo's tsconfig.json. Never writes into the repo.
import fs from "node:fs";
import path from "node:path";
import ts from "typescript";

export const OUTSIDE = "outside the repo";

export type Resolved =
  | { kind: "own"; file: string } // repo relative, with / separators
  | { kind: "asset"; file: string } // an own CSS, image or JSON file, repo relative
  | { kind: "package"; name: string } // "left-pad", "@scope/pkg", "node:fs" or OUTSIDE
  | { kind: "missing"; specifier: string }; // an own import that matches no file

export type Resolver = {
  root: string; // the repo's real path, for esbuild only, never written to a pack
  hasTsconfig: boolean;
  aliases: string[]; // the compilerOptions.paths patterns in use
  notes: string[]; // tsconfig problems that were ignored, repo relative
  resolve: (fromFile: string, specifier: string) => Resolved;
};

type Alias = { pattern: string; targets: string[] };

const EXTENSIONS = [".ts", ".tsx", ".js", ".jsx"];
const JS_TO_TS: Record<string, string[]> = {
  ".js": [".ts", ".tsx"],
  ".jsx": [".tsx"],
  ".mjs": [".mts"],
  ".cjs": [".cts"],
};
const ASSET = /\.(css|scss|sass|less|json|png|jpe?g|gif|svg|webp|avif|ico|bmp)$/i;
// ts reports "no inputs found" because the host below lists no files on purpose.
const NO_INPUTS = 18003;

function isFile(file: string): boolean {
  return fs.statSync(file, { throwIfNoEntry: false })?.isFile() ?? false;
}

function inside(root: string, file: string): boolean {
  const rel = path.relative(root, file);
  return rel === "" || (!rel.startsWith("..") && !path.isAbsolute(rel));
}

function toPosix(rel: string): string {
  return rel.split(path.sep).join("/");
}

export function packageName(specifier: string): string {
  if (specifier.startsWith("node:")) return specifier;
  const parts = specifier.split("/");
  return specifier.startsWith("@") ? parts.slice(0, 2).join("/") : parts[0];
}

function candidates(base: string): string[] {
  const ext = path.extname(base);
  const mapped = (JS_TO_TS[ext] ?? []).map((e) => base.slice(0, -ext.length) + e);
  return [
    ...mapped,
    base,
    ...EXTENSIONS.map((e) => base + e),
    ...EXTENSIONS.map((e) => path.join(base, "index" + e)),
  ];
}

function readAliases(root: string, notes: string[]): { found: boolean; aliases: Alias[] } {
  const configPath = path.join(root, "tsconfig.json");
  if (!isFile(configPath)) return { found: false, aliases: [] };
  const hide = (text: string) => text.split(root + path.sep).join("").split(root).join(".");
  const note = (d: ts.Diagnostic) => notes.push(hide(ts.flattenDiagnosticMessageText(d.messageText, " ")));

  const read = ts.readConfigFile(configPath, ts.sys.readFile);
  if (read.error) {
    note(read.error);
    return { found: true, aliases: [] };
  }
  // Only JSON files inside the repo may be read, for extends. No directory listing.
  const host: ts.ParseConfigHost = {
    useCaseSensitiveFileNames: ts.sys.useCaseSensitiveFileNames,
    readDirectory: () => [],
    fileExists: (f) => inside(root, path.resolve(f)) && f.endsWith(".json") && isFile(f),
    readFile: (f) => (inside(root, path.resolve(f)) && f.endsWith(".json") ? ts.sys.readFile(f) : undefined),
  };
  const parsed = ts.parseJsonConfigFileContent(read.config, host, root, undefined, configPath);
  for (const d of parsed.errors) if (d.code !== NO_INPUTS) note(d);

  const base = parsed.options.baseUrl ?? root;
  const paths = parsed.options.paths ?? {};
  const aliases = Object.entries(paths).map(([pattern, targets]) => ({
    pattern,
    targets: targets.map((t) => path.resolve(base, t)),
  }));
  return { found: true, aliases };
}

// TypeScript's rule: an exact pattern wins, then the wildcard with the longest prefix.
function matchAlias(aliases: Alias[], specifier: string): string[] | undefined {
  const exact = aliases.find((a) => !a.pattern.includes("*") && a.pattern === specifier);
  if (exact) return exact.targets;
  let best: { prefix: number; targets: string[] } | undefined;
  for (const a of aliases) {
    const star = a.pattern.indexOf("*");
    if (star < 0) continue;
    const prefix = a.pattern.slice(0, star);
    const suffix = a.pattern.slice(star + 1);
    if (specifier.length < prefix.length + suffix.length) continue;
    if (!specifier.startsWith(prefix) || !specifier.endsWith(suffix)) continue;
    if (best && best.prefix >= prefix.length) continue;
    const middle = specifier.slice(prefix.length, specifier.length - suffix.length);
    best = { prefix: prefix.length, targets: a.targets.map((t) => t.replace("*", middle)) };
  }
  return best?.targets;
}

export function createResolver(repoRoot: string): Resolver {
  const given = path.resolve(repoRoot);
  const root = fs.realpathSync(given);
  const notes: string[] = [];
  const { found, aliases } = readAliases(root, notes);

  // Accepts a repo relative importer or an absolute one under either root spelling.
  const fromDir = (fromFile: string) => {
    const abs = path.resolve(root, fromFile);
    const rebased = inside(given, abs) && !inside(root, abs) ? path.join(root, path.relative(given, abs)) : abs;
    return path.dirname(rebased);
  };

  const lookup = (bases: string[], specifier: string): Resolved => {
    let outside = false;
    for (const base of bases) {
      if (!inside(root, base)) {
        outside = true;
        continue;
      }
      for (const file of candidates(base)) {
        if (!isFile(file)) continue;
        const real = fs.realpathSync(file);
        if (!inside(root, real)) return { kind: "package", name: OUTSIDE };
        const rel = toPosix(path.relative(root, real));
        return ASSET.test(rel) ? { kind: "asset", file: rel } : { kind: "own", file: rel };
      }
    }
    return outside ? { kind: "package", name: OUTSIDE } : { kind: "missing", specifier };
  };

  const resolve = (fromFile: string, specifier: string): Resolved => {
    if (specifier.startsWith(".") || path.isAbsolute(specifier)) {
      return lookup([path.resolve(fromDir(fromFile), specifier)], specifier);
    }
    if (specifier.startsWith("node:")) return { kind: "package", name: specifier };
    const targets = matchAlias(aliases, specifier);
    if (targets) return lookup(targets, specifier);
    return { kind: "package", name: packageName(specifier) };
  };

  return { root, hasTsconfig: found, aliases: aliases.map((a) => a.pattern), notes, resolve };
}
