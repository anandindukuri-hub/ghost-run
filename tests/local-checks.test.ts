import { Readable } from "node:stream";
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { isOwnHost, MAX_BODY, postAllowed, readJsonBody } from "../tools/local-checks.ts";

function source(chunks: Buffer[], headers: Record<string, string> = {}) {
  return Object.assign(Readable.from(chunks), { headers });
}

describe("readJsonBody", () => {
  it("parses a small JSON body", async () => {
    const body = Buffer.from('{"roomId":"a#b","write":false}', "utf8");
    const result = await readJsonBody(source([body], { "content-length": String(body.length) }));
    expect(result).toEqual({ ok: true, body: { roomId: "a#b", write: false } });
  });

  it("parses a body split across chunks with a multi byte character", async () => {
    const bytes = Buffer.from('"wait…"', "utf8");
    const result = await readJsonBody(source([bytes.subarray(0, 6), bytes.subarray(6)]));
    expect(result).toEqual({ ok: true, body: "wait…" });
  });

  it("gives 400 for a body that is not JSON", async () => {
    const result = await readJsonBody(source([Buffer.from("{not json", "utf8")]));
    expect(result).toEqual({ ok: false, status: 400 });
  });

  it("gives 400 for an empty body", async () => {
    expect(await readJsonBody(source([]))).toEqual({ ok: false, status: 400 });
  });

  it("gives 400 for bytes that are not UTF-8", async () => {
    const result = await readJsonBody(source([Buffer.from([0x22, 0xff, 0x22])]));
    expect(result).toEqual({ ok: false, status: 400 });
  });

  it("gives 413 at once when Content-Length is over 1 MB", async () => {
    const result = await readJsonBody(source([], { "content-length": String(MAX_BODY + 1) }));
    expect(result).toEqual({ ok: false, status: 413 });
  });

  it("gives 413 for a streamed body past 1 MB with no Content-Length", async () => {
    const chunk = Buffer.alloc(64 * 1024, 0x20);
    const chunks = Array.from({ length: MAX_BODY / chunk.length }, () => chunk);
    chunks.push(Buffer.from("1"));
    expect(await readJsonBody(source(chunks))).toEqual({ ok: false, status: 413 });
  });

  it("accepts a body of exactly 1 MB", async () => {
    const text = `"${"a".repeat(MAX_BODY - 2)}"`;
    const result = await readJsonBody(source([Buffer.from(text, "utf8")]));
    expect(result.ok).toBe(true);
  });

  it("gives 400 when the request is aborted", async () => {
    const req = Object.assign(new Readable({ read() {} }), { headers: {} });
    const pending = readJsonBody(req);
    req.push(Buffer.from('{"a":', "utf8"));
    req.emit("aborted");
    expect(await pending).toEqual({ ok: false, status: 400 });
  });
});

// Feature: local-mode-and-flip, Property 8: The host check accepts only the server's own address
describe("isOwnHost", () => {
  const portArb = fc.integer({ min: 1, max: 65535 });
  const ownName = fc.constantFrom("127.0.0.1", "localhost");
  const otherName = fc.oneof(
    fc.constantFrom(
      "evil.example",
      "127.0.0.2",
      "0.0.0.0",
      "[::1]",
      "LOCALHOST",
      "Localhost",
      "localhost.",
      "127.0.0.1.nip.io",
      "",
    ),
    fc.string({ maxLength: 20 }).filter((s) => s !== "127.0.0.1" && s !== "localhost"),
  );

  type Case = { host: string | undefined; port: number; own: boolean };

  const caseArb: fc.Arbitrary<Case> = portArb.chain((port) =>
    fc.oneof(
      ownName.map((name) => ({ host: `${name}:${port}`, port, own: true })),
      fc
        .tuple(ownName, portArb.filter((p) => p !== port))
        .map(([name, other]) => ({ host: `${name}:${other}`, port, own: false })),
      otherName.map((name) => ({ host: `${name}:${port}`, port, own: false })),
      fc
        .tuple(ownName, fc.string({ minLength: 1, maxLength: 3 }), fc.boolean())
        .map(([name, extra, lead]) => ({
          host: lead ? `${extra}${name}:${port}` : `${name}:${port}${extra}`,
          port,
          own: false,
        })),
      ownName.map((name) => ({ host: name, port, own: false })),
      fc.constant({ host: undefined, port, own: false }),
    ),
  );

  it("is true exactly for 127.0.0.1:<port> and localhost:<port> with the same port", () => {
    fc.assert(
      fc.property(caseArb, ({ host, port, own }) => {
        expect(isOwnHost(host, port)).toBe(own);
      }),
      { numRuns: 300 },
    );
  });
});

// Feature: local-mode-and-flip, Property 9: The post check accepts only JSON with the page's header
describe("postAllowed", () => {
  const mixedCase = (text: string) =>
    fc
      .array(fc.boolean(), { minLength: text.length, maxLength: text.length })
      .map((ups) => [...text].map((ch, i) => (ups[i] ? ch.toUpperCase() : ch)).join(""));
  const space = fc.constantFrom("", " ", "  ", "\t", " \t");
  const param = fc.constantFrom("", ";", "; charset=utf-8", ";charset=UTF-8", " ; boundary=x", "; a=b; c=d");

  const jsonType = fc
    .tuple(space, mixedCase("application/json"), space, param)
    .map(([lead, media, trail, p]) => lead + media + trail + p);

  const otherMedia = fc.oneof(
    fc.constantFrom(
      "application/json5",
      "text/json",
      "application/jsonx",
      "application/x-json",
      "application/ld+json",
      "application/json/",
      "application /json",
      "application/ json",
      "text/plain",
      "application/x-www-form-urlencoded",
      "multipart/form-data",
      "application",
      "json",
      "",
    ),
    fc.string({ maxLength: 20 }).filter((s) => !s.toLowerCase().includes("json")),
  );
  const otherType = fc.oneof(
    fc
      .tuple(space, otherMedia.chain(mixedCase), space, param)
      .map(([lead, media, trail, p]) => lead + media + trail + p),
    param.map((p) => `text/plain${p === "" ? ";" : p}; application/json`),
  );

  const otherHeader = fc.oneof(
    fc.constantFrom("1 ", " 1", "01", "1.0", "true", "yes", "", "0", "2", "11", "１"),
    fc.string({ maxLength: 5 }).filter((s) => s !== "1"),
  );

  type Case = { contentType: string | undefined; ghostRun: string | undefined; allowed: boolean };

  const caseArb: fc.Arbitrary<Case> = fc.oneof(
    jsonType.map((contentType) => ({ contentType, ghostRun: "1", allowed: true })),
    fc
      .tuple(jsonType, fc.option(otherHeader, { nil: undefined }))
      .map(([contentType, ghostRun]) => ({ contentType, ghostRun, allowed: false })),
    fc
      .tuple(fc.option(otherType, { nil: undefined }), fc.constant("1"))
      .map(([contentType, ghostRun]) => ({ contentType, ghostRun, allowed: false })),
    fc
      .tuple(fc.option(otherType, { nil: undefined }), fc.option(otherHeader, { nil: undefined }))
      .map(([contentType, ghostRun]) => ({ contentType, ghostRun, allowed: false })),
  );

  it("is true exactly for an application/json media type with X-Ghost-Run exactly 1", () => {
    fc.assert(
      fc.property(caseArb, ({ contentType, ghostRun, allowed }) => {
        expect(postAllowed(contentType, ghostRun)).toBe(allowed);
      }),
      { numRuns: 300 },
    );
  });
});
