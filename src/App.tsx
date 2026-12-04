// The page: picks the first screen from the mode and the address, keeps the loaded packs and
// moves between the home page, a pack's function list, a function, the planted bug and the brief.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { buildBrief } from "./engine/brief.ts";
import type { LinkTarget, Prediction } from "./engine/brief.ts";
import type { Room } from "./engine/types.ts";
import { BriefScreen } from "./player/Brief.tsx";
import { APP_NAME } from "./player/copy.ts";
import { functionOrder, HomeScreen } from "./player/FunctionList.tsx";
import { FunctionScreen } from "./player/FunctionScreen.tsx";
import { Home } from "./player/Home.tsx";
import { modeOf, postDefense } from "./player/local.ts";
import type { Mode } from "./player/local.ts";
import { loadLocalPack, loadPack, usableDefenseBug } from "./player/pack.ts";
import type { PackResult } from "./player/pack.ts";
import { PlantedBug } from "./player/PlantedBug.tsx";
import {
  addressFor,
  CROSSCHECK,
  functionRoute,
  LOCAL_PACK,
  PACK_1978,
  packNameOf,
  RACE_ROOM,
  ROOM_1978,
  routeFor,
  startRoute,
} from "./player/route.ts";
import type { Route } from "./player/route.ts";
import { createRunner } from "./player/runner.ts";
import { swapScreen } from "./player/swap.ts";
import type { Runner } from "./player/runner.ts";
import {
  addFiled,
  addPrediction,
  briefFacts,
  sessionOf,
  setExposed,
  updateSession,
} from "./player/session.ts";
import type { SessionRecord, Sessions } from "./player/session.ts";
import { TopBar } from "./player/TopBar.tsx";
import "./App.css";

// Marks this page load's history entries, so an entry from before a reload reads its address.
const PAGE = `${Date.now()}-${Math.random()}`;

const fetchFn = (url: string) => fetch(url);

function App() {
  const [mode] = useState<Mode>(() => modeOf(location.port));
  const [route, setRoute] = useState<Route>(() => startRoute(routeFor(mode, location.search)));
  const [packs, setPacks] = useState<Map<string, PackResult>>(() => new Map());
  // One record per pack for one page load. A reload starts them empty.
  const [sessions, setSessions] = useState<Sessions>(() => new Map());
  const runner = useRunner();
  const loading = useRef(new Map<string, Promise<PackResult>>());
  const entries = useRef(new Map<string, Route>());
  // A later navigation wins over one still waiting for its pack.
  const navSeq = useRef(0);

  const name = packNameOf(route);
  const load = packs.get(name) ?? null;
  const session = sessionOf(sessions, name);
  // Bound to the pack shown now, so an answer counts on the pack it was given on.
  const changeSession = (change: (s: SessionRecord) => SessionRecord) =>
    setSessions((old) => updateSession(old, name, change));
  const usable = useMemo(() => (load !== null && load.ok ? usableDefenseBug(load.pack) : null), [load]);
  // The function list's order, which J and K move through on the function screen.
  const order = useMemo(() => (load !== null && load.ok ? functionOrder(load.pack.rooms) : []), [load]);

  // Each pack loads once and stays in packs under its key.
  const cached = useCallback((key: string, start: () => Promise<PackResult>): Promise<PackResult> => {
    const held = loading.current.get(key);
    if (held) return held;
    const started = start().then((result) => {
      setPacks((old) => new Map(old).set(key, result));
      return result;
    });
    loading.current.set(key, started);
    return started;
  }, []);
  // A named pack from /examples on the page's own origin.
  const loadNamed = useCallback(
    (packName: string) => cached(packName, () => loadPack(packName, fetchFn)),
    [cached],
  );
  // The website loads only /examples/<name>.json and local mode only /api/pack.
  const ensurePack = useCallback(
    (key: string) => (mode === "local" ? cached(LOCAL_PACK, () => loadLocalPack(fetchFn)) : loadNamed(key)),
    [mode, cached, loadNamed],
  );

  useEffect(() => {
    document.title = APP_NAME;
  }, []);

  // The shown route's pack: the first route's, the home page's CrossCheck pack for the Replay
  // or the pack a back button returns to.
  useEffect(() => {
    void ensurePack(name);
  }, [ensurePack, name]);

  // The back and forward buttons return to the screens this page load showed. An entry this
  // page load did not make reads its address.
  useEffect(() => {
    const onPop = (e: PopStateEvent) => {
      const key: unknown = isObject(e.state) ? e.state.ghostRun : undefined;
      const known = typeof key === "string" ? entries.current.get(key) : undefined;
      const next = known ?? startRoute(routeFor(mode, location.search));
      navSeq.current += 1;
      swapScreen(() => setRoute(next));
    };
    addEventListener("popstate", onPop);
    return () => removeEventListener("popstate", onPop);
  }, [mode]);

  const show = (next: Route) => {
    swapScreen(() => {
      setRoute(next);
      const key = `${PAGE}-${entries.current.size}`;
      entries.current.set(key, next);
      history.pushState({ ghostRun: key }, "", addressFor(next, mode, location.pathname, location.search));
    });
  };
  // Every screen change comes from a click. A screen that needs a pack not loaded yet waits for it.
  const navigate = (next: Route) => {
    navSeq.current += 1;
    const seq = navSeq.current;
    const key = packNameOf(next);
    if (next.kind === "home" || packs.has(key)) {
      show(next);
      return;
    }
    void ensurePack(key).then(() => {
      if (seq === navSeq.current) show(next);
    });
  };
  // The function screen for roomId from a named pack, or that pack's list when it cannot show it.
  const openNamedRoom = (packName: string, roomId: string) => {
    navSeq.current += 1;
    const seq = navSeq.current;
    void loadNamed(packName).then((result) => {
      if (seq === navSeq.current) show(functionRoute(packName, result, roomId));
    });
  };

  const repoLabel = mode === "local" && load !== null && load.ok ? load.pack.repo : undefined;
  const openRoom = (room: Room) => navigate({ kind: "function", name, room });
  const openPlanted = () => navigate({ kind: "planted", name, text: session.exposed ?? "" });
  const openBrief = () => {
    if (load === null || !load.ok) return;
    const facts = briefFacts(session, usable);
    const lines = buildBrief(facts, load.pack);
    navigate({ kind: "brief", name, lines });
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
    if (room) navigate({ kind: "function", name, room, startAt: target.index });
  };
  const onExposed = (text: string) => changeSession((s) => setExposed(s, text));
  const onPrediction = (p: Prediction) => changeSession((s) => addPrediction(s, p));
  // The website writes nothing, so it files nothing.
  const onFiled = (roomId: string, test: boolean) => {
    if (mode === "local") changeSession((s) => addFiled(s, roomId, test));
  };

  const showList = () => navigate({ kind: "list", name });
  const openHome = () => navigate(mode === "website" ? { kind: "home" } : { kind: "list", name: LOCAL_PACK });

  if (route.kind === "home") {
    return (
      <Home
        crosscheck={load}
        onRace={() => openNamedRoom(CROSSCHECK, RACE_ROOM)}
        on1978Function={() => openNamedRoom(PACK_1978, ROOM_1978)}
        onExampleList={(packName) => navigate({ kind: "list", name: packName })}
      />
    );
  }

  // The repo label sits in the top bar, so the function screen gets none of its own.
  const topBar = (
    <TopBar onHome={openHome} repoLabel={repoLabel} href={mode === "website" ? "/" : undefined} />
  );

  if (route.kind === "function" && runner !== null && load !== null && load.ok) {
    return (
      <>
        {topBar}
        <FunctionScreen
          room={route.room}
          rooms={load.pack.rooms}
          runner={runner}
          onOpen={openRoom}
          order={order}
          onOpenFunction={openRoom}
          mode={mode}
          onPrediction={onPrediction}
          onFiled={onFiled}
          startAt={route.startAt}
          beginner={mode === "website" && name !== LOCAL_PACK}
        />
      </>
    );
  }
  if (route.kind === "brief" && load !== null && load.ok) {
    return (
      <>
        {topBar}
        <BriefScreen lines={route.lines} pack={load.pack} onLink={followLink} onBack={showList} />
      </>
    );
  }
  if (route.kind === "planted" && runner !== null && usable !== null) {
    return (
      <>
        {topBar}
        <PlantedBug
          usable={usable}
          runner={runner}
          initialText={route.text}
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
      onHome={mode === "website" ? openHome : undefined}
    />
  );
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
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
