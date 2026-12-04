// The Video_Paths of Requirement 33, walked over the committed packs with their exact inputs.
// Each step runs the same functions the screens call. Repo code runs only inside QuickJS.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, describe, expect, it } from "vitest";
import { buildBrief, lineText } from "../src/engine/brief.ts";
import { decode } from "../src/engine/encode.ts";
import { exposeCheck } from "../src/engine/expose.ts";
import type { Side } from "../src/engine/expose.ts";
import type { Attempt } from "../src/engine/fit.ts";
import { fit } from "../src/engine/fit.ts";
import { grade } from "../src/engine/grade.ts";
import { printValue } from "../src/engine/literal.ts";
import type { Ghost, Room, RoomPack } from "../src/engine/types.ts";
import { buildChoices } from "../src/player/choices.ts";
import { flipRequest } from "../src/player/flipView.ts";
import { attemptFor, beatInputs, isStale, pickNext } from "../src/player/inputFlow.ts";
import { readMatchedRows } from "../src/player/matchedRows.ts";
import { usableDefenseBug } from "../src/player/pack.ts";
import { RACE_ROOM, ROOM_1978 } from "../src/player/route.ts";
import { addFiled, addPrediction, briefFacts, EMPTY_SESSION, setExposed } from "../src/player/session.ts";
import { websiteTexts } from "../src/player/websiteFlip.ts";
import { handleFlip } from "../tools/flip-request.ts";
import { readTypedAnswer, runBundle } from "../tools/node-sandbox.ts";

const EXAMPLES = fileURLToPath(new URL("../public/examples/", import.meta.url));

function readPack(name: string): RoomPack {
  return JSON.parse(fs.readFileSync(path.join(EXAMPLES, name + ".json"), "utf8")) as RoomPack;
}

function roomOf(pack: RoomPack, id: string): Room {
  const room = pack.rooms.find((r) => r.id === id);
  if (room === undefined) throw new Error("No room " + id);
  return room;
}

// One Check as the Function_Screen does it: run the code, read the typed answer, grade.
async function check(room: Room, index: number, text: string): Promise<{ attempt: Attempt; equal: boolean }> {
  const run = await runBundle({ bundle: room.bundle ?? "", args: room.inputs[index] });
  const read = await readTypedAnswer(text);
  if (!run.ok || !read.ok) throw new Error("Could not run or read at input " + index);
  const live = decode(run.value);
  const answer = decode(read.value);
  expect(isStale(room, index, live)).toBe(false);
  return { attempt: attemptFor(room, index, answer, live), equal: grade(live, answer).equal };
}

function choiceBoxes(room: Room, index: number): string[] {
  return buildChoices(room, index).map((c) => c.box);
}

function ruleOf(found: Ghost | "split" | "none"): string {
  return typeof found === "object" ? found.rule : found;
}

const crosscheck = readPack("crosscheck");
const pack1978 = readPack("buggy-1978");
const temps: string[] = [];

afterAll(() => {
  for (const dir of temps) fs.rmSync(dir, { recursive: true, force: true });
});

describe("Video_Path 1: the Home_Page Replay (Requirement 33.1)", () => {
  it("has the topScores sort-numeric ghost split at line 3 with both results", () => {
    const room = roomOf(crosscheck, RACE_ROOM);
    const ghost = room.ghosts.find((g) => g.rule === "sort-numeric");
    expect(ghost?.line).toBe(3);
    expect(ghost?.before).toBe("  return scores.sort().reverse();");
    expect(room.code.split("\n")[3 - room.line].trim()).toBe("return scores.sort().reverse();");
    expect(room.inputs[0]).toBe("[[10, 9, 2]]");
    expect(decode(room.outputs?.[0] ?? "")).toEqual([9, 2, 10]);
    expect(decode(ghost?.outputs?.[0] ?? "")).toEqual([10, 9, 2]);
  });
});

describe("Video_Path 2: The_1978_Room (Requirement 33.2)", () => {
  const room = roomOf(pack1978, ROOM_1978);

  it("125 then 401 names the ghost, then The code's answer beats it", async () => {
    expect(room.startHere).toBe(true);
    expect(room.codeAnswerOnly).toBe(true);
    expect(room.inputs[0]).toBe("[143, 28]");
    expect(choiceBoxes(room, 0)).toContain("125");

    const first = await check(room, 0, "125");
    expect(first.equal).toBe(false);
    expect(fit(room, [first.attempt])).toBe("none");

    const next = pickNext(room, [first.attempt]);
    expect(next).toBe(2);
    expect(room.inputs[2]).toBe("[400, 1]");
    expect(choiceBoxes(room, 2)).toContain("401");

    const second = await check(room, 2, "401");
    expect(second.equal).toBe(false);
    const attempts = [first.attempt, second.attempt];
    const named = fit(room, attempts);
    expect(ruleOf(named)).toBe("buggy-1978");

    // The code's answer: two new inputs where the ghost and the code disagree.
    const ghostAt = room.ghosts.findIndex((g) => g.rule === "buggy-1978");
    const beat = beatInputs(room, ghostAt, attempts);
    expect(beat).toHaveLength(2);
    for (const index of beat) {
      expect(attempts.some((a) => a.index === index)).toBe(false);
      const right = printValue(decode(room.outputs?.[index] ?? ""));
      expect((await check(room, index, right)).equal).toBe(true);
    }
  });
});

describe("Video_Path 3: topScores (Requirement 33.3)", () => {
  const room = roomOf(crosscheck, RACE_ROOM);
  const ghost = room.ghosts.find((g) => g.rule === "sort-numeric");

  async function namedAttempts(): Promise<Attempt[]> {
    const first = await check(room, 0, "[10, 9, 2]");
    expect(first.equal).toBe(false);
    expect(pickNext(room, [first.attempt])).toBe(1);
    expect(room.inputs[1]).toBe("[[100, 25, 3]]");
    const second = await check(room, 1, "[100, 25, 3]");
    expect(second.equal).toBe(false);
    return [first.attempt, second.attempt];
  }

  it("[10, 9, 2] then [100, 25, 3] names sort-numeric", async () => {
    expect(choiceBoxes(room, 0)).toEqual(expect.arrayContaining(["[10, 9, 2]", "[9, 2, 10]"]));
    expect(choiceBoxes(room, 1)).toContain("[100, 25, 3]");
    expect(ruleOf(fit(room, await namedAttempts()))).toBe("sort-numeric");
  });

  it("My ghost's answer lists both inputs and Write the failing test writes both files", async () => {
    if (ghost === undefined) throw new Error("No sort-numeric ghost");
    const attempts = await namedAttempts();
    const rows = await readMatchedRows(room, ghost, attempts, readTypedAnswer);
    expect(rows?.map((r) => [r.index, r.answer])).toEqual([
      [0, [10, 9, 2]],
      [1, [100, 25, 3]],
    ]);

    const base = fs.mkdtempSync(path.join(os.tmpdir(), "video-paths-"));
    temps.push(base);
    const root = fs.realpathSync(base);
    fs.writeFileSync(path.join(root, "package.json"), '{"devDependencies":{"vitest":"^4.1.0"}}\n');
    fs.mkdirSync(path.join(root, "src", "lib"), { recursive: true });
    fs.writeFileSync(path.join(root, room.file), room.code + "\n");
    const ctx = { root, repoName: crosscheck.repo, pack: crosscheck };

    const preview = await handleFlip(ctx, flipRequest(room.id, ghost.rule, attempts, false));
    expect(preview.status).toBe(200);
    const files = "files" in preview.body ? preview.body.files : [];
    expect(files.map((f) => f.path)).toEqual(["tests/ghost-run/topScores.test.ts", ".ghost-run/bugs/topScores.md"]);

    const wrote = await handleFlip(ctx, flipRequest(room.id, ghost.rule, attempts, true));
    expect(wrote.status).toBe(200);
    expect("written" in wrote.body ? wrote.body.written : []).toEqual(files.map((f) => f.path));
    for (const file of files) expect(fs.readFileSync(path.join(root, file.path), "utf8")).toBe(file.text);

    // The website's Show the failing test builds the same two texts.
    const site = await websiteTexts(room, ghost, attempts, readTypedAnswer);
    expect(site?.ok && [site.test, site.handoff]).toEqual(files.map((f) => f.text));
  });
});

describe("Video_Path 4: the defense and the brief (Requirement 33.4)", () => {
  it("one input exposes the CrossCheck planted bug, then the brief reports it", async () => {
    const usable = usableDefenseBug(crosscheck);
    expect(usable?.bug.roomId).toBe("src/components/new/hours.ts#clock");
    expect(usable?.bug.rule).toBe("compare-flip");
    expect(usable?.bug.line).toBe(59);
    if (usable === null) return;

    // The literal argsLiteral in src/player/exposeFlow.ts builds from the typed "750".
    // exposeFlow.ts is not imported: its runner types need the DOM lib.
    const literal = "[750\n]";
    const side = async (bundle: string): Promise<Side> => {
      const run = await runBundle({ bundle, args: literal });
      return run.ok ? { ok: true, value: decode(run.value) } : { ok: false };
    };
    const result = exposeCheck(await side(usable.bug.bundle), await side(usable.room.bundle ?? ""));
    expect(result).toEqual({ exposed: true, kind: "differ", copy: "12:30 AM", code: "12:30 PM" });

    let session = EMPTY_SESSION;
    session = addPrediction(session, { roomId: RACE_ROOM, index: 0, right: false });
    session = addPrediction(session, { roomId: RACE_ROOM, index: 1, right: false });
    session = addFiled(session, RACE_ROOM, true);
    session = setExposed(session, "750");
    const lines = buildBrief(briefFacts(session, usable), crosscheck);
    expect(lines.map(lineText)).toEqual([
      "0 of 2 predictions right.",
      "1 planted bug found.",
      "1 bug filed from your answer (topScores, test added).",
      expect.stringContaining("topScores"),
    ]);
    for (const line of lines) {
      expect(line.link !== undefined || line.parts.some((p) => p.link !== undefined)).toBe(true);
    }
  });
});
