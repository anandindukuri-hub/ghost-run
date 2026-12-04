// The glass bar above every screen but the function list. Its link goes back to the list.
import type { MouseEvent } from "react";
import { APP_NAME } from "./copy.ts";
import { GhostMark } from "./GhostMark.tsx";
import { RepoLabel } from "./RepoLabel.tsx";

export type TopBarProps = {
  onHome: () => void; // shows the function list of the loaded pack
  repoLabel?: string; // RoomPack.repo, set only in local mode
};

// The page's own path and search, so a new tab opens the same pack.
function homeHref(): string {
  return typeof location !== "undefined" ? location.pathname + location.search : "/";
}

export function TopBar({ onHome, repoLabel }: TopBarProps) {
  const click = (e: MouseEvent<HTMLAnchorElement>) => {
    // A click with a modifier key opens a new tab as a link does.
    if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    onHome();
  };
  return (
    <header className="top-bar">
      <a className="top-bar-home" href={homeHref()} onClick={click}>
        <GhostMark size={22} />
        <span>{APP_NAME}</span>
      </a>
      {repoLabel !== undefined && <RepoLabel repo={repoLabel} />}
    </header>
  );
}
