// The home page's replay: the topScores mirror read only, with each side's result under it.
// Both results come from the pack, so no sandbox runs here.
import type { CSSProperties } from "react";
import { decode } from "../engine/encode.ts";
import type { RoomPack } from "../engine/types.ts";
import { Glyph } from "./glyph.tsx";
import { Mirror } from "./Mirror.tsx";
import { showValue } from "./showValue.ts";

export type ReplayProps = { pack: RoomPack };

const ROOM_ID = "src/lib/leaderboard.ts#topScores";
const RULE = "sort-numeric";
const MISSING = 'Could not load "crosscheck". Check the name in the address.';

export function Replay({ pack }: ReplayProps) {
  const room = pack.rooms.find((item) => item.id === ROOM_ID);
  const ghost = room?.ghosts.find((item) => item.rule === RULE);
  const real = shown(room?.outputs?.[0]);
  const mine = shown(ghost?.outputs?.[0]);
  if (room === undefined || ghost === undefined || real === null || mine === null) {
    return (
      <p className="replay-error" role="alert">
        {MISSING}
      </p>
    );
  }

  // The results line up under the mirror's two code columns, past its line numbers.
  const lines = room.code.split(/\r?\n/).length;
  const numberWidth = String(room.line + lines - 1).length;
  const columns = { "--replay-columns": `calc(${numberWidth}ch + 24px) 1fr 1fr` } as CSSProperties;

  return (
    <div className="replay">
      <Mirror room={room} ghost={ghost} />
      <div className="replay-results" style={columns}>
        <p className="replay-result replay-result-real">
          The code returned <code className="result-value">{real}</code>.
        </p>
        <p className="replay-result replay-result-ghost">
          <Glyph />
          <span>
            Your ghost returned <code className="result-value">{mine}</code>.
          </span>
        </p>
      </div>
    </div>
  );
}

// The shown text of an encoded result, or null when it is absent or cannot be decoded.
function shown(encoded: string | null | undefined): string | null {
  if (typeof encoded !== "string") return null;
  try {
    return showValue(decode(encoded));
  } catch {
    return null;
  }
}
