// Bundles each run function with esbuild into a script that sets globalThis.__room.
// Packages and skipped files get stand-ins. Assets become empty modules. Writes nothing.
import fs from "node:fs";
import path from "node:path";
import * as esbuild from "esbuild";
import { OUTSIDE } from "./imports.ts";
import type { Resolver } from "./imports.ts";
import type { ParsedFile } from "./parse.ts";
import { standInCode, standInNames } from "./stand-in.ts";
import { readTier, roomId } from "./tier.ts";
import type { Tier } from "./tier.ts";

export type BundleContext = {
  resolver: Resolver;
  parsed: Set<string>; // repo relative files the Analyzer read
  skipped: Set<string>; // repo relative files it never reads
  names: Map<string, Set<string>>; // stand-in key to the names files import from it
};

export type BundleResult = { ok: true; bundle: string } | { ok: false };

// Bundles changed function text in place of the original, read in memory. code is the
// function's text as parsed (Room.code) starting on file line line (Room.line). changed
// is that text with one splice applied. The file on disk is never written.
export type ChangedCode = { line: number; code: string; changed: string };

type Target = { kind: "own"; file: string } | { kind: "empty" } | { kind: "stand-in"; key: string } | { kind: "missing" };

const TARGET = "ghost-run:target";
const TARGET_NAME = "__room_target";
const STAND_IN = "ghost-run-stand-in";
const EMPTY = "ghost-run-empty";
const NETWORK = "the network";
const ASSET = /\.(css|scss|sass|less|json|png|jpe?g|gif|svg|webp|avif|ico|bmp)$/i;
const IDENTIFIER = /^[A-Za-z_$][\w$]*$/;
const LOADERS: Record<string, esbuild.Loader> = { ".ts": "ts", ".tsx": "tsx", ".js": "jsx", ".jsx": "jsx" };

function isAsset(specifier: string): boolean {
  return ASSET.test(specifier.replace(/[?#].*$/, ""));
}

// An own file the Analyzer did not read counts as the network, as in tier.ts.
function targetOf(ctx: BundleContext, from: string, specifier: string): Target {
  const r = ctx.resolver.resolve(from, specifier);
  if (r.kind === "asset") return { kind: "empty" };
  if (r.kind === "own") {
    const unread = ctx.skipped.has(r.file) || !ctx.parsed.has(r.file);
    return unread ? { kind: "stand-in", key: NETWORK } : { kind: "own", file: r.file };
  }
  if (isAsset(specifier)) return { kind: "empty" };
  return r.kind === "package" ? { kind: "stand-in", key: r.name } : { kind: "missing" };
}

function message(key: string): string {
  return key === OUTSIDE ? "needs a file outside the repo" : `needs ${key}`;
}

export function bundleContext(resolver: Resolver, files: ParsedFile[], skipped: string[]): BundleContext {
  const ctx: BundleContext = {
    resolver,
    parsed: new Set(files.map((f) => f.file)),
    skipped: new Set(skipped),
    names: new Map(),
  };
  ctx.names = standInNames(files, (from, specifier) => {
    const t = targetOf(ctx, from, specifier);
    return t.kind === "stand-in" ? t.key : null;
  });
  return ctx;
}

function exportName(name: string): string {
  return IDENTIFIER.test(name) ? name : JSON.stringify(name);
}

function entryCode(exported: string | null): string {
  const imported =
    exported === "default"
      ? `import ${TARGET_NAME} from "${TARGET}";`
      : `import { ${exported === null ? TARGET_NAME : `${exportName(exported)} as ${TARGET_NAME}`} } from "${TARGET}";`;
  return `${imported}\nglobalThis.__room = ${TARGET_NAME};\n`;
}

// The file text with code swapped for changed, or null when code does not start on line.
function withChange(text: string, edit: ChangedCode): string | null {
  const starts = [0];
  for (let i = 0; i < text.length; i++) if (text[i] === "\n") starts.push(i + 1);
  if (edit.line < 1 || edit.line > starts.length) return null;
  const at = text.indexOf(edit.code, starts[edit.line - 1]);
  const lineEnd = edit.line < starts.length ? starts[edit.line] : text.length + 1;
  if (at < 0 || at >= lineEnd) return null;
  return text.slice(0, at) + edit.changed + text.slice(at + edit.code.length);
}

function plugin(
  ctx: BundleContext,
  targetFile: string,
  appendFor: string | null,
  edit: ChangedCode | null,
): esbuild.Plugin {
  const root = ctx.resolver.root;
  const targetPath = path.join(root, targetFile);
  return {
    name: "ghost-run",
    setup(build) {
      build.onResolve({ filter: /.*/ }, (args) => {
        if (args.path === TARGET) return { path: targetPath };
        const t = targetOf(ctx, args.importer, args.path);
        if (t.kind === "own") return { path: path.join(root, t.file) };
        if (t.kind === "empty") return { path: "asset", namespace: EMPTY };
        if (t.kind === "stand-in") return { path: t.key, namespace: STAND_IN };
        return { errors: [{ text: "an import matches no file" }] };
      });
      build.onLoad({ filter: /.*/, namespace: STAND_IN }, (args) => ({
        contents: standInCode(message(args.path), ctx.names.get(args.path) ?? []),
        loader: "js",
      }));
      build.onLoad({ filter: /.*/, namespace: EMPTY }, () => ({ contents: "", loader: "empty" }));
      if (appendFor === null && edit === null) return;
      build.onLoad({ filter: /.*/, namespace: "file" }, (args) => {
        if (args.path !== targetPath) return undefined;
        let text = fs.readFileSync(targetPath, "utf8");
        if (edit !== null) {
          const next = withChange(text, edit);
          if (next === null) return { errors: [{ text: "the function text was not found on its line" }] };
          text = next;
        }
        if (appendFor !== null) text = `${text}\nexport { ${appendFor} as ${TARGET_NAME} };\n`;
        return { contents: text, loader: LOADERS[path.extname(targetPath).toLowerCase()] ?? "ts" };
      });
    },
  };
}

// exported is the function's export name, "default", or null when its file does not export it.
// edit, when given, bundles the changed function text instead of the text on disk.
export async function bundleFunction(
  ctx: BundleContext,
  file: string,
  name: string,
  exported: string | null,
  edit?: ChangedCode,
): Promise<BundleResult> {
  const root = ctx.resolver.root;
  try {
    const result = await esbuild.build({
      stdin: { contents: entryCode(exported), resolveDir: root, sourcefile: "ghost-run-entry.js", loader: "js" },
      bundle: true,
      format: "iife",
      target: "es2020",
      platform: "neutral",
      write: false,
      absWorkingDir: root,
      logLevel: "silent",
      jsx: "transform",
      tsconfigRaw: {},
      loader: LOADERS,
      plugins: [plugin(ctx, file, exported === null ? name : null, edit ?? null)],
    });
    const bundle = result.outputFiles[0]?.text;
    return bundle ? { ok: true, bundle } : { ok: false };
  } catch {
    return { ok: false };
  }
}

// Bundles every run function. A failed one turns read with "could not be bundled".
export async function bundleRunFunctions(
  ctx: BundleContext,
  files: ParsedFile[],
  tiers: Map<string, Tier>,
): Promise<{ bundles: Map<string, string>; failed: string[]; tiers: Map<string, Tier> }> {
  const bundles = new Map<string, string>();
  const failed: string[] = [];
  const next = new Map(tiers);
  for (const f of files) {
    for (const fn of f.functions) {
      const id = roomId(f.file, fn.name);
      if (tiers.get(id)?.tier !== "run") continue;
      const result = await bundleFunction(ctx, f.file, fn.name, fn.exportName);
      if (result.ok) bundles.set(id, result.bundle);
      else {
        failed.push(id);
        next.set(id, readTier("bundle"));
      }
    }
  }
  return { bundles, failed, tiers: next };
}
