// The run time .ghost-run/ignore matches this file, so a call into it counts as the network.
export function sendReport(text: string): string {
  return "FIXTURE_IGNORED_CONTENT " + text;
}
