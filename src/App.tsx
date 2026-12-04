// The page: loads the pack, shows the function list and opens a run function's screen.
import { useEffect, useRef, useState } from "react";
import type { Room } from "./engine/types.ts";
import { APP_NAME } from "./player/copy.ts";
import { HomeScreen } from "./player/FunctionList.tsx";
import { FunctionScreen } from "./player/FunctionScreen.tsx";
import { modeOf } from "./player/local.ts";
import type { Mode } from "./player/local.ts";
import { loadLocalPack, loadPack, packValue } from "./player/pack.ts";
import type { PackResult } from "./player/pack.ts";
import { createRunner } from "./player/runner.ts";
import type { Runner } from "./player/runner.ts";
import "./App.css";

function App() {
  const [mode] = useState<Mode>(() => modeOf(location.port));
  const [load, setLoad] = useState<PackResult | null>(null);
  const [open, setOpen] = useState<Room | null>(null);
  const runner = useRunner();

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
  if (open !== null && runner !== null && load !== null && load.ok) {
    return (
      <FunctionScreen
        room={open}
        rooms={load.pack.rooms}
        runner={runner}
        onOpen={setOpen}
        mode={mode}
        repoLabel={repoLabel}
      />
    );
  }
  return <HomeScreen load={load} onOpen={setOpen} repoLabel={repoLabel} />;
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
