// Hook script: blocks writes to src/engine/ that break its offline rule.
import { realpathSync } from "node:fs";
import { fileURLToPath } from "node:url";

export const MESSAGE = "src/engine stays offline and model free.";

const BANNED = ["fetch(", "XMLHttpRequest", "WebSocket", "http://", "https://"];
const ENGINE_PATH = /(^|\/)src\/engine\/[^\s'"]+$/;
const IMPORT_SOURCES = [
  /\bfrom\s*(["'])([^"'\n]+)\1/g,
  /\bimport\s*(["'])([^"'\n]+)\1/g,
  /\bimport\s*\(\s*(["'])([^"'\n]+)\1\s*\)/g,
  /\brequire\s*\(\s*(["'])([^"'\n]+)\1\s*\)/g,
];

export function collectStrings(value: unknown, out: string[] = []): string[] {
  if (typeof value === "string") out.push(value);
  else if (Array.isArray(value)) for (const v of value) collectStrings(v, out);
  else if (value && typeof value === "object") {
    for (const v of Object.values(value)) collectStrings(v, out);
  }
  return out;
}

export function isEnginePath(text: string): boolean {
  return ENGINE_PATH.test(text) && !text.endsWith(".test.ts");
}

function hasBadImport(text: string): boolean {
  for (const pattern of IMPORT_SOURCES) {
    for (const match of text.matchAll(pattern)) {
      const source = match[2];
      if (!source.startsWith(".") && source !== "quickjs-emscripten-core") return true;
    }
  }
  return false;
}

// Returns true when the hook input must be blocked.
export function shouldBlock(input: unknown): boolean {
  const toolInput = (input as { tool_input?: unknown } | null)?.tool_input;
  const strings = collectStrings(toolInput);
  if (!strings.some(isEnginePath)) return false;
  const text = strings.filter((s) => !isEnginePath(s)).join("\n");
  return BANNED.some((word) => text.includes(word)) || hasBadImport(text);
}

async function readStdin(): Promise<string> {
  let data = "";
  for await (const chunk of process.stdin) data += String(chunk);
  return data;
}

async function main(): Promise<void> {
  let input: unknown;
  try {
    input = JSON.parse(await readStdin());
  } catch {
    process.exit(0);
  }
  if (shouldBlock(input)) {
    console.error(MESSAGE);
    process.exit(2);
  }
  process.exit(0);
}

const self = process.argv[1] ? realpathSync(process.argv[1]) : "";
if (self === realpathSync(fileURLToPath(import.meta.url))) await main();
