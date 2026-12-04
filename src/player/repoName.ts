// The repo folder name to show. Never a path.
import { showInvisible } from "../engine/invisible.ts";

// RoomPack.repo is a folder name. If it ever holds a path, only its last part shows.
export function repoShown(repo: string): string | null {
  const parts = repo.split(/[\\/]/).filter((part) => part !== "");
  const last = parts.length > 0 ? parts[parts.length - 1] : "";
  return last === "" ? null : showInvisible(last);
}
