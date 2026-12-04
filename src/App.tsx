// The page: loads the pack, shows the function list and opens a run function's screen.
import { useEffect, useRef, useState } from "react";
import type { Room } from "./engine/types.ts";
import { APP_NAME } from "./player/copy.ts";
import { HomeScreen } from "./player/FunctionList.tsx";
import { FunctionScreen } from "./player/FunctionScreen.tsx";
import { loadPack, packValue } from "./player/pack.ts";
import type { PackResult } from "./player/pack.ts";
import { createRunner } from "./player/runner.ts";
import type { Runner } from "./player/runner.ts";
import "./App.css";

function App() {
  const [load, setLoad] = useState<PackResult | null>(null);
  const [open, setOpen] = useState<Room | null>(null);
  const runner = useRunner();

  useEffect(() => {
    document.title = APP_NAME;
  }, []);

  // A result that arrives after the cleanup is dropped.
  useEffect(() => {
    let live = true;
    void loadPack(packValue(location.search), (url) => fetch(url)).then((result) => {
      if (live) setLoad(result);
    });
    return () => {
      live = false;
    };
  }, []);

  if (open !== null && runner !== null && load !== null && load.ok) {
    return <FunctionScreen room={open} rooms={load.pack.rooms} runner={runner} onOpen={setOpen} />;
  }
  return <HomeScreen load={load} onOpen={setOpen} />;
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
