import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { showInvisible } from "../engine/invisible.ts";
import type { DefenseBug, Room, RoomPack } from "../engine/types.ts";
import { loadLocalPack, loadPack, packValue, usableDefenseBug } from "./pack.ts";
import type { FetchFn } from "./pack.ts";

// The only characters a pack name may hold.
const ALLOWED = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";

// If a name ever reached fetch, the stub would serve this pack and the load would succeed.
const GOOD_PACK: RoomPack = { repo: "crosscheck-demo", generatedAt: "2026-01-01T00:00:00Z", rooms: [] };

// A fetch that records every address it is asked for.
function stubFetch(): { fetchFn: FetchFn; urls: string[] } {
  const urls: string[] = [];
  const fetchFn: FetchFn = async (url) => {
    urls.push(url);
    return { ok: true, text: async () => JSON.stringify(GOOD_PACK) };
  };
  return { fetchFn, urls };
}

// The message design.md gives for a name that cannot load.
function couldNotLoad(name: string): string {
  return `Could not load "${showInvisible(name)}". Check the name in the address.`;
}

// Every printable ASCII character outside the set: the space and the punctuation.
const ASCII_OUTSIDE = Array.from({ length: 95 }, (_, i) => String.fromCharCode(32 + i)).filter(
  (ch) => !ALLOWED.includes(ch),
);
// Letters and digits outside ASCII, a combining accent and look-alikes of a, K, A, 1, - and _.
const NON_ASCII = [
  "\u00E9", "\u00DF", "\u03A9", "\u4E2D", "\u0131", "\u00B2", "\u0663", "\u0301",
  "\u0430", "\u212A", "\uFF21", "\uFF11", "\u2010", "\u2013", "\u2212", "\uFF3F",
];
// Invisible characters, which the message shows as markers such as <NBSP>.
const INVISIBLE = [
  "\u00A0", "\t", "\n", "\r", "\u0000", "\u200B", "\u200C", "\u200D", "\uFEFF", "\u2009", "\u2028",
];
// Emoji past U+FFFF, one of them joined with a zero width joiner.
const EMOJI = ["\u{1F47B}", "\u{1F3C1}", "\u{1F469}\u200D\u{1F4BB}"];
// A JavaScript string can hold a lone surrogate but an address cannot.
const LONE_SURROGATES = ["\uD800", "\uDBFF", "\uDC00", "\uDFFF"];
const LONE_SURROGATE = /\p{Cs}/u;

const outsideChar = fc.oneof(
  { weight: 3, arbitrary: fc.constantFrom(...ASCII_OUTSIDE) },
  { weight: 2, arbitrary: fc.constantFrom(...NON_ASCII) },
  { weight: 2, arbitrary: fc.constantFrom(...INVISIBLE) },
  { weight: 1, arbitrary: fc.constantFrom(...EMOJI) },
  { weight: 1, arbitrary: fc.constantFrom(...LONE_SURROGATES) },
  {
    weight: 2,
    arbitrary: fc
      .integer({ min: 0, max: 0x10ffff })
      .map((cp) => String.fromCodePoint(cp))
      .filter((ch) => !ALLOWED.includes(ch)),
  },
);
// Mostly allowed characters, so most names look almost right.
const someText = fc.string({
  unit: fc.oneof({ weight: 3, arbitrary: fc.constantFrom(...ALLOWED) }, outsideChar),
  maxLength: 8,
});
// One character outside the set with text on each side. Either side can be empty.
const badNameArb = fc
  .tuple(someText, outsideChar, someText)
  .map(([before, outside, after]) => before + outside + after);

describe("loadPack", () => {
  // Feature: run-and-grade, Property 13: Pack name rejection
  // **Validates: Requirements 14.7**
  it("rejects a name with a character outside the allowed set and fetches nothing", async () => {
    const runs = 1000;
    const seen = { start: 0, middle: 0, end: 0, address: 0 };
    await fc.assert(
      fc.asyncProperty(badNameArb, fc.boolean(), async (name, viaAddress) => {
        let value: string | null = name;
        // encodeURIComponent throws on a lone surrogate, so those names skip the address.
        if (viaAddress && !LONE_SURROGATE.test(name)) {
          value = packValue("?pack=" + encodeURIComponent(name));
          expect(value).toBe(name);
          seen.address++;
        }
        const { fetchFn, urls } = stubFetch();
        const result = await loadPack(value, fetchFn);
        expect(result).toStrictEqual({ ok: false, message: couldNotLoad(name) });
        // Nothing was fetched, so neither this name nor the default smart pack loaded.
        expect(urls).toEqual([]);
        const outside = [...name].map((ch) => !ALLOWED.includes(ch));
        if (outside[0]) seen.start++;
        if (outside.slice(1, -1).includes(true)) seen.middle++;
        if (outside.at(-1)) seen.end++;
      }),
      { numRuns: runs },
    );
    // A character outside the set came at the start of about one name in three, in the middle
    // of most and at the end of about one in three.
    expect(seen.start).toBeGreaterThan(runs / 10);
    expect(seen.middle).toBeGreaterThan(runs / 10);
    expect(seen.end).toBeGreaterThan(runs / 10);
    // About two in five names came in through the address.
    expect(seen.address).toBeGreaterThan(runs / 4);
  });
});

describe("loadLocalPack", () => {
  const LOCAL_FAILED = {
    ok: false,
    message: "Could not load the functions from your repo. Check the terminal where Ghost Run runs.",
  };

  // A fetch that records each address and answers with the given status and body.
  function replyWith(ok: boolean, body: string): { fetchFn: FetchFn; urls: string[] } {
    const urls: string[] = [];
    const fetchFn: FetchFn = async (url) => {
      urls.push(url);
      return { ok, text: async () => body };
    };
    return { fetchFn, urls };
  }

  it("fetches only /api/pack and returns the pack", async () => {
    const { fetchFn, urls } = replyWith(true, JSON.stringify(GOOD_PACK));
    const result = await loadLocalPack(fetchFn);
    expect(result).toStrictEqual({ ok: true, name: "crosscheck-demo", pack: GOOD_PACK });
    expect(urls).toEqual(["/api/pack"]);
  });

  it("gives the message on a failed fetch", async () => {
    const urls: string[] = [];
    const fetchFn: FetchFn = async (url) => {
      urls.push(url);
      throw new TypeError("Failed to fetch");
    };
    expect(await loadLocalPack(fetchFn)).toStrictEqual(LOCAL_FAILED);
    expect(urls).toEqual(["/api/pack"]);
  });

  it("gives the message on a status that is not OK", async () => {
    const { fetchFn } = replyWith(false, JSON.stringify(GOOD_PACK));
    expect(await loadLocalPack(fetchFn)).toStrictEqual(LOCAL_FAILED);
  });

  it("gives the message on a body that is not a room pack", async () => {
    for (const body of ["<!doctype html>", "null", "[]", '{"repo":"x"}', '{"repo":1,"rooms":[]}']) {
      const { fetchFn } = replyWith(true, body);
      expect(await loadLocalPack(fetchFn)).toStrictEqual(LOCAL_FAILED);
    }
  });
});

describe("usableDefenseBug", () => {
  const room: Room = {
    id: "src/a.ts#pick",
    file: "src/a.ts",
    name: "pick",
    line: 10,
    code: "function pick(a, b) {\n  return a > b ? a : b;\n}",
    tier: "run",
    usedBy: 1,
    params: [],
    returns: "unknown",
    bundle: "globalThis.__room = pick;",
    inputs: [],
    ghosts: [],
  };
  const bug: DefenseBug = {
    roomId: room.id,
    rule: "compare-flip",
    line: 11,
    code: "function pick(a, b) {\n  return a < b ? a : b;\n}",
    bundle: "globalThis.__room = pickCopy;",
  };
  const packWith = (rooms: Room[], defenseBugs?: unknown): RoomPack =>
    ({ repo: "demo", generatedAt: "2026-01-01T00:00:00Z", rooms, defenseBugs }) as RoomPack;

  it("returns the first usable entry with its Room", () => {
    const later = { ...bug, line: 12 };
    expect(usableDefenseBug(packWith([room], [bug, later]))).toStrictEqual({ bug, room });
  });

  it("skips entries that break one condition", () => {
    const readRoom: Room = { ...room, id: "src/a.ts#read", tier: "read" };
    const broken: unknown[] = [
      null,
      { ...bug, roomId: "src/a.ts#missing" },
      { ...bug, roomId: readRoom.id },
      { ...bug, bundle: "" },
      { ...bug, line: 9 },
      { ...bug, line: 13 },
      { ...bug, line: 11.5 },
      { ...bug, code: "function pick() {}" },
    ];
    expect(usableDefenseBug(packWith([room, readRoom], broken))).toBeNull();
    const last = { ...bug, line: 10 };
    expect(usableDefenseBug(packWith([room, readRoom], [...broken, last]))).toStrictEqual({ bug: last, room });
  });

  it("returns null when the Room has no bundle or the pack has no list", () => {
    expect(usableDefenseBug(packWith([{ ...room, bundle: "" }], [bug]))).toBeNull();
    expect(usableDefenseBug(packWith([room]))).toBeNull();
    expect(usableDefenseBug(packWith([room], "not a list"))).toBeNull();
  });

  // Code text with the given number of lines, joined with \n or \r\n.
  const codeText = (lines: number, crlf: boolean): string =>
    Array.from({ length: lines }, (_, k) => `  line ${k}`).join(crlf ? "\r\n" : "\n");

  const roomSpec = fc.record({
    line: fc.integer({ min: 1, max: 200 }),
    lines: fc.integer({ min: 1, max: 6 }),
    crlf: fc.boolean(),
    readHasBundle: fc.boolean(),
  });
  const KINDS = ["usable", "missing", "read", "emptyBundle", "outside"] as const;
  type Kind = (typeof KINDS)[number];
  const bugSpec = fc.record({
    kind: fc.constantFrom(...KINDS),
    pick: fc.nat(),
    offset: fc.nat(),
    lines: fc.integer({ min: 1, max: 6 }),
    crlf: fc.boolean(),
    after: fc.boolean(),
  });

  // Feature: mock-defense-and-brief, Property 13: The Usable_Defense_Bug is the first usable entry
  // **Validates: Requirements 4.3, 5.1, 5.4**
  it("returns the first entry that meets every condition with its Room, or null", () => {
    const runs = 300;
    const seen = { none: 0, first: 0, later: 0 };
    fc.assert(
      fc.property(
        fc.array(roomSpec, { minLength: 1, maxLength: 4 }),
        fc.array(roomSpec, { minLength: 1, maxLength: 3 }),
        fc.array(bugSpec, { maxLength: 8 }),
        (runSpecs, readSpecs, bugSpecs) => {
          const makeRoom = (s: typeof runSpecs[number], i: number, tier: "run" | "read"): Room => ({
            ...room,
            id: `src/${tier}${i}.ts#fn${i}`,
            file: `src/${tier}${i}.ts`,
            name: `fn${i}`,
            line: s.line,
            code: codeText(s.lines, s.crlf),
            tier,
            bundle: tier === "run" || s.readHasBundle ? `globalThis.__room = fn${i};` : undefined,
          });
          const runRooms = runSpecs.map((s, i) => makeRoom(s, i, "run"));
          const readRooms = readSpecs.map((s, i) => makeRoom(s, i, "read"));

          // Each entry is built to be usable or to break exactly one condition.
          const entries = bugSpecs.map((s, i): { kind: Kind; bug: DefenseBug; room: Room } => {
            const target = s.kind === "read" ? readRooms[s.pick % readRooms.length] : runRooms[s.pick % runRooms.length];
            const roomLines = target.code.split(/\r?\n/).length;
            const count = Math.min(roomLines, s.lines);
            let line = target.line + (s.offset % count);
            if (s.kind === "outside") {
              line = s.after ? target.line + count + (s.offset % 5) : target.line - 1 - (s.offset % 5);
            }
            const bug: DefenseBug = {
              roomId: s.kind === "missing" ? `src/gone${i}.ts#gone` : target.id,
              rule: "compare-flip",
              line,
              code: codeText(s.lines, s.crlf),
              bundle: s.kind === "emptyBundle" ? "" : `globalThis.__room = copy${i};`,
            };
            return { kind: s.kind, bug, room: target };
          });

          const pack = packWith([...runRooms, ...readRooms], entries.map((e) => e.bug));
          const index = entries.findIndex((e) => e.kind === "usable");
          const result = usableDefenseBug(pack);
          if (index === -1) {
            expect(result).toBeNull();
            seen.none++;
          } else {
            expect(result).not.toBeNull();
            expect(result?.bug).toBe(entries[index].bug);
            expect(result?.room).toBe(entries[index].room);
            if (index === 0) seen.first++;
            else seen.later++;
          }
        },
      ),
      { numRuns: runs },
    );
    // Packs with no usable entry, a usable first entry and a usable entry after broken ones all came up.
    expect(seen.none).toBeGreaterThan(runs / 20);
    expect(seen.first).toBeGreaterThan(runs / 20);
    expect(seen.later).toBeGreaterThan(runs / 20);
  });
});
