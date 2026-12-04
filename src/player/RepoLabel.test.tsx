import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { RoomPack } from "../engine/types.ts";
import { HomeScreen } from "./FunctionList.tsx";
import { repoShown } from "./repoName.ts";

const pack: RoomPack = { repo: "crosscheck-demo", generatedAt: "2025-01-01T00:00:00.000Z", rooms: [] };

function home(repoLabel?: string): string {
  return renderToStaticMarkup(
    <HomeScreen
      load={{ ok: true, name: pack.repo, pack }}
      onOpen={() => {}}
      usable={null}
      onPlanted={() => {}}
      onBrief={() => {}}
      repoLabel={repoLabel}
    />,
  );
}

describe("repoShown", () => {
  it("keeps a folder name and shows only the last part of a path", () => {
    expect(repoShown("crosscheck-demo")).toBe("crosscheck-demo");
    expect(repoShown("/tmp/ghost-run-sample/crosscheck-demo")).toBe("crosscheck-demo");
    expect(repoShown("C:\\tmp\\crosscheck-demo\\")).toBe("crosscheck-demo");
  });

  it("shows invisible characters as markers and gives null for no name", () => {
    expect(repoShown("demo\u00a0x")).not.toContain("\u00a0");
    expect(repoShown("")).toBeNull();
    expect(repoShown("/")).toBeNull();
  });
});

describe("HomeScreen header", () => {
  it("shows Your repo with the folder name when it is given", () => {
    const html = home("crosscheck-demo");
    const header = html.slice(0, html.indexOf("</header>"));
    expect(header).toContain('<p class="repo-label">Your repo: crosscheck-demo</p>');
  });

  it("shows no repo line in website mode or for an empty name", () => {
    expect(home()).not.toContain("Your repo");
    expect(home("")).not.toContain("repo-label");
  });
});
