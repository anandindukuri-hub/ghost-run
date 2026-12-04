// Marketing words. tech.md keeps them in this one file.
export const APP_NAME = "Ghost Run";
export const HEADLINE = "Ghost Run";
export const TAGLINE = "";
export const ONE_LINE =
  "Ghost Run runs your wrong idea beside your real code. When your wrong idea is what you meant, it files the bug.";
export const REPO_URL = "https://github.com/anandindukuri-hub/ghost-run";

// One plain sentence per room id. A planted function's sentence says what it was meant to do.
export const PURPOSE: Record<string, string> = {
  "src/lib/leaderboard.ts#topScores": "Meant to put the highest score first on the leaderboard.",
  "src/lib/booking.ts#partySize": "Meant to count the guests: adults plus kids.",
  "src/components/new/hours.ts#clock": "Writes a restaurant's hours as clock times, like 12:30 PM.",
  "subtract.js#subtract": "Subtracts the second number from the first, column by column.",
};
