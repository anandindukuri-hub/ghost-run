// "Your repo: <folder name>" in the header in local mode. Never a path.
import { repoShown } from "./repoName.ts";

export function RepoLabel({ repo }: { repo: string }) {
  const shown = repoShown(repo);
  if (shown === null) return null;
  return <p className="repo-label">{"Your repo: " + shown}</p>;
}
