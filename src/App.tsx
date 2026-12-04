// The page: loads the pack, shows the function list and opens a run function's screen,
// the planted bug or the brief.
import { useEffect, useMemo, useRef, useState } from "react";
import { buildBrief } from "./engine/brief.ts";
import type { BriefLine, LinkTarget, Prediction } from "./engine/brief.ts";
import type { Room } from "./engine/types.ts";
import { BriefScreen } from "./player/Brief.tsx";
import { APP_NAME } from "./player/copy.ts";
import { HomeScreen } from "./player/FunctionList.tsx";
import { FunctionScreen } from "./player/FunctionScreen.tsx";
import { modeOf, postDefense } from "./player/local.ts";
import type { Mode } from "./player/local.ts";
import { loadLocalPack, loadPack, packValue, usableDefenseBug } from "./player/pack.ts";
import type { PackResult } from "./player/pack.ts";
import { PlantedBug } from "./player/PlantedBug.tsx";
import { createRunner } from "./player/runner.ts";
import { swapScreen } from "./player/swap.ts";
import type { Runner } from "./player/runner.ts";
import {
  addFiled,
  addPrediction,
  briefFacts,
  EMPTY_SESSION,
  setExposed,
} from "./player/session.ts";
import type { SessionRecord } from "./player/session.ts";
import { TopBar } from "./player/TopBar.tsx";
import "./App.css";

// The brief keeps the lines built when it opened.
type Screen =
  | { kind: "list" }
  | { kind: "function"; room: Room; startAt?: number }
  | { kind: "planted"; text: string }
  | { kind: "brief"; lines: BriefLine[] };

const LIST: Screen = { kind: "list" };

function App() {
  const [mode] = useState<Mode>(() => modeOf(location.port));
  const [load, setLoad] = useState<PackResult | null>(null);
  const [screen, setScreen] = useState<Screen>(LIST);
  // One record for one page load. A reload starts it empty.
  const [session, setSession] = useState<SessionRecord>(EMPTY_SESSION);
  const runner = useRunner();
  const usable = useMemo(
    () => (load !== null && load.ok ? usableDefenseBug(load.pack) : null),
    [load],
  );

  useEffect(() => {
    document.title = APP_NAME;
  }, []);

  // Local mode loads /api/pack and ignores the address. A result that arrives after the
  // cleanup is dropped.
  useEffect(() => {
    let live = true;
    const fetchFn = (url: string) => fetch(url);
    const loading =
      mode === "local" ? loadLocalPack(fetchFn) : loadPack(packValue(location.search), fetchFn);
    void loading.then((result) => {
      if (live) setLoad(result);
    });
    return () => {
      live = false;
    };
  }, [mode]);

  const repoLabel = mode === "local" && load !== null && load.ok ? load.pack.repo : undefined;
  // Every screen change comes from a click and goes through swapScreen.
  const openRoom = (room: Room) => swapScreen(() => setScreen({ kind: "function", room }));
  const openPlanted = () => {
    const text = session.exposed ?? "";
    swapScreen(() => setScreen({ kind: "planted", text }));
  };
  const openBrief = () => {
    if (load === null || !load.ok) return;
    const facts = briefFacts(session, usable);
    const lines = buildBrief(facts, load.pack);
    swapScreen(() => setScreen({ kind: "brief", lines }));
    // Sent from the click, never from an effect, so it goes once. A failure changes nothing.
    if (mode === "local") void postDefense(facts, (url, init) => fetch(url, init));
  };
  // A link to a function the pack cannot run, or to a planted bug it lacks, does nothing.
  const followLink = (target: LinkTarget) => {
    if (target.kind === "planted") {
      if (usable !== null) openPlanted();
      return;
    }
    if (load === null || !load.ok) return;
    const room = load.pack.rooms.find((r) => r.id === target.roomId && r.tier === "run");
    if (room) swapScreen(() => setScreen({ kind: "function", room, startAt: target.index }));
  };
  const onExposed = (text: string) => setSession((s) => setExposed(s, text));
  const onPrediction = (p: Prediction) => setSession((s) => addPrediction(s, p));
  // The website writes nothing, so it files nothing.
  const onFiled = (roomId: string, test: boolean) => {
    if (mode === "local") setSession((s) => addFiled(s, roomId, test));
  };

  const showList = () => swapScreen(() => setScreen(LIST));
  // The repo label sits in the top bar, so the function screen gets none of its own.
  const topBar = <TopBar onHome={showList} repoLabel={repoLabel} />;

  if (screen.kind === "function" && runner !== null && load !== null && load.ok) {
    return (
      <>
        {topBar}
        <FunctionScreen
          room={screen.room}
          rooms={load.pack.rooms}
          runner={runner}
          onOpen={openRoom}
          mode={mode}
          onPrediction={onPrediction}
          onFiled={onFiled}
          startAt={screen.startAt}
        />
      </>
    );
  }
  if (screen.kind === "brief" && load !== null && load.ok) {
    return (
      <>
        {topBar}
        <BriefScreen lines={screen.lines} pack={load.pack} onLink={followLink} onBack={showList} />
      </>
    );
  }
  if (screen.kind === "planted" && runner !== null && usable !== null) {
    return (
      <>
        {topBar}
        <PlantedBug
          usable={usable}
          runner={runner}
          initialText={screen.text}
          onExposed={onExposed}
          onBack={showList}
        />
      </>
    );
  }
  return (
    <HomeScreen
      load={load}
      onOpen={openRoom}
      usable={usable}
      onPlanted={openPlanted}
      onBrief={openBrief}
      repoLabel={repoLabel}
    />
  );
}

type Held = { runner: Runner; stop?: ReturnType<typeof setTimeout> };

// One runner for the page. In development StrictMode runs the effect, its cleanup and the
// effect again at once. The cleanup only schedules the stop, so the second run cancels it
// and keeps the same Worker. After a real unmount the stop goes ahead.
function useRunner(): Runner | null {
  const [runner, setRunner] = useState<Runner | null>(null);
  const held = useRef<Held | null>(null);
  useEffect(() => {
    const entry = held.current ?? { runner: createRunner() };
    held.current = entry;
    clearTimeout(entry.stop);
    entry.stop = undefined;
    setRunner(entry.runner);
    return () => {
      entry.stop = setTimeout(() => {
        if (held.current === entry) held.current = null;
        entry.runner.terminate();
      }, 0);
    };
  }, []);
  return runner;
}

export default App;
