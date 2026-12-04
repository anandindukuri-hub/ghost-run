// Runs a screen change as the browser's view transition cross fade, or at once.
import { flushSync } from "react-dom";

export type SwapEnv = {
  reducedMotion: () => boolean; // matchMedia("(prefers-reduced-motion: reduce)").matches
  doc: Pick<Document, "startViewTransition"> | object; // document in the page, a stub in tests
};

// Read only when a swap runs, so the module imports fine in Node.
function pageEnv(): SwapEnv {
  return {
    reducedMotion: () => window.matchMedia("(prefers-reduced-motion: reduce)").matches,
    doc: document,
  };
}

// The DOM type says the method is always there, so test for it with "in".
function canTransition(doc: SwapEnv["doc"]): doc is Pick<Document, "startViewTransition"> {
  return "startViewTransition" in doc;
}

const ignore = () => {};

// Runs update as a Screen_Swap. Call only from an event handler.
export function swapScreen(update: () => void, env: SwapEnv = pageEnv()): void {
  const { doc } = env;
  if (env.reducedMotion() || !canTransition(doc)) {
    update();
    return;
  }
  const transition = doc.startViewTransition(() => flushSync(update));
  // A skipped transition rejects these. The update still runs, so nothing is lost.
  transition.ready.catch(ignore);
  transition.finished.catch(ignore);
  transition.updateCallbackDone.catch(ignore);
}
