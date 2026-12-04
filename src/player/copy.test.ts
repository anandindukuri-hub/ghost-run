import { describe, expect, it } from "vitest";
import { HEADLINE, ONE_LINE, PURPOSE, REPO_URL, TAGLINE } from "./copy.ts";

describe("copy", () => {
  it("holds the home page words", () => {
    expect(HEADLINE).toBe("Ghost Run");
    expect(TAGLINE).toBe("");
    expect(ONE_LINE).toBe(
      "Ghost Run runs your wrong idea beside your real code. When your wrong idea is what you meant, it files the bug.",
    );
    expect(REPO_URL).toBe("https://github.com/anandindukuri-hub/ghost-run");
  });

  it("holds exactly the four purpose lines", () => {
    expect(PURPOSE).toEqual({
      "src/lib/leaderboard.ts#topScores": "Meant to put the highest score first on the leaderboard.",
      "src/lib/booking.ts#partySize": "Meant to count the guests: adults plus kids.",
      "src/components/new/hours.ts#clock": "Writes a restaurant's hours as clock times, like 12:30 PM.",
      "subtract.js#subtract": "Subtracts the second number from the first, column by column.",
    });
    expect(Object.keys(PURPOSE).sort()).toEqual([
      "src/components/new/hours.ts#clock",
      "src/lib/booking.ts#partySize",
      "src/lib/leaderboard.ts#topScores",
      "subtract.js#subtract",
    ]);
  });
});
