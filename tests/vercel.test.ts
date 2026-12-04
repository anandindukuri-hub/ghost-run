import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = path.resolve(import.meta.dirname, "..");

const EXPECTED = {
  $schema: "https://openapi.vercel.sh/vercel.json",
  outputDirectory: "dist",
  headers: [
    {
      source: "/(.*)",
      headers: [
        {
          key: "Content-Security-Policy",
          value:
            "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; worker-src 'self'; img-src 'self' data:; connect-src 'self'",
        },
        { key: "X-Content-Type-Options", value: "nosniff" },
        { key: "Referrer-Policy", value: "no-referrer" },
      ],
    },
  ],
};

function readVercel(): Record<string, unknown> {
  return JSON.parse(fs.readFileSync(path.join(ROOT, "vercel.json"), "utf8")) as Record<string, unknown>;
}

describe("vercel.json", () => {
  it("holds exactly the deploy file from Requirement 26.1", () => {
    expect(readVercel()).toStrictEqual(EXPECTED);
  });

  it("holds only $schema, outputDirectory and headers", () => {
    expect(Object.keys(readVercel()).sort()).toEqual(["$schema", "headers", "outputDirectory"]);
  });

  it("runs no server code", () => {
    const keys = Object.keys(readVercel());
    for (const key of ["rewrites", "functions", "builds", "routes"]) {
      expect(keys).not.toContain(key);
    }
  });
});
