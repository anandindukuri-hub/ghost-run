// The function screen: the name and file, the code, then the question row. It asks the
// inputs one at a time, checks each answer through the runner and records the attempt.
// When fit names a ghost the mirror takes the code's place and the flip opens.
// The code's answer then starts "Beat your ghost" on two of the ghost's Witnesses.
// My ghost's answer shows the ghost's changed line on its own screen.
// The 1978 room shows in the terminal skin with its own card.
import { useEffect, useId, useRef, useState, useSyncExternalStore } from "react";
import type { FormEvent } from "react";
import { decode } from "../engine/encode.ts";
import { fit } from "../engine/fit.ts";
import { grade } from "../engine/grade.ts";
import { holdsFunction, printValue } from "../engine/literal.ts";
import type { Prediction } from "../engine/brief.ts";
import type { Attempt } from "../engine/fit.ts";
import { ROOM_1978_CARD } from "../engine/rules.ts";
import type { Room, RuleId } from "../engine/types.ts";
import { BeatStep, GhostBeaten } from "./Beat.tsx";
import { callArgs } from "./callText.ts";
import { buildChoices } from "./choices.ts";
import type { Choice } from "./choices.ts";
import { CodeBox } from "./CodeBox.tsx";
import { PURPOSE } from "./copy.ts";
import { Flip } from "./Flip.tsx";
import type { FlipChoice } from "./Flip.tsx";
import { FunctionList } from "./FunctionList.tsx";
import { GhostAnswer } from "./GhostAnswer.tsx";
import { moveByKey } from "./keys.ts";
import {
  attemptFor,
  beatInputs,
  fitCounts,
  ghostsInPlay,
  is1978,
  isStale,
  noSingleIdea,
  pickNext,
} from "./inputFlow.ts";
import { postState } from "./local.ts";
import type { Mode } from "./local.ts";
import { Mirror, MirrorResults, RuleCardView } from "./Mirror.tsx";
import { RepoLabel } from "./RepoLabel.tsx";
import { ResultLine } from "./ResultLine.tsx";
import type { ScreenOutcome } from "./ResultLine.tsx";
import type { Runner } from "./runner.ts";
import { showValue } from "./showValue.ts";
import { afterCheck, NOTHING_SAVED, sendState, stateBody } from "./stateBody.ts";
import type { Saved, StatePoster } from "./stateBody.ts";

export type FunctionScreenProps = {
  room: Room; // the run function to show
  rooms: Room[]; // every function in the pack, for the Functions list
  runner: Runner; // the one runner for the page
  onOpen: (room: Room) => void; // called with a function picked from the list
  mode: Mode; // local or website, from the page's port
  repoLabel?: string; // RoomPack.repo, set only in local mode
  postStateFn?: StatePoster; // sends the function's state, used only in local mode
  onPrediction?: (p: Prediction) => void; // each graded answer, the beat's too
  onFiled?: (roomId: string, test: boolean) => void; // a handoff written for this function
  startAt?: number; // the first input's position in Room.inputs, from a brief link
  beginner?: boolean; // a website example pack, so Try a common wrong answer may show
  order?: Room[]; // functionOrder(rooms), the order J and K move through
  onOpenFunction?: (room: Room) => void; // opens the function J or K picked
};

const NO_ORDER: Room[] = [];

// A check that takes longer than this shows Running….
const SLOW_MS = 500;

// The box text of the first ghost's result at this input, or null when that result is
// missing, throws, equals the code's result or holds a function.
export function commonAnswer(room: Room, index: number): string | null {
  const first = room.ghosts[0];
  const real = room.outputs?.[index];
  const wrong = first?.outputs?.[index];
  if (first === undefined || typeof real !== "string" || typeof wrong !== "string") return null;
  let code: unknown;
  let value: unknown;
  try {
    code = decode(real);
    value = decode(wrong);
  } catch {
    return null;
  }
  if (grade(code, value).equal || holdsFunction(value)) return null;
  return printValue(value);
}

// The button's text while an example function waits for an answer and names no ghost.
export function commonButton(
  room: Room,
  index: number,
  beginner: boolean,
  answered: boolean,
  named: number | null,
): string | null {
  return beginner && !answered && named === null ? commonAnswer(room, index) : null;
}

export type HelpState = {
  beginner: boolean; // a website example pack
  answered: boolean; // the input shown has an answer
  named: number | null; // the named ghost's index in Room.ghosts
  choicesOpen: boolean; // Not sure? Pick one. was pressed on this function
  pickedHere: boolean; // a Choice was picked on the input shown
};

// What the help row holds: the common answer's box text, the Pick one button and the Choices.
export type HelpRow = { common: string | null; pick: boolean; choices: Choice[] };

const NO_HELP: HelpRow = { common: null, pick: false, choices: [] };

// A hand edited pack may hold a result decode cannot read, which gives no Choices.
function safeChoices(room: Room, index: number): Choice[] {
  try {
    return buildChoices(room, index);
  } catch {
    return [];
  }
}

// The help row shows only while the input waits for an answer and no ghost is named.
// Open Choices replace both buttons and stay open for every later input of the function.
export function helpRow(room: Room, index: number, state: HelpState): HelpRow {
  if (state.answered || state.named !== null) return NO_HELP;
  const choices = safeChoices(room, index);
  const enough = choices.length >= 2;
  if (state.choicesOpen) {
    return { common: null, pick: false, choices: enough && !state.pickedHere ? choices : [] };
  }
  return {
    common: commonButton(room, index, state.beginner, state.answered, state.named),
    pick: enough,
    choices: [],
  };
}

// The guess line shows until the function's first answer in this page load.
export function showGuess(attempts: readonly Attempt[]): boolean {
  return attempts.length === 0;
}

const postToServer: StatePoster = (body) => postState(body, (url, init) => fetch(url, init));

export function FunctionScreen({
  room,
  rooms,
  runner,
  onOpen,
  mode,
  repoLabel,
  postStateFn = postToServer,
  onPrediction,
  onFiled,
  startAt,
  beginner = false,
  order = NO_ORDER,
  onOpenFunction,
}: FunctionScreenProps) {
  const [listOpen, setListOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const listId = useId();
  // pack.ts does not check bundle, so a hand edited pack may leave it out or break it.
  const bundle = typeof room.bundle === "string" && room.bundle !== "" ? room.bundle : null;

  // J and K live only on this screen, so they do nothing on the home page or its About panel.
  useEffect(() => {
    if (onOpenFunction === undefined) return;
    const open = onOpenFunction;
    function onKey(event: KeyboardEvent) {
      moveByKey(event, order, room.id, open);
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [order, room.id, onOpenFunction]);

  // Escape closes the open list and gives focus back to the Functions button.
  useEffect(() => {
    if (!listOpen) return;
    function onKey(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      setListOpen(false);
      button.current?.focus();
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [listOpen]);

  function pick(next: Room) {
    setListOpen(false);
    button.current?.focus();
    onOpen(next);
  }

  return (
    <main className={"function-screen" + (is1978(room) ? " skin-1978" : "")}>
      <header className="function-screen-header">
        <div className="function-screen-title-row">
          <h1 className="function-screen-name">{room.name}</h1>
          {room.planted === true && <PlantedLabel />}
          <button
            ref={button}
            type="button"
            className="function-screen-list-button"
            aria-expanded={listOpen}
            aria-controls={listOpen ? listId : undefined}
            onClick={() => setListOpen((open) => !open)}
          >
            Functions
          </button>
          {repoLabel !== undefined && <RepoLabel repo={repoLabel} />}
        </div>
        <div className="function-screen-file-row">
          <p className="function-screen-file">{room.file}</p>
          {Object.hasOwn(PURPOSE, room.id) && (
            <p className="function-screen-purpose">{PURPOSE[room.id]}</p>
          )}
        </div>
      </header>
      {listOpen && (
        <div id={listId} className="function-screen-list">
          <FunctionList rooms={rooms} onOpen={pick} currentId={room.id} />
        </div>
      )}
      {room.inputs.length === 0 ? (
        <>
          <RoomCode room={room} />
          <p className="function-screen-note">No inputs for this function yet.</p>
        </>
      ) : bundle === null ? (
        <>
          <RoomCode room={room} />
          <p className="function-screen-note">This function has no code to run in this pack.</p>
        </>
      ) : (
        // The key starts fresh, on its first input with no attempts, for each function and
        // each brief link. Question draws the code too, so the mirror can take its place.
        <Question
          key={room.id + ":" + (startAt ?? 0)}
          startAt={startAt ?? 0}
          room={room}
          bundle={bundle}
          runner={runner}
          mode={mode}
          postStateFn={postStateFn}
          onPrediction={onPrediction}
          onFiled={onFiled}
          beginner={beginner}
        />
      )}
    </main>
  );
}

// A small flag and the words, so the label never rests on color alone.
function PlantedLabel() {
  return (
    <span className="planted-label">
      <svg
        className="planted-flag"
        xmlns="http://www.w3.org/2000/svg"
        viewBox="0 0 16 16"
        width={16}
        height={16}
        aria-hidden={true}
        focusable={false}
      >
        <path
          d="M4 14V2M4 3h8l-2 3 2 3H4"
          fill="none"
          stroke="currentColor"
          strokeWidth={2}
          strokeLinejoin="round"
        />
      </svg>
      Planted for the demo
    </span>
  );
}

// The room's code with no band, as the first slice drew it.
function RoomCode({ room }: { room: Room }) {
  return <CodeBox label={"Code of " + room.name} line={room.line} code={room.code} />;
}

type QuestionProps = {
  startAt: number;
  room: Room;
  bundle: string;
  runner: Runner;
  mode: Mode;
  postStateFn: StatePoster;
  onPrediction?: (p: Prediction) => void;
  onFiled?: (roomId: string, test: boolean) => void;
  beginner: boolean;
};

// "Beat your ghost": the inputs it asks in order and the right answers so far.
// A wrong answer ends it, so every stored answer is right.
type Beat = { inputs: number[]; answers: Attempt[] };

function Question({
  startAt,
  room,
  bundle,
  runner,
  mode,
  postStateFn,
  onPrediction,
  onFiled,
  beginner,
}: QuestionProps) {
  const ready = useSyncExternalStore(runner.subscribe, runner.isReady, runner.isReady);
  // A position outside Room.inputs starts on the first input.
  const [index, setIndex] = useState(() =>
    Number.isInteger(startAt) && startAt >= 0 && startAt < room.inputs.length ? startAt : 0,
  ); // the current input's position in Room.inputs
  const [picked, setPicked] = useState(false); // nextInput chose it among 2 or more ghosts
  const [attempts, setAttempts] = useState<Attempt[]>([]);
  const [answer, setAnswer] = useState("");
  const [outcome, setOutcome] = useState<ScreenOutcome | null>(null);
  const [checking, setChecking] = useState(false);
  const [slow, setSlow] = useState(false);
  const [named, setNamed] = useState<number | null>(null); // the named ghost's index in Room.ghosts
  const [choice, setChoice] = useState<FlipChoice | null>(null); // the flip's pick for that ghost
  const [beat, setBeat] = useState<Beat | null>(null); // started by The code's answer
  const [lost, setLost] = useState(false); // a wrong answer ended the beat and the flip reopened
  // Not sure? Pick one. opens the Choices for this function. The key remounts Question on
  // another function, so it starts closed there.
  const [choicesOpen, setChoicesOpen] = useState(false);
  const [pickedHere, setPickedHere] = useState(false); // a Choice was picked on this input
  const live = useRef(false);
  const busy = useRef(false);
  const saved = useRef<Saved>(NOTHING_SAVED); // the ghosts named and beaten on this function
  const slowTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const box = useRef<HTMLInputElement>(null);
  const helpBox = useRef<HTMLDivElement>(null);
  const focusFirstChoice = useRef(false);
  const askId = useId();
  const pickedId = useId();

  const input = room.inputs[index];
  const won = beat !== null && beat.answers.length === beat.inputs.length;
  const racing = beat !== null && !won;
  // While racing, an input asked again counts as unanswered until it is answered in the beat.
  const step = racing ? beat.inputs.indexOf(index) : -1;
  const answered = racing ? beat.answers.length > step : attempts.some((a) => a.index === index);
  const next = !answered
    ? null
    : racing
      ? (beat.inputs[step + 1] ?? null)
      : pickNext(room, attempts);
  const ghost = named === null ? null : room.ghosts[named];
  const flipOpen = ghost !== null && choice === null;
  const canMove = answered && next !== null && !flipOpen;
  const latest = attempts.length > 0 ? attempts[attempts.length - 1] : null;
  const help = helpRow(room, index, { beginner, answered, named, choicesOpen, pickedHere });

  useEffect(() => {
    if (!choicesOpen || !focusFirstChoice.current) return;
    focusFirstChoice.current = false;
    const first = helpBox.current?.querySelector<HTMLButtonElement>(".help-choice:not(:disabled)");
    (first ?? box.current)?.focus();
  }, [choicesOpen]);

  // A result that arrives after the screen moved on is dropped.
  useEffect(() => {
    live.current = true;
    return () => {
      live.current = false;
      clearTimeout(slowTimer.current);
    };
  }, []);

  // text is passed in by a picked Choice, whose box text is not in state yet.
  async function check(text: string = answer) {
    if (!ready || busy.current || answered) return;
    const at = index;
    busy.current = true;
    setChecking(true);
    // Cleared first, so the same result twice is announced twice.
    setOutcome(null);
    slowTimer.current = setTimeout(() => setSlow(true), SLOW_MS);
    try {
      const result = await runner.check(bundle, input, text);
      if (!live.current) return;
      if (result.kind === "graded" && isStale(room, at, result.result)) {
        setOutcome({ kind: "stale" });
        return;
      }
      setOutcome(result);
      if (result.kind === "graded") {
        // at indexes Room.inputs, in the beat too.
        onPrediction?.({ roomId: room.id, index: at, right: result.equal });
        const attempt = attemptFor(room, at, result.answer, result.result);
        const done = [...attempts, attempt];
        setAttempts(done);
        let beaten: RuleId | null = null;
        if (racing && result.equal) {
          setBeat((now) => now && { ...now, answers: [...now.answers, attempt] });
          // The last right answer shows the Ghost beaten banner.
          const ghostNow = named === null ? undefined : room.ghosts[named];
          if (beat.answers.length + 1 === beat.inputs.length && ghostNow) beaten = ghostNow.rule;
        } else if (racing) {
          // A wrong answer ends the beat and opens the flip again for the same ghost.
          setBeat(null);
          setChoice(null);
          setLost(true);
        }
        const found = result.equal ? null : nameGhost(done);
        // One post holds the attempt, a ghost fit named and a ghost beaten on this check.
        saved.current = afterCheck(saved.current, found, beaten);
        sendState(mode, postStateFn, stateBody(room, done, saved.current));
      }
    } finally {
      clearTimeout(slowTimer.current);
      busy.current = false;
      if (live.current) {
        setChecking(false);
        setSlow(false);
      }
    }
  }

  // After a wrong answer: a ghost that fit names stays named. A different ghost named
  // later opens a new flip. A split or none keeps what is shown.
  // Returns the rule id of the ghost fit names, or null when it names none.
  function nameGhost(done: Attempt[]): RuleId | null {
    const found = fit(room, done);
    if (typeof found !== "object") return null;
    const at = room.ghosts.indexOf(found);
    if (at === named) return found.rule;
    setNamed(at);
    setChoice(null);
    setBeat(null);
    setLost(false);
    return found.rule;
  }

  // The code's answer starts the beat on its first input. My ghost's answer opens its
  // own screen, which takes the focus.
  function pickChoice(picked: FlipChoice) {
    setChoice(picked);
    setLost(false);
    const inputs = picked === "code" && named !== null ? beatInputs(room, named, attempts) : [];
    if (inputs.length > 0) {
      setBeat({ inputs, answers: [] });
      goTo(inputs[0], false);
    }
    if (picked === "code") box.current?.focus();
  }

  // Pick again on the My ghost's answer screen reopens the flip.
  function pickAgain() {
    setChoice(null);
    box.current?.focus();
  }

  function move() {
    if (next === null) return;
    goTo(next, !racing && room.outputs !== undefined && ghostsInPlay(room, attempts) >= 2);
    box.current?.focus();
  }

  function goTo(at: number, pickedHere: boolean) {
    setPicked(pickedHere);
    setIndex(at);
    setAnswer("");
    setOutcome(null);
    setPickedHere(false);
  }

  // The pressed button goes away, so the focus moves to the first Choice, or to the box
  // while the Choices wait for the sandbox.
  function openChoices() {
    setChoicesOpen(true);
    focusFirstChoice.current = true;
  }

  // A picked Choice fills the box and checks it at once, the same check Check runs.
  // Its Choices then go away and the box takes the focus, so Enter moves on.
  function pickAnswer(text: string) {
    if (!ready || busy.current || answered) return;
    setAnswer(text);
    setPickedHere(true);
    box.current?.focus();
    void check(text);
  }

  // Enter in the answer box checks the answer, or moves on once the input is answered.
  // A pressed Check turns disabled, so the box takes the focus and Enter then moves on.
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    box.current?.focus();
    if (!answered) void check();
    else if (canMove) move();
  }

  const label = slow ? "Running…" : ready ? "Check" : "Starting the sandbox…";
  const ask = (
    <section className="question" aria-label="Question">
      <p className="question-ask" id={askId}>
        What does <code className="question-call">{room.name + "(" + callArgs(input) + ")"}</code>{" "}
        return?
      </p>
      {showGuess(attempts) && (
        <p className="question-guess">Take a guess. Even a wrong guess helps you learn.</p>
      )}
      {picked && (
        <p className="question-picked" id={pickedId}>
          Picked to tell apart the wrong ideas that fit your answers so far.
        </p>
      )}
      <form className="question-form" onSubmit={submit}>
        <input
          ref={box}
          type="text"
          className="answer-box"
          name="answer"
          aria-labelledby={askId}
          aria-describedby={picked ? pickedId : undefined}
          value={answer}
          readOnly={answered}
          onChange={(event) => setAnswer(event.target.value)}
          autoComplete="off"
          autoCapitalize="off"
          autoCorrect="off"
          spellCheck={false}
        />
        {/* Once answered, Next is the form's submit button, so Enter moves on. */}
        <button
          type={answered ? "button" : "submit"}
          className="check-button"
          disabled={!ready || checking || answered}
        >
          {label}
        </button>
        {canMove && (
          <button type="submit" className="next-button">
            Next
          </button>
        )}
      </form>
      {(help.common !== null || help.pick || help.choices.length > 0) && (
        <div className="help-row" ref={helpBox}>
          {help.common !== null && (
            // Fills the box and checks nothing. Check then grades it as a typed answer.
            <button
              type="button"
              className="help-button"
              onClick={() => {
                if (help.common !== null) setAnswer(help.common);
                box.current?.focus();
              }}
            >
              Try a common wrong answer
            </button>
          )}
          {help.pick && (
            <button type="button" className="help-button" onClick={openChoices}>
              Not sure? Pick one.
            </button>
          )}
          {/* Equal clear pills, so no Choice looks like the right one. */}
          {help.choices.map((c) => (
            <button
              key={c.box}
              type="button"
              className="help-button help-choice"
              disabled={!ready || checking}
              onClick={() => pickAnswer(c.box)}
            >
              <code>{c.text}</code>
            </button>
          ))}
        </div>
      )}
      <ResultLine outcome={outcome} />
      <p className="question-note" role="status" aria-live="polite">
        {answered && next === null ? "That was the last input for this function." : null}
      </p>
    </section>
  );

  const shown = latest === null ? null : room.inputs[latest.index];
  return (
    <>
      {ghost === null ? <RoomCode room={room} /> : <Mirror room={room} ghost={ghost} />}
      <div className="play-row">
        {ask}
        <div className="play-side">
          {ghost === null && is1978(room) && <RoomCard1978 />}
          {/* Stays in place so a newly named ghost or the no single idea line is announced. */}
          <div className="play-news" role="status" aria-live="polite">
            {named !== null && ghost !== null && latest !== null && shown !== null && (
              <>
                <MirrorResults
                  name={room.name}
                  input={shown}
                  real={latest.real}
                  ghost={latest.ghosts[named] ?? null}
                />
                <RuleCardView ghost={ghost} {...fitCounts(attempts, named)} />
              </>
            )}
            {ghost === null && latest !== null && shown !== null && noSingleIdea(room, attempts) && (
              <NoSingleIdea name={room.name} input={shown} real={latest.real} />
            )}
          </div>
          <div className="play-beat" role="status" aria-live="polite">
            {racing && <BeatStep step={step} total={beat.inputs.length} />}
            {won && named !== null && (
              <GhostBeaten
                rows={beat.answers.map((a) => ({
                  input: room.inputs[a.index],
                  answer: a.answer,
                  ghost: a.ghosts[named] ?? null,
                }))}
              />
            )}
            {lost && (
              <p className="beat-lost">Your ghost won this time. Pick again to try two more inputs.</p>
            )}
          </div>
          {flipOpen && <Flip codeAnswerOnly={room.codeAnswerOnly === true} onPick={pickChoice} />}
          {choice === "ghost" && ghost !== null && (
            <GhostAnswer
              room={room}
              ghost={ghost}
              attempts={attempts}
              runner={runner}
              mode={mode}
              onBack={pickAgain}
              onFiled={onFiled}
            />
          )}
        </div>
      </div>
    </>
  );
}

// The 1978 room's own card, in the rule card's place until a ghost is named.
function RoomCard1978() {
  return (
    <section className="rule-card room-card" aria-label="About the 1978 room">
      <p>{ROOM_1978_CARD}</p>
    </section>
  );
}

type NoSingleIdeaProps = { name: string; input: string; real: string };

// Two or more wrong answers and no ghost left in play: show what the code does.
function NoSingleIdea({ name, input, real }: NoSingleIdeaProps) {
  return (
    <div className="no-single-idea">
      <p>No single wrong idea explains this. Here is what the code does.</p>
      <p>
        The code returned <code className="result-value">{showValue(decode(real))}</code> for{" "}
        <code className="result-value">{name + "(" + callArgs(input) + ")"}</code>.
      </p>
    </div>
  );
}
