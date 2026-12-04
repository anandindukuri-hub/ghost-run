// The function list. The home screen shows it under the app name. The function screen
// opens it from its Functions button and marks the function it shows.
import type { Room } from "../engine/types.ts";
import { APP_NAME } from "./copy.ts";
import { GhostMark } from "./GhostMark.tsx";
import type { PackResult, UsableBug } from "./pack.ts";
import { RepoLabel } from "./RepoLabel.tsx";

export type FunctionListProps = {
  rooms: Room[];
  onOpen: (room: Room) => void; // called with a run function the student picks
  currentId?: string; // the id of the function the screen shows now
};

// Run functions first, then read functions. Only run functions are buttons.
export function FunctionList({ rooms, onOpen, currentId }: FunctionListProps) {
  if (rooms.length === 0) {
    return <p className="function-list-empty">No functions found in this project.</p>;
  }
  const run = inTier(rooms, "run");
  const read = inTier(rooms, "read");
  return (
    // Focusable so the keyboard can scroll the list even when it holds no button.
    <nav className="function-list" aria-label="Functions" tabIndex={0}>
      {run.length > 0 && (
        <div className="function-list-group">
          <h2 className="function-list-heading">Functions you can run</h2>
          <ul className="function-list-items">
            {run.map((room) => (
              <li key={room.id} className="function-list-item">
                <button
                  type="button"
                  className="function-list-button"
                  aria-current={room.id === currentId ? "true" : undefined}
                  onClick={() => onOpen(room)}
                >
                  <span className="function-list-name">{room.name}</span>{" "}
                  <span className="function-list-file">{room.file}</span>
                  {room.id === currentId && (
                    <>
                      {" "}
                      <span className="function-list-current">Shown now</span>
                    </>
                  )}
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
      {read.length > 0 && (
        <div className="function-list-group">
          <h2 className="function-list-heading">Functions you cannot run here</h2>
          <ul className="function-list-items">
            {read.map((room) => (
              <li key={room.id} className="function-list-item">
                <div className="function-list-read">
                  <span className="function-list-name">{room.name}</span>{" "}
                  <span className="function-list-file">{room.file}</span>{" "}
                  <span className="function-list-why">{reason(room)}</span>
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}
    </nav>
  );
}

export type HomeScreenProps = {
  load: PackResult | null; // null while the pack loads
  onOpen: (room: Room) => void;
  usable: UsableBug | null; // the pack's Usable_Defense_Bug
  onPlanted: () => void; // the Expose the planted bug button
  onBrief: () => void; // the Brief button
  repoLabel?: string; // RoomPack.repo, set only in local mode
};

// The first screen: the large title with its buttons on the right, then the function list
// or the Could not load message. It has no top bar.
export function HomeScreen({ load, onOpen, usable, onPlanted, onBrief, repoLabel }: HomeScreenProps) {
  const loaded = load !== null && load.ok;
  return (
    <main className="home">
      <header className="home-header">
        <h1 className="home-title">
          <GhostMark size={48} trail />
          {APP_NAME}
        </h1>
        {repoLabel !== undefined && <RepoLabel repo={repoLabel} />}
      </header>
      {load !== null && !load.ok && (
        <p className="home-error" role="alert">
          {load.message}
        </p>
      )}
      {loaded && (
        <div className="home-actions">
          {usable !== null && (
            <button type="button" className="planted-button" onClick={onPlanted}>
              Expose the planted bug
            </button>
          )}
          <button type="button" className="brief-button" onClick={onBrief}>
            Brief
          </button>
        </div>
      )}
      {load !== null && load.ok && <FunctionList rooms={load.pack.rooms} onOpen={onOpen} />}
    </main>
  );
}

// One tier, most used first. sort is stable, so equal counts keep the pack's order.
function inTier(rooms: Room[], tier: Room["tier"]): Room[] {
  return rooms.filter((room) => room.tier === tier).sort((a, b) => uses(b) - uses(a));
}

// The check in pack.ts skips usedBy and why, so a hand edited pack may leave them out.
function uses(room: Room): number {
  return Number.isFinite(room.usedBy) ? room.usedBy : 0;
}

function reason(room: Room): string {
  const why = typeof room.why === "string" ? room.why.trim() : "";
  return why === "" ? "no reason given" : why;
}
