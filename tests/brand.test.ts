import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = path.resolve(import.meta.dirname, "..");

// Copied from Requirement 23.1.
const FAVICON =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="14" fill="#000"/><g transform="translate(32 32.5) scale(0.92) translate(-32.3 -34.2) rotate(12 32 40)"><path fill="#fff" d="M13 29A19 19 0 0 1 51 29L51 48C51 52.5 48.5 55.5 44.7 55.5C41.5 55.5 39.3 53.5 38.3 50.5C37.3 53.5 35.2 55.5 32 55.5C28.8 55.5 26.7 53.5 25.7 50.5C24.7 53.5 22.5 55.5 19.3 55.5C15.5 55.5 13 52.5 13 48Z"/><ellipse cx="28.2" cy="31" rx="3.9" ry="5.6" fill="#000"/><ellipse cx="40.6" cy="31" rx="3.9" ry="5.6" fill="#000"/><path d="M31.6 39.6q2.9 2.5 5.8 0" stroke="#000" stroke-width="2.1" stroke-linecap="round" fill="none"/></g></svg>';

function read(name: string): string {
  return fs.readFileSync(path.join(ROOT, name), "utf8");
}

describe("brand files", () => {
  it("public/favicon.svg is exactly the Requirement 23.1 file", () => {
    expect(read("public/favicon.svg")).toBe(FAVICON + "\n");
  });

  it("index.html has one title and it is Ghost Run", () => {
    const html = read("index.html");
    expect(html.match(/<title>/g)).toHaveLength(1);
    expect(html).toContain("<title>Ghost Run</title>");
  });

  it("index.html sets the black theme color", () => {
    expect(read("index.html")).toContain('<meta name="theme-color" content="#000000">');
  });
});
