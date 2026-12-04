// The glass bar above every screen but the function list and the home page. Its link opens
// the home page on the website and the function list in local mode.
import type { MouseEvent } from "react";
import { APP_NAME } from "./copy.ts";
import { GhostMark } from "./GhostMark.tsx";
import { RepoLabel } from "./RepoLabel.tsx";

export type TopBarProps = {
  onHome: () => void; // the home page on the website, the loaded pack's list in local mode
  repoLabel?: string; // RoomPack.repo, set only in local mode
  href?: string; // the link's address for a new tab, the page's own address when left out
};

// The page's own path and search, so a new tab opens the same pack.
function homeHref(): string {
  return typeof location !== "undefined" ? location.pathname + location.search : "/";
}

export function TopBar({ onHome, repoLabel, href }: TopBarProps) {
  const click = (e: MouseEvent<HTMLAnchorElement>) => {
    // A click with a modifier key opens a new tab as a link does.
    if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    onHome();
  };
  return (
    <header className="top-bar">
      <a className="top-bar-home" href={href ?? homeHref()} onClick={click}>
        <GhostMark size={22} />
        <span>{APP_NAME}</span>
      </a>
      {repoLabel !== undefined && <RepoLabel repo={repoLabel} />}
    </header>
  );
}
