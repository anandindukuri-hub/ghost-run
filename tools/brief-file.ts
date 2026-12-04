// POST /api/defense: checks the Brief_Facts and builds the Brief_File text.
import { buildBrief, lineText } from "../src/engine/brief.ts";
import type { BriefFacts, Prediction } from "../src/engine/brief.ts";
import type { RoomPack } from "../src/engine/types.ts";
import type { Handled } from "./flip-request.ts";
import { assertNoPrivatePaths } from "./pack.ts";
import { planWrites, writePlanned } from "./safe-write.ts";

export const BRIEF_FILE = ".ghost-run/brief.json";

// root is the Real path of the Analyzed_Repo. repoName is its folder name, never a path.
export type BriefContext = { root: string; repoName: string; pack: RoomPack };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function checkPrediction(pack: RoomPack, item: unknown): Prediction | null {
  if (!isRecord(item)) return null;
  const { roomId, index, right } = item;
  if (typeof roomId !== "string" || typeof right !== "boolean") return null;
  const room = pack.rooms.find((r) => r.id === roomId);
  if (room === undefined || room.tier !== "run") return null;
  if (typeof index !== "number" || !Number.isInteger(index)) return null;
  if (index < 0 || index >= room.inputs.length) return null;
  return { roomId, index, right };
}

function checkPlanted(pack: RoomPack, planted: unknown): BriefFacts["planted"] | undefined {
  if (planted === null) return null;
  if (!isRecord(planted)) return undefined;
  const { roomId, found } = planted;
  if (typeof roomId !== "string" || typeof found !== "boolean") return undefined;
  if (!(pack.defenseBugs ?? []).some((bug) => bug.roomId === roomId)) return undefined;
  return { roomId, found };
}

// One Filed_Bug per function: a later note replaces the earlier one in its place (Decision 16).
function checkFiled(pack: RoomPack, filed: unknown[]): BriefFacts["filed"] | null {
  const kept = new Map<string, boolean>();
  for (const item of filed) {
    if (!isRecord(item)) return null;
    const { roomId, test } = item;
    if (typeof roomId !== "string" || typeof test !== "boolean") return null;
    if (!pack.rooms.some((r) => r.id === roomId)) return null;
    kept.set(roomId, test);
  }
  return [...kept].map(([roomId, test]) => ({ roomId, test }));
}

// The checked facts, rebuilt from known fields only, or null (Requirement 18.5).
export function validFacts(pack: RoomPack, body: unknown): BriefFacts | null {
  if (!isRecord(body)) return null;
  const { predictions, planted, filed } = body;
  if (!Array.isArray(predictions) || !Array.isArray(filed)) return null;
  const kept: Prediction[] = [];
  for (const item of predictions) {
    const prediction = checkPrediction(pack, item);
    if (prediction === null) return null;
    kept.push(prediction);
  }
  const plantedFact = checkPlanted(pack, planted);
  if (plantedFact === undefined) return null;
  const filedFacts = checkFiled(pack, filed);
  if (filedFacts === null) return null;
  return { predictions: kept, planted: plantedFact, filed: filedFacts };
}

// { repo, facts, lines } as JSON with 2 space indents and one line feed at the end (Requirements 18.3, 18.8).
export function briefFileText(repoName: string, facts: BriefFacts, pack: RoomPack): string {
  const lines = buildBrief(facts, pack).map(lineText);
  return JSON.stringify({ repo: repoName, facts, lines }, null, 2) + "\n";
}

// POST /api/defense. The first failing step decides the reply. Writes only the Brief_File.
export function handleDefense(ctx: BriefContext, body: unknown): Handled {
  const facts = validFacts(ctx.pack, body);
  if (facts === null) return { status: 400, body: { error: "The brief facts are not valid." } };
  const plan = planWrites(ctx.root, [BRIEF_FILE]);
  if (!plan.ok) return { status: 400, body: { error: "The brief file cannot be written there." } };
  const text = briefFileText(ctx.repoName, facts, ctx.pack);
  try {
    assertNoPrivatePaths(text, ctx.root);
  } catch {
    return { status: 400, body: { error: "The brief would hold a private path, so it was not saved." } };
  }
  const result = writePlanned(plan.files, [text]);
  if (!result.ok) return { status: 500, body: { error: "Could not write the brief." } };
  return { status: 200, body: { ok: true } };
}
