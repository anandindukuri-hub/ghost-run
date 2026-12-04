import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import fc from "fast-check";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { contentType, distFile, distIsOld, needsBuild } from "../tools/dist.ts";

let tmp = "";
let dist = "";

beforeAll(() => {
  tmp = fs.mkdtempSync(path.join(os.tmpdir(), "ghost-run-dist-"));
  dist = path.join(tmp, "dist");
  fs.mkdirSync(path.join(dist, "assets"), { recursive: true });
  fs.mkdirSync(path.join(dist, "empty"));
  fs.writeFileSync(path.join(dist, "index.html"), "<!doctype html>\n");
  fs.writeFileSync(path.join(dist, "assets", "app.js"), "export {};\n");
  fs.writeFileSync(path.join(tmp, "secret.txt"), "outside\n");
  fs.symlinkSync(path.join(tmp, "secret.txt"), path.join(dist, "out.txt"));
});

afterAll(() => {
  fs.rmSync(tmp, { recursive: true, force: true });
});

describe("needsBuild", () => {
  it("builds when index.html is missing", () => {
    expect(needsBuild(null, [])).toBe(true);
  });

  it("builds when a source file is newer", () => {
    expect(needsBuild(100, [50, 101])).toBe(true);
  });

  it("keeps dist when no source file is newer", () => {
    expect(needsBuild(100, [50, 100])).toBe(false);
    expect(needsBuild(100, [])).toBe(false);
  });
});

// Feature: local-mode-and-flip, Property 10: The build check fires exactly when the app is missing or old
describe("Property 10: the build check fires exactly when the app is missing or old", () => {
  // Source times sit near the index time so equal times come up often.
  const offset = fc.oneof(
    fc.constant(0),
    fc.integer({ min: -3, max: 3 }),
    fc.double({ min: -1, max: 1, noNaN: true }),
  );
  const times = fc.tuple(
    fc.integer({ min: 0, max: 2_000_000_000_000 }),
    fc.boolean(),
    fc.array(offset, { maxLength: 8 }),
  );

  it("is true for a missing index and otherwise only when a source time is newer", () => {
    // **Validates: Requirements 2.1, 2.2, 2.3**
    fc.assert(
      fc.property(times, ([base, missing, offsets]) => {
        const indexMtime = missing ? null : base;
        const srcMtimes = offsets.map((d) => base + d);
        const expected = indexMtime === null || Math.max(...srcMtimes) > indexMtime;
        expect(needsBuild(indexMtime, srcMtimes)).toBe(expected);
      }),
      { numRuns: 200 },
    );
  });
});

describe("distIsOld", () => {
  it("reads index.html and the src/ times from disk", () => {
    const root = path.join(tmp, "app");
    fs.mkdirSync(path.join(root, "src", "player"), { recursive: true });
    const file = path.join(root, "src", "player", "a.ts");
    fs.writeFileSync(file, "export {};\n");
    expect(distIsOld(root)).toBe(true);

    fs.mkdirSync(path.join(root, "dist"));
    const index = path.join(root, "dist", "index.html");
    fs.writeFileSync(index, "<!doctype html>\n");
    fs.utimesSync(file, 1000, 1000);
    fs.utimesSync(index, 2000, 2000);
    expect(distIsOld(root)).toBe(false);

    fs.utimesSync(file, 3000, 3000);
    expect(distIsOld(root)).toBe(true);
  });
});

describe("distFile", () => {
  it("returns a file inside dist", () => {
    const real = fs.realpathSync(path.join(dist, "assets", "app.js"));
    expect(distFile(dist, "/assets/app.js")).toBe(real);
    expect(distFile(dist, "/assets/%61pp.js")).toBe(real);
  });

  it("gives null for a missing file, a folder and dist itself", () => {
    expect(distFile(dist, "/missing.js")).toBeNull();
    expect(distFile(dist, "/empty")).toBeNull();
    expect(distFile(dist, "/")).toBeNull();
  });

  it("gives null for a path out of dist", () => {
    expect(distFile(dist, "/../secret.txt")).toBeNull();
    expect(distFile(dist, "/%2e%2e/secret.txt")).toBeNull();
    expect(distFile(dist, "/out.txt")).toBeNull();
  });

  it("gives null for a bad escape, a NUL and a backslash", () => {
    expect(distFile(dist, "/%E0%A4%A")).toBeNull();
    expect(distFile(dist, "/index.html%00")).toBeNull();
    expect(distFile(dist, "/assets%5Capp.js")).toBeNull();
  });
});

// Feature: local-mode-and-flip, Property 11: A served file never escapes dist
describe("Property 11: a served file never escapes dist", () => {
  const segment = fc.constantFrom(
    "index.html", "assets", "app.js", "%61pp.js", "empty", "out.txt", "secret.txt", "dist",
    "missing.js", "..", ".", "", "%2e%2e", "%2E%2E", "%2e", "%2F", "%2f", "%5C", "%5c", "%00",
    "%E0%A4%A", "%", "%zz", "index.html%00", "assets%2Fapp.js", "..%2F..%2Fsecret.txt",
  );
  const fixed = fc.constantFrom(
    "/", "//", "/index.html", "//index.html", "/assets/app.js", "/assets//app.js",
    "/../secret.txt", "/%2e%2e/secret.txt", "/%2E%2E/secret.txt", "/sub/../../secret.txt",
    "/assets/../../secret.txt", "/%2e%2e%2fsecret.txt", "/..%2F..%2Fsecret.txt",
    "/..%5Csecret.txt", "/%5C..%5Csecret.txt", "/secret.txt%00", "/%00/../secret.txt",
    "//../secret.txt", "/../dist/out.txt", "/out.txt", "/empty", "/empty/", "/assets",
    "/missing.js", "/%E0%A4%A",
  );
  const built = fc.array(segment, { maxLength: 6 }).map((parts) => "/" + parts.join("/"));
  const request = fc.oneof(fixed, built);

  // A name that may be a folder, a missing file or the outside link, reached by a detour.
  const detour = fc.constantFrom("/", "//", "/./", "/assets/../", "/empty/../", "/%2e/", "/missing/../");
  const neverServed = fc.constantFrom("empty", "assets", "missing.js", "out.txt", "empty/", "assets/missing.js");

  it("returns null or a regular file whose Real path is inside dist", () => {
    // **Validates: Requirements 4.2, 4.3, 4.5, 4.6**
    const realRoot = fs.realpathSync(dist);
    const secret = fs.realpathSync(path.join(tmp, "secret.txt"));
    const served = new Set([
      fs.realpathSync(path.join(dist, "index.html")),
      fs.realpathSync(path.join(dist, "assets", "app.js")),
    ]);
    fc.assert(
      fc.property(request, (pathname) => {
        const result = distFile(dist, pathname);
        if (result === null) return;
        expect(result).not.toBe(secret);
        expect(served.has(result)).toBe(true);
        const real = fs.realpathSync(result);
        expect(real === realRoot || real.startsWith(realRoot + path.sep)).toBe(true);
        expect(fs.lstatSync(real).isFile()).toBe(true);
      }),
      { numRuns: 500 },
    );
  });

  it("always gives null for a folder, a missing file and the outside link", () => {
    // **Validates: Requirements 4.3, 4.5, 4.6**
    fc.assert(
      fc.property(detour, neverServed, (start, name) => {
        expect(distFile(dist, start + name)).toBeNull();
      }),
      { numRuns: 100 },
    );
  });
});

describe("contentType", () => {
  it("maps known extensions and marks text as UTF-8", () => {
    expect(contentType("index.html")).toBe("text/html; charset=utf-8");
    expect(contentType("a/app.JS")).toBe("text/javascript; charset=utf-8");
    expect(contentType("x.map")).toBe("application/json; charset=utf-8");
    expect(contentType("q.wasm")).toBe("application/wasm");
    expect(contentType("f.png")).toBe("image/png");
  });

  it("falls back to octet-stream", () => {
    expect(contentType("data.bin")).toBe("application/octet-stream");
    expect(contentType("README")).toBe("application/octet-stream");
  });
});
