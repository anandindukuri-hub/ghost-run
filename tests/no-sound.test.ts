import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = path.resolve(import.meta.dirname, "..");
const TEXT = /\.(?:ts|tsx|js|jsx|mjs|css|html|svg)$/;
const SOUND: [string, RegExp][] = [
  ["an audio element", /<audio\b/i],
  ["an Audio object", /\bnew\s+Audio\s*\(/],
  ["AudioContext", /\bAudioContext\b/],
  ["webkitAudioContext", /\bwebkitAudioContext\b/],
];

function files(dir: string): string[] {
  const names = fs.readdirSync(path.join(ROOT, dir), { recursive: true, encoding: "utf8" });
  return names
    .map((name) => `${dir}/${name.split(path.sep).join("/")}`)
    .filter((name) => TEXT.test(name))
    .sort();
}

function soundUses(file: string, text: string): string[] {
  return text.split("\n").flatMap((line, i) =>
    SOUND.filter(([, re]) => re.test(line)).map(([what]) => `${file}:${i + 1}: ${what} in "${line.trim()}"`),
  );
}

function scan(names: string[]): string[] {
  return names.flatMap((name) => soundUses(name, fs.readFileSync(path.join(ROOT, name), "utf8")));
}

describe("no sound", () => {
  it("finds the source files under src/", () => {
    expect(files("src")).toContain("src/App.tsx");
  });

  it("has no audio element, Audio object or Web Audio use under src/", () => {
    expect(scan(files("src"))).toEqual([]);
  });

  it("has no audio element in index.html or public/", () => {
    expect(scan(["index.html", ...files("public")])).toEqual([]);
  });

  it("reports each kind of sound use with its line", () => {
    const text = 'ok\n<audio src="a.mp3" />\nconst a = new Audio("b.mp3");\nnew AudioContext();\nnew window.webkitAudioContext();';
    expect(soundUses("src/x.tsx", text)).toEqual([
      'src/x.tsx:2: an audio element in "<audio src="a.mp3" />"',
      'src/x.tsx:3: an Audio object in "const a = new Audio("b.mp3");"',
      'src/x.tsx:4: AudioContext in "new AudioContext();"',
      'src/x.tsx:5: webkitAudioContext in "new window.webkitAudioContext();"',
    ]);
  });
});
