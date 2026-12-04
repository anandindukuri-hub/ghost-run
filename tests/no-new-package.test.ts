import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = path.resolve(import.meta.dirname, "..");

type PackageJson = {
  scripts?: Record<string, string>;
  dependencies?: Record<string, string>;
  devDependencies?: Record<string, string>;
};

// The lists in package.json before the website-and-deploy slice.
const DEPENDENCIES = [
  "@jitl/quickjs-singlefile-browser-release-sync",
  "quickjs-emscripten-core",
  "react",
  "react-dom",
];
const DEV_DEPENDENCIES = [
  "@jitl/quickjs-wasmfile-release-sync",
  "@types/node",
  "@types/react",
  "@types/react-dom",
  "@vitejs/plugin-react",
  "esbuild",
  "fast-check",
  "oxlint",
  "typescript",
  "vite",
  "vitest",
];
const SCRIPTS_BEFORE = ["dev", "build", "lint", "preview", "test", "analyze", "local", "demo:loop", "demo:network"];

function readPackage(): PackageJson {
  return JSON.parse(fs.readFileSync(path.join(ROOT, "package.json"), "utf8")) as PackageJson;
}

function names(list: Record<string, string> | undefined): string[] {
  return Object.keys(list ?? {}).sort();
}

describe("no new package", () => {
  it("lists exactly the dependencies from before this slice", () => {
    expect(names(readPackage().dependencies)).toEqual([...DEPENDENCIES].sort());
  });

  it("lists exactly the devDependencies from before this slice", () => {
    expect(names(readPackage().devDependencies)).toEqual([...DEV_DEPENDENCIES].sort());
  });

  it("adds build:examples as the one new script", () => {
    const scripts = readPackage().scripts ?? {};
    expect(names(scripts)).toEqual([...SCRIPTS_BEFORE, "build:examples"].sort());
    expect(scripts["build:examples"]).toBe("node tools/examples.ts");
  });
});
