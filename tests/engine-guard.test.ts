import { spawnSync } from "node:child_process";
import { describe, expect, it } from "vitest";

function run(toolInput: unknown) {
  const result = spawnSync("node", ["tools/engine-guard.ts"], {
    input: JSON.stringify({ tool_name: "write", tool_input: toolInput }),
    encoding: "utf8",
  });
  return { code: result.status, stderr: result.stderr };
}

describe("engine-guard", () => {
  it("blocks an engine write that calls fetch", () => {
    const out = run({
      path: "/tmp/ghost-run/src/engine/grader.ts",
      text: 'import { x } from "left-pad";\nawait fetch("/a");\n',
    });
    expect(out.code).toBe(2);
    expect(out.stderr).toContain("src/engine stays offline and model free.");
  });

  it("allows a clean engine write", () => {
    const out = run({
      path: "/tmp/ghost-run/src/engine/grader.ts",
      text: 'import { a } from "./types.ts";\nimport "quickjs-emscripten-core";\nexport const b = a;\n',
    });
    expect(out.code).toBe(0);
  });

  it("allows a tools write that imports the engine and esbuild", () => {
    const out = run({
      path: "/tmp/ghost-run/tools/x.ts",
      text: 'import { t } from "../src/engine/types.ts";\nimport { build } from "esbuild";\nawait fetch("/a");\n',
    });
    expect(out.code).toBe(0);
  });

  it("ignores text that only mentions src/engine/", () => {
    const out = run({
      path: "/tmp/ghost-run/README.md",
      text: "See src/engine/ and https://example.test",
    });
    expect(out.code).toBe(0);
  });
});
