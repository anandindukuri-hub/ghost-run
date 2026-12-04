import { describe, expect, it } from "vitest";
import type { Attempt } from "../engine/fit.ts";
import { canWrite, filedTest, flipRequest, nextStepLine, wroteHandoff } from "./flipView.ts";

function attempt(index: number, answer: string): Attempt {
  return { index, answer, real: "[]", ghosts: ["[]"], ...{ extra: "/tmp/ghost-run-sample" } };
}

describe("flipRequest", () => {
  it("keeps the last answer per input with its index and answer only", () => {
    const body = flipRequest(
      "src/lib/leaderboard.ts#topScores",
      "sort-numeric",
      [attempt(0, "a"), attempt(1, "b"), attempt(0, "c")],
      false,
    );
    expect(body).toEqual({
      roomId: "src/lib/leaderboard.ts#topScores",
      rule: "sort-numeric",
      answers: [
        { index: 0, answer: "c" },
        { index: 1, answer: "b" },
      ],
      write: false,
    });
    expect(JSON.stringify(body)).not.toContain("/tmp/");
  });

  it("sends the same answers with write true", () => {
    const attempts = [attempt(0, "a")];
    const preview = flipRequest("r", "sort-numeric", attempts, false);
    expect(flipRequest("r", "sort-numeric", attempts, true)).toEqual({ ...preview, write: true });
  });
});

describe("the preview choices", () => {
  it("offers Write the files only when a file is listed", () => {
    const file = { path: ".ghost-run/bugs/topScores.md", text: "x\n", exists: false };
    expect(canWrite({ files: [file], written: [] })).toBe(true);
    expect(canWrite({ files: [], written: [], install: "npm install --save-dev vitest" })).toBe(false);
    expect(canWrite({ files: [], written: [], message: "A test cannot check a function value." })).toBe(false);
  });

  it("shows the next step only when the handoff was written", () => {
    expect(wroteHandoff(["tests/ghost-run/topScores.test.ts", ".ghost-run/bugs/topScores.md"], "topScores")).toBe(true);
    expect(wroteHandoff(["tests/ghost-run/topScores.test.ts"], "topScores")).toBe(false);
    expect(wroteHandoff([], "topScores")).toBe(false);
    expect(nextStepLine("topScores")).toBe(
      "In Kiro chat, pick Bug Fix, attach .ghost-run/bugs/topScores.md with # and ask for the bugfix spec.",
    );
  });

  it("files the bug only when the handoff was written and notes the test", () => {
    const test = "tests/ghost-run/topScores.test.ts";
    const handoff = ".ghost-run/bugs/topScores.md";
    expect(filedTest([test, handoff], "topScores")).toBe(true);
    expect(filedTest([handoff], "topScores")).toBe(false);
    expect(filedTest([test], "topScores")).toBe(null);
    expect(filedTest([], "topScores")).toBe(null);
    expect(filedTest([test, handoff], "other")).toBe(null);
  });
});
