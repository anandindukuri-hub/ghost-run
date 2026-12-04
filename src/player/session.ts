import type { BriefFacts, Prediction } from "../engine/brief.ts";
import type { UsableBug } from "./pack.ts";

export type SessionRecord = {
  predictions: Prediction[]; // in answer order
  exposed: string | null; // the exposing input text
  filed: { roomId: string; test: boolean }[]; // one per function, in first filed order
};

export const EMPTY_SESSION: SessionRecord = { predictions: [], exposed: null, filed: [] };

export function addPrediction(s: SessionRecord, p: Prediction): SessionRecord {
  return { ...s, predictions: [...s.predictions, { ...p }] };
}

// A second filing of one function replaces its note in place.
export function addFiled(s: SessionRecord, roomId: string, test: boolean): SessionRecord {
  const at = s.filed.findIndex((f) => f.roomId === roomId);
  const filed =
    at === -1
      ? [...s.filed, { roomId, test }]
      : s.filed.map((f, i) => (i === at ? { roomId, test } : f));
  return { ...s, filed };
}

export function setExposed(s: SessionRecord, text: string): SessionRecord {
  return { ...s, exposed: text };
}

export function briefFacts(s: SessionRecord, usable: UsableBug | null): BriefFacts {
  return {
    predictions: s.predictions.map((p) => ({ ...p })),
    planted: usable ? { roomId: usable.bug.roomId, found: s.exposed !== null } : null,
    filed: s.filed.map((f) => ({ ...f })),
  };
}
