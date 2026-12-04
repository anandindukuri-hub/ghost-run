// Copies tests/fixtures/ghost-run-fixture to a temp folder and adds the files git cannot hold.
// Also copies tests/fixtures/ghosts-fixture for the ghost tests and
// tests/fixtures/defense-fixture for the planter's Analyzer test.
// Tests pass the copy's path to the Analyzer as data. They never import a fixture file.
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const FIXTURE = fileURLToPath(new URL("./fixtures/ghost-run-fixture", import.meta.url));

// Marker strings that must never appear in a pack.
export const IGNORED_MARKER = "FIXTURE_IGNORED_CONTENT";
export const OUTSIDE_MARKER = "FIXTURE_OUTSIDE_CONTENT";
export const SKIPPED_MARKER = "FIXTURE_SKIPPED_CONTENT";

export type FixtureCopy = {
  root: string; // the copy, a folder named ghost-run-fixture
  outside: string; // the second temp folder, outside the copy
  cleanup: () => Promise<void>;
};

const SKIPPED_FILES: Record<string, string> = {
  "node_modules/left-pad-fixture/index.js": "module.exports = function leftPad(s, n) { return s.padStart(n); };\n",
  "dist/index.js": "export function fromDist() {\n  return \"FIXTURE_SKIPPED_CONTENT dist\";\n}\n",
  "build/index.js": "export function fromBuild() {\n  return \"FIXTURE_SKIPPED_CONTENT build\";\n}\n",
  ".next/server.js": "export function fromNext() {\n  return \"FIXTURE_SKIPPED_CONTENT next\";\n}\n",
  "coverage/report.js": "export function fromCoverage() {\n  return \"FIXTURE_SKIPPED_CONTENT coverage\";\n}\n",
  "src/math.test.ts": "export function fromTest(): string {\n  return \"FIXTURE_SKIPPED_CONTENT test\";\n}\n",
  "src/math.spec.ts": "export function fromSpec(): string {\n  return \"FIXTURE_SKIPPED_CONTENT spec\";\n}\n",
};

// A source file just over 200 KB, so the walk must skip it by size.
function hugeFile(): string {
  const head = "export function huge(): string {\n  return \"FIXTURE_SKIPPED_CONTENT huge\";\n}\n";
  return head + "// padding\n".repeat(Math.ceil((201 * 1024) / 11));
}

async function writeFile(root: string, rel: string, text: string): Promise<void> {
  const file = path.join(root, rel);
  await fs.mkdir(path.dirname(file), { recursive: true });
  await fs.writeFile(file, text);
}

const GHOSTS_FIXTURE = fileURLToPath(new URL("./fixtures/ghosts-fixture", import.meta.url));

export type GhostsFixtureCopy = {
  root: string; // the copy, a folder named ghosts-fixture
  cleanup: () => Promise<void>;
};

// Copies tests/fixtures/ghosts-fixture as is. It needs no added files.
export async function copyGhostsFixture(): Promise<GhostsFixtureCopy> {
  const base = await fs.mkdtemp(path.join(os.tmpdir(), "ghosts-fixture-"));
  const cleanup = () => fs.rm(base, { recursive: true, force: true });
  try {
    const root = path.join(base, "ghosts-fixture");
    await fs.cp(GHOSTS_FIXTURE, root, { recursive: true });
    return { root, cleanup };
  } catch (error) {
    await cleanup();
    throw error;
  }
}

const DEFENSE_FIXTURE = fileURLToPath(new URL("./fixtures/defense-fixture", import.meta.url));

export type DefenseFixtureCopy = {
  root: string; // the copy, a folder named defense-fixture
  cleanup: () => Promise<void>;
};

// Copies tests/fixtures/defense-fixture as is for the planter's Analyzer test.
export async function copyDefenseFixture(): Promise<DefenseFixtureCopy> {
  const base = await fs.mkdtemp(path.join(os.tmpdir(), "defense-fixture-"));
  const cleanup = () => fs.rm(base, { recursive: true, force: true });
  try {
    const root = path.join(base, "defense-fixture");
    await fs.cp(DEFENSE_FIXTURE, root, { recursive: true });
    return { root, cleanup };
  } catch (error) {
    await cleanup();
    throw error;
  }
}

export async function copyFixture(): Promise<FixtureCopy> {
  const base = await fs.mkdtemp(path.join(os.tmpdir(), "ghost-run-fixture-"));
  let outside = "";
  let done = false;
  const cleanup = async () => {
    if (done) return;
    done = true;
    await fs.rm(base, { recursive: true, force: true });
    if (outside) await fs.rm(outside, { recursive: true, force: true });
  };

  try {
    outside = await fs.mkdtemp(path.join(os.tmpdir(), "ghost-run-outside-"));
    const root = path.join(base, "ghost-run-fixture");
    await fs.cp(FIXTURE, root, { recursive: true });

    await writeFile(root, ".ghost-run/ignore", "src/net/**\n");
    for (const [rel, text] of Object.entries(SKIPPED_FILES)) await writeFile(root, rel, text);
    await writeFile(root, "src/huge.ts", hugeFile());

    const secret = path.join(outside, "secret.ts");
    await fs.writeFile(secret, `export function secret(): string {\n  return "${OUTSIDE_MARKER}";\n}\n`);
    await fs.symlink(secret, path.join(root, "src/outside.ts"));

    return { root, outside, cleanup };
  } catch (error) {
    await cleanup();
    throw error;
  }
}
