// The home page on the website: what Ghost Run is, the replay, the race button and the examples.
import { useCallback, useEffect, useRef, useState } from "react";
import type { MouseEvent } from "react";
import { About } from "./About.tsx";
import { APP_NAME, HEADLINE, ONE_LINE, TAGLINE } from "./copy.ts";
import { GhostMark } from "./GhostMark.tsx";
import type { PackResult } from "./pack.ts";
import { Replay } from "./Replay.tsx";

export type HomeProps = {
  crosscheck: PackResult | null; // null while it loads
  onRace: () => void;
  onExampleList: (name: string) => void; // "crosscheck" or "buggy-1978"
  on1978Function: () => void;
};

const CAPTION = "A student said topScores([10, 9, 2]) returns [10, 9, 2]. Their wrong idea runs on the right.";
const COULD_NOT_LOAD = 'Could not load "crosscheck". Check the name in the address.';

export function Home({ crosscheck, onRace, onExampleList, on1978Function }: HomeProps) {
  const tagline: string = TAGLINE;
  const more = useReveal<HTMLElement>();
  const footer = useReveal<HTMLElement>();
  const about = useAbout();
  return (
    <main className="home-page">
      <header className="top-bar" inert={about.open}>
        <span className="top-bar-home">
          <GhostMark size={22} />
          <span>{APP_NAME}</span>
        </span>
        <button type="button" className="home-about-button" ref={about.button} onClick={about.show}>
          About
        </button>
      </header>

      <section className="home-first" inert={about.open}>
        <GhostMark size={80} trail className="home-mark" />
        <h1 className="home-headline">{HEADLINE}</h1>
        {tagline !== "" && <p className="home-tagline">{tagline}</p>}
        <p className={tagline !== "" ? "home-one-line home-one-line-small" : "home-one-line"}>{ONE_LINE}</p>
        <p className="home-caption">{CAPTION}</p>
        {crosscheck?.ok === true && (
          <div className="home-replay">
            <div className="home-replay-panel">
              <Replay pack={crosscheck.pack} />
            </div>
          </div>
        )}
        {crosscheck?.ok === false && (
          <p className="replay-error" role="alert">
            {COULD_NOT_LOAD}
          </p>
        )}
        <div className="home-race">
          <button type="button" className="home-race-button" onClick={onRace}>
            Race this ghost yourself
          </button>
          <p className="home-race-line">Make the same mistake twice and your ghost appears.</p>
        </div>
      </section>

      <section ref={more.ref} className={"home-more" + more.className} aria-label="Examples" inert={about.open}>
        <a className="home-1978-link" href="/?pack=buggy-1978" onClick={follow(on1978Function)}>
          New to code? Start with the 1978 room.
        </a>
        <div className="home-cards">
          <a
            className="home-card home-card-1978"
            href="/?pack=buggy-1978"
            onClick={follow(() => onExampleList("buggy-1978"))}
          >
            <span className="home-card-words">
              <span className="home-card-name">The 1978 room</span>
              <span className="home-card-line">BUGGY's subtraction ghosts</span>
            </span>
            <span className="home-card-arrow" aria-hidden="true" />
          </a>
          <a
            className="home-card"
            href="/?pack=crosscheck"
            onClick={follow(() => onExampleList("crosscheck"))}
          >
            <span className="home-card-words">
              <span className="home-card-name">CrossCheck</span>
              <span className="home-card-line">An app I built in October, used as an example repo</span>
            </span>
            <span className="home-card-arrow" aria-hidden="true" />
          </a>
        </div>
      </section>

      <footer ref={footer.ref} className={"home-footer" + footer.className} inert={about.open}>
        <GhostMark size={18} />
        <span>{APP_NAME}</span>
      </footer>

      {about.open && <About onClose={about.hide} />}
    </main>
  );
}

// The About panel's open state. The page under it is inert while it shows. On close, focus
// returns to About once the page is no longer inert.
function useAbout() {
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const returnFocus = useRef(false);
  useEffect(() => {
    if (open || !returnFocus.current) return;
    returnFocus.current = false;
    button.current?.focus();
  }, [open]);
  const show = () => setOpen(true);
  const hide = useCallback(() => {
    returnFocus.current = true;
    setOpen(false);
  }, []);
  return { open, button, show, hide };
}

// A plain click runs the callback. A click with a modifier key opens a new tab as a link does.
function follow(run: () => void) {
  return (e: MouseEvent<HTMLAnchorElement>) => {
    if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    run();
  };
}

// Fades a section up once when it first scrolls into view. Without IntersectionObserver
// (or before the effect runs, as in server rendering) the section simply shows.
function useReveal<T extends Element>() {
  const ref = useRef<T>(null);
  const done = useRef(false);
  const [state, setState] = useState<"still" | "wait" | "in">("still");
  useEffect(() => {
    const element = ref.current;
    if (element === null || done.current || typeof IntersectionObserver === "undefined") return;
    setState("wait");
    const observer = new IntersectionObserver((entries) => {
      if (!entries.some((entry) => entry.isIntersecting)) return;
      done.current = true;
      setState("in");
      observer.disconnect();
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  const className = state === "still" ? "" : state === "wait" ? " home-reveal" : " home-reveal home-reveal-in";
  return { ref, className };
}
