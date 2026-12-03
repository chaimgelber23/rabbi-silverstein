"use client";

// Learn along: the interactive shiur page (interactive-shiur skill) inside the site's shiur page.
// Same layout and behaviour as the preview pages: map of the shiur, the step he is on with his words
// (the sentence he is saying lit), the sources opening under the paragraph where he quotes them,
// pictures, word meanings and a review at the end. It follows the site's own play bar, so there is one player.
// Follow the Rav (2026-12-02, Chaim): real paragraph/sentence times, Lein Along highlight and scrolling.
import "./learn-along.css";
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import type { Shiur } from "@/lib/types";
import type { LearnAlongShiur, LearnAlongSource, LearnAlongStep, LearnAlongVisual } from "@/lib/learnAlong";
import { useAudioPlayer } from "./AudioPlayerProvider";
import { getNextShiur, getShiurProgress } from "@/lib/progress";

const fmt = (sec: number) => {
  const s = Math.max(0, Math.floor(sec));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};

function stepAt(steps: LearnAlongStep[], t: number): number {
  let i = 0;
  for (let k = 0; k < steps.length; k++) if (t >= steps[k].start - 0.05) i = k;
  return i;
}

/** The paragraph he is saying: real start times when the step has them, else by its share of the step's words. */
function paraAt(step: LearnAlongStep, end: number, t: number): number {
  if (step.para_t) {
    let k = 0;
    for (let j = 0; j < step.para_t.length; j++) if (t >= step.para_t[j] - 0.05) k = j;
    return k;
  }
  const lens = step.rav.map((p) => p.length);
  const tot = lens.reduce((a, b) => a + b, 0);
  const f = (t - step.start) / Math.max(1, end - step.start);
  let acc = 0;
  for (let k = 0; k < lens.length; k++) {
    acc += lens[k];
    if (acc / tot >= f) return k;
  }
  return lens.length - 1;
}

function sentAt(step: LearnAlongStep, pk: number, t: number): number {
  const S = step.sent_t?.[pk] ?? [[0, 0]];
  let k = 0;
  for (let j = 0; j < S.length; j++) if (t >= S[j][1] - 0.05) k = j;
  return k;
}

/** The source he is quoting now: the last one he reached, until he is two paragraphs past it. */
function liveSource(step: LearnAlongStep, pk: number, t: number): number {
  let live = -1;
  step.sources.forEach((x, j) => { if (x.at != null && t >= x.at) live = j; });
  if (live >= 0 && pk > (step.sources[live].para ?? pk) + 1) live = -1;
  return live;
}

/** Lein Along (src/lib/reader-follow.ts): keep a comfortable band still, then move far enough to read ahead. */
function followDestination(reading: number, top: number, bottom: number, line: number, scrollY: number): number | null {
  const room = bottom - top;
  if (room < 80 || !Number.isFinite(reading)) return null;
  if (reading >= top + line * 0.25 && reading <= bottom - Math.min(line * 1.5, room * 0.24)) return null;
  const destination = Math.max(0, scrollY + reading - (top + room * 0.35));
  return Math.abs(destination - scrollY) > 8 ? destination : null;
}

type Gloss = LearnAlongShiur["glossary"];

/** Underline the first use of each glossary word in a piece of text (longest words first). */
function glossify(text: string, gloss: Gloss, onTerm: (i: number, el: HTMLElement) => void, keyBase = ""): ReactNode[] {
  const taken: [number, number, number][] = [];
  gloss
    .map((g, i) => [g, i] as const)
    .sort((a, b) => b[0].term.length - a[0].term.length)
    .forEach(([g, i]) => {
      const re = new RegExp("(^|[^A-Za-z'])(" + g.term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + ")(?![A-Za-z])", "gi");
      let m: RegExpExecArray | null;
      while ((m = re.exec(text))) {
        const s = m.index + m[1].length, e = s + m[2].length;
        if (!taken.some(([a, b]) => s < b && e > a)) { taken.push([s, e, i]); break; }
      }
    });
  taken.sort((a, b) => a[0] - b[0]);
  const out: ReactNode[] = [];
  let at = 0;
  taken.forEach(([s, e, i]) => {
    if (s > at) out.push(text.slice(at, s));
    out.push(
      <button key={keyBase + s} type="button" className="term" onClick={(ev) => { ev.stopPropagation(); onTerm(i, ev.currentTarget); }}>
        {text.slice(s, e)}
      </button>
    );
    at = e;
  });
  if (at < text.length) out.push(text.slice(at));
  return out;
}

function Visual({ v }: { v: LearnAlongVisual }) {
  let body: ReactNode = null;
  if (v.type === "pairs") {
    body = (
      <div className="pairs">
        {v.rows.map((r, i) => (
          <div className="pair" key={i}>
            <div className="a">{r.a}</div>
            <div>{r.b}{r.ref && <span className="r">{r.ref}</span>}</div>
          </div>
        ))}
      </div>
    );
  } else if (v.type === "compare") {
    body = (
      <div className="compare">
        {[v.left, v.right].map((c, k) => (
          <div className={`cmp${k === 0 ? " gold" : ""}`} key={k}>
            <h4>{c.title}</h4>
            <ul>{c.items.map((x, i) => <li key={i}>{x}</li>)}</ul>
          </div>
        ))}
      </div>
    );
  } else if (v.type === "list") {
    body = <ol className="vlist">{v.items.map((x, i) => <li key={i}>{x}</li>)}</ol>;
  } else if (v.type === "timeline") {
    body = <div className="tl">{v.items.map((x, i) => <div key={i}><b>{x.label}</b>{x.sub || ""}</div>)}</div>;
  }
  return (
    <div className="vis">
      <div className="vis-title">{v.title}</div>
      {body}
    </div>
  );
}

function SourceCard({ x }: { x: LearnAlongSource }) {
  return (
    <div className="src">
      <div className="src-head">
        <span className="src-ref">{x.label}{x.why && <small>{x.why}</small>}</span>
      </div>
      <div className="he" lang="he">
        {x.he[0]}{x.he[1] && <mark>{x.he[1]}</mark>}{x.he[2]}
      </div>
      {x.en
        ? <><div className="en">{x.en}</div><div className="en-note">English: Sefaria</div></>
        : <div className="en-note" style={{ marginTop: 8 }}>No English for this on Sefaria.</div>}
    </div>
  );
}

type FollowState = { on: boolean; lastManual: number; hold: number; anim: number };
/** The reader took over (scrolled, or opened a source to read): stop any move and wait before following again. */
function pauseFollowState(f: FollowState, hold = 0) {
  if (f.anim) { cancelAnimationFrame(f.anim); f.anim = 0; }
  f.on = false; f.lastManual = performance.now(); f.hold = hold;
}

const shortName = (s: string) => (s.length > 26 ? s.split(",")[0] : s);

export default function LearnAlong({
  shiur,
  seriesSlug,
  seriesShiurim,
  data,
}: {
  shiur: Shiur;
  seriesSlug: string;
  seriesShiurim: Shiur[];
  data: LearnAlongShiur;
}) {
  const { playerState, playShiur, seek, togglePlayPause } = useAudioPlayer();
  const steps = data.steps;
  const isCurrent = playerState.currentShiur?.id === shiur.id;
  const t = isCurrent ? playerState.currentTime : 0;
  const cur = isCurrent ? stepAt(steps, t) : -1;
  const total = (isCurrent && playerState.duration) || shiur.durationSeconds || 0;
  const step = cur >= 0 ? steps[cur] : null;
  const stepEnd = cur >= 0 && cur + 1 < steps.length ? steps[cur + 1].start : total;
  const para = step ? paraAt(step, stepEnd, t) : -1;
  const timed = !!step?.para_t;
  const sent = step && timed ? sentAt(step, para, t) : -1;
  const live = step && timed ? liveSource(step, para, t) : -1;
  const playing = isCurrent && playerState.isPlaying;

  // Where they stopped last time (read after mount so server and browser render the same).
  const [resumeAt, setResumeAt] = useState(0);
  useEffect(() => {
    const p = getShiurProgress(shiur.id);
    const at = p && p.duration > 0 && p.duration - p.currentTime >= 3 ? p.currentTime : 0;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setResumeAt(at > 20 ? at : 0);
  }, [shiur.id]);

  const [sheet, setSheet] = useState(false);
  const [revealed, setRevealed] = useState<Set<number>>(new Set());
  const [pop, setPop] = useState<{ i: number; left: number; top: number } | null>(null);
  const [opened, setOpened] = useState<Set<string>>(new Set());
  const [chip, setChip] = useState<{ text: string; down: boolean } | null>(null);
  const popRef = useRef<HTMLDivElement | null>(null);
  const nowRef = useRef<HTMLDivElement | null>(null);
  const follow = useRef({ on: true, lastManual: 0, hold: 0, anim: 0, key: "", anchor: null as HTMLElement | null, anchorTop: 0, anchorY: 0 });
  const chipTarget = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!pop) return;
    const close = (e: MouseEvent) => { if (!popRef.current?.contains(e.target as Node)) setPop(null); };
    document.addEventListener("click", close);
    return () => document.removeEventListener("click", close);
  }, [pop]);

  const openTerm = (i: number, el: HTMLElement) => {
    const r = el.getBoundingClientRect();
    const w = Math.min(300, window.innerWidth - 20);
    let top = r.bottom + 8;
    if (top + 120 > window.innerHeight - 140) top = r.top - 128;
    setPop({ i, left: Math.min(Math.max(10, r.left), window.innerWidth - w - 10), top });
  };

  const start = (fromBeginning = false) =>
    playShiur(shiur, fromBeginning, seriesSlug, getNextShiur(seriesShiurim, shiur.id), seriesShiurim);

  const jumpTo = (i: number) => {
    const at = steps[i].start + 0.1;
    if (isCurrent) {
      seek(at);
      if (!playerState.isPlaying) togglePlayPause();
    } else {
      start();
      seek(at);
    }
  };
  const hearAt = (at: number) => {
    follow.current.on = true;
    if (isCurrent) {
      seek(at);
      if (!playerState.isPlaying) togglePlayPause();
    } else {
      start();
      seek(at);
    }
  };
  const toNow = () => {
    const el = nowRef.current;
    if (el) window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - 90, behavior: "smooth" });
  };

  // ---- follow: the page stays still while he reads; near the bottom one short move (Lein Along useReadingFollow) ----
  const bars = () => {
    const nav = document.querySelector("nav");
    const player = document.querySelector<HTMLElement>("div.fixed.bottom-0");
    const top = Math.max(0, nav ? nav.getBoundingClientRect().bottom : 0) + 12;
    const bottom = (player ? player.getBoundingClientRect().top : window.innerHeight) - 16;
    return { top, bottom };
  };
  const pauseFollow = (hold = 0) => pauseFollowState(follow.current, hold);

  // Only the reader's own scrolling pauses follow; touching the play bar does not.
  useEffect(() => {
    if (!isCurrent) return;
    const f = follow.current;
    const pauseFollow = () => pauseFollowState(f);
    const inBars = (e: Event) => !!(e.target as HTMLElement | null)?.closest?.("div.fixed.bottom-0, .la-chip");
    const onWheel = (e: Event) => { if (!inBars(e)) pauseFollow(); };
    const onTouch = (e: Event) => { if (!inBars(e)) pauseFollow(); };
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.closest("input,select,textarea,button,[contenteditable=true]")) return;
      if (["ArrowUp", "ArrowDown", "PageUp", "PageDown", "Home", "End", " "].includes(e.key)) pauseFollow();
    };
    const onPointer = (e: PointerEvent) => { if (e.pointerType === "mouse" && e.clientX >= document.documentElement.clientWidth) pauseFollow(); };
    // A flick keeps gliding after the finger lifts; follow never scrolls while paused, so every scroll is the reader's.
    const onScroll = () => { if (!follow.current.on) follow.current.lastManual = performance.now(); };
    window.addEventListener("wheel", onWheel, { passive: true });
    window.addEventListener("touchmove", onTouch, { passive: true });
    window.addEventListener("keydown", onKey);
    window.addEventListener("pointerdown", onPointer);
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("wheel", onWheel); window.removeEventListener("touchmove", onTouch);
      window.removeEventListener("keydown", onKey); window.removeEventListener("pointerdown", onPointer);
      window.removeEventListener("scroll", onScroll);
      if (f.anim) { cancelAnimationFrame(f.anim); f.anim = 0; }
    };
  }, [isCurrent]);

  // Something above the line changed size (a source folding or opening): cancel it out before the screen paints.
  useLayoutEffect(() => {
    const f = follow.current;
    if (f.on && !f.anim && f.anchor && f.anchor.isConnected && f.anchor.offsetParent && Math.abs(window.scrollY - f.anchorY) < 1) {
      const shift = f.anchor.getBoundingClientRect().top - f.anchorTop;
      if (Math.abs(shift) > 2) window.scrollBy({ top: shift, behavior: "instant" });
    }
  });

  useEffect(() => {
    const f = follow.current;
    const el = nowRef.current?.querySelector<HTMLElement>(".sn.now") ?? null;
    // Follow picks up again at his next sentence once the reader has been still for 3 s.
    const key = `${cur}:${para}:${sent}:${live}`;
    if (key !== f.key) {
      f.key = key;
      if (!f.on && performance.now() - f.lastManual > 3000 + f.hold) f.on = true;
    }
    if (el && playing && timed && f.on && !f.anim && step) {
      const S = step.sent_t?.[para] ?? [[0, 0]];
      const t0 = S[sent]?.[1] ?? step.start;
      const t1 = sent + 1 < S.length ? S[sent + 1][1] : (step.para_t?.[para + 1] ?? stepEnd);
      const amount = Math.min(0.999, Math.max(0, (t - t0) / Math.max(0.5, t1 - t0)));
      const rects = Array.from(el.getClientRects()).filter((r) => r.width > 1 && r.height > 1);
      if (rects.length) {
        const rect = rects[Math.floor(amount * rects.length)];
        const line = Number.parseFloat(getComputedStyle(el.parentElement ?? el).lineHeight) || 28;
        const { top, bottom } = bars();
        const dest = followDestination(rect.top + rect.height / 2, top, bottom, line, window.scrollY);
        if (dest !== null) {
          const max = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
          const end = Math.min(max, dest), from = window.scrollY;
          if (Math.abs(end - from) >= 8) {
            if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) window.scrollTo({ top: end, behavior: "instant" });
            else {
              const began = performance.now();
              const move = (now: number) => {
                const k = Math.min(1, (now - began) / 420);
                window.scrollTo({ top: from + (end - from) * (1 - (1 - k) ** 3), behavior: "instant" });
                f.anim = k < 1 ? requestAnimationFrame(move) : 0;
                if (!f.anim && f.anchor) { f.anchorTop = f.anchor.getBoundingClientRect().top; f.anchorY = window.scrollY; }
              };
              f.anim = requestAnimationFrame(move);
            }
          }
        }
      }
    }
    f.anchor = el;
    if (el) { f.anchorTop = el.getBoundingClientRect().top; f.anchorY = window.scrollY; }
  });

  // The button above the play bar: "Now: <source>" when the source he is quoting is off screen,
  // else "Back to where he is" once the reader has scrolled away.
  useEffect(() => {
    const update = () => {
      const f = follow.current;
      if (!playing || !timed || f.on) { setChip(null); return; }
      const { top, bottom } = bars();
      const seen = (e: Element) => { const r = e.getBoundingClientRect(); return r.bottom > top && r.top < bottom - 20; };
      const src = live >= 0 ? nowRef.current?.querySelector<HTMLElement>(`.fol[data-j="${live}"]`) : null;
      const here = nowRef.current?.querySelector<HTMLElement>(".sn.now");
      const target = src && !seen(src) ? src : here && !seen(here) ? here : null;
      chipTarget.current = target;
      if (!target || !step) { setChip(null); return; }
      const text = target === src ? `Now: ${step.sources[live].label}` : "Back to where he is";
      setChip({ text, down: target.getBoundingClientRect().top > window.innerHeight / 2 });
    };
    update();
    window.addEventListener("scroll", update, { passive: true });
    return () => window.removeEventListener("scroll", update);
  }, [playing, timed, live, sent, para, cur, step]);

  const openSource = (j: number) => {
    pauseFollow(12000);
    setOpened((o) => new Set(o).add(`${cur}:${j}`));
  };
  const foldSource = (j: number) => setOpened((o) => { const n = new Set(o); n.delete(`${cur}:${j}`); return n; });
  const goToCue = (j: number) => {
    openSource(j);
    requestAnimationFrame(() => nowRef.current?.querySelector(`.fol[data-j="${j}"]`)?.scrollIntoView({ block: "center", behavior: "smooth" }));
  };

  /** His words for one paragraph: sentences (the one he is saying lit) with the words where he quotes a source underlined. */
  const ravParagraph = (s: LearnAlongStep, text: string, k: number): ReactNode => {
    const offs = (s.sent_t?.[k] ?? [[0, 0]]).map((r) => r[0]);
    return offs.map((off, n) => {
      const end = n + 1 < offs.length ? offs[n + 1] : text.length;
      const part = text.slice(off, end);
      const marks: { at: number; len: number; j: number }[] = [];
      s.sources.forEach((x, j) => {
        if (!x.cue || x.para !== k) return;
        const at = text.toLowerCase().indexOf(x.cue.toLowerCase());
        if (at >= off && at + x.cue.length <= end && !marks.some((m) => at < m.at + m.len && at + x.cue!.length > m.at)) marks.push({ at: at - off, len: x.cue.length, j });
      });
      marks.sort((a, b) => a.at - b.at);
      const out: ReactNode[] = [];
      let at = 0;
      marks.forEach((m) => {
        if (m.at > at) out.push(...glossify(part.slice(at, m.at), data.glossary, openTerm, `${n}-${at}-`));
        out.push(
          <span key={`c${m.j}`} className={`cue${m.j === live ? " live" : ""}`} role="button" tabIndex={0}
            onClick={(e) => { if ((e.target as HTMLElement).closest(".term")) return; goToCue(m.j); }}
            onKeyDown={(e) => { if (e.key === "Enter") goToCue(m.j); }}>
            {part.slice(m.at, m.at + m.len)}<span className="tag">{shortName(s.sources[m.j].label)}</span>
          </span>
        );
        at = m.at + m.len;
      });
      if (at < part.length) out.push(...glossify(part.slice(at), data.glossary, openTerm, `${n}-${at}-`));
      return <span key={n} className={`sn${k === para && n === sent ? " now" : ""}`}>{out}</span>;
    });
  };

  const folCard = (x: LearnAlongSource, j: number) => {
    const state = j === live ? "live" : x.at != null && t >= x.at ? "past" : "up";
    const open = opened.has(`${cur}:${j}`);
    return (
      <div key={`f${j}`} data-j={j} className={`fol ${state}${open ? " open" : ""}${x.para === para || j === live ? " here" : ""}`}>
        <button type="button" className="row" onClick={() => openSource(j)}>
          <span>{x.label}</span>
          <span className="st">{state === "up" ? "He gets to this at " : "Quoted at "}{fmt(x.at ?? 0)}, tap to see</span>
        </button>
        <div className="full">
          <div className="pill">He is quoting this now</div>
          <SourceCard x={x} />
          {x.at != null && <button type="button" className="hear-it" onClick={() => hearAt(x.at!)}>▶ Hear him say it ({fmt(x.at)})</button>}
          <button type="button" className="close" onClick={() => foldSource(j)}>Fold up</button>
        </div>
      </div>
    );
  };

  return (
    <section className={`la mt-10${timed ? " la-follow" : ""}`} aria-label="Learn along">
      <div className="la-listen">
        <aside className="map">
          <div className="map-head"><span className="eyebrow">The shiur, step by step</span></div>
          <ol className="steps">
            {steps.map((s, i) => (
              <li key={i} className={`step${i === cur ? " on" : ""}${cur >= 0 && i < cur ? " done" : ""}`}>
                <button type="button" title={s.label} onClick={() => jumpTo(i)} aria-current={i === cur ? "step" : undefined}>
                  <span className="dot">{i + 1}</span>
                  <span>
                    <span className="kind">{s.kind}<span className="tm">{fmt(s.start)}</span></span>
                    <span className="lbl">{s.label}</span>
                  </span>
                </button>
              </li>
            ))}
          </ol>
        </aside>

        <div className="now" ref={nowRef}>
          {!step ? (
            <div className="start-card">
              <button type="button" className="bigplay" aria-label="Play the shiur" onClick={() => start()}>
                <svg width="30" height="30" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5.5v13a1 1 0 0 0 1.5.86l10.6-6.5a1 1 0 0 0 0-1.72L9.5 4.64A1 1 0 0 0 8 5.5z" /></svg>
              </button>
              <h3>{resumeAt ? `Continue from ${fmt(resumeAt)}` : "Play the shiur"}</h3>
              <p>
                {resumeAt
                  ? <button type="button" className="btn-line" style={{ marginTop: 4 }} onClick={() => start(true)}>Start from the beginning</button>
                  : "Everything follows the Rav while he speaks."}
              </p>
              <p style={{ marginTop: 12 }}>
                <button type="button" className="btn-line all-steps" onClick={() => setSheet(true)}>See all {steps.length} steps</button>
              </p>
            </div>
          ) : (
            <>
              <div className="now-kind">
                <span className="eyebrow">{cur + 1} of {steps.length}: {step.kind}</span>
                <button type="button" className="all-steps" onClick={() => setSheet(true)}>All steps</button>
              </div>
              <h2 className="serif">{step.label}</h2>
              <p className="rav-label">The Rav</p>
              <div className="rav">
                {step.rav.map((p, k) => (
                  <div key={`${cur}-${k}`} className="rav-para">
                    <p key={`${cur}-${k}-${k === para}`} className={k === para ? "cur" : undefined}>
                      {timed ? ravParagraph(step, p, k) : glossify(p, data.glossary, openTerm)}
                    </p>
                    {timed && step.sources.map((x, j) => (x.para === k ? folCard(x, j) : null))}
                  </div>
                ))}
              </div>
              <div className="side" key={cur}>
                {step.visual && <Visual v={step.visual} />}
                {step.sources.map((x, k) => (timed && x.para != null ? null : <SourceCard x={x} key={k} />))}
              </div>
              {cur === steps.length - 1 && data.quiz.length > 0 && (
                <div className="review">
                  <span className="eyebrow">Review the shiur</span>
                  <h3>Chazer what you learned</h3>
                  {data.quiz.map((x, n) => (
                    <div className="rq" key={n}>
                      <div className="q">{n + 1}. {x.q}</div>
                      {revealed.has(n) ? (
                        <div className="a">
                          {x.a}
                          <button type="button" className="hear" onClick={() => { jumpTo(x.step); toNow(); }}>Hear it again</button>
                        </div>
                      ) : (
                        <button type="button" className="reveal" onClick={() => setRevealed(new Set(revealed).add(n))}>Show the answer</button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {chip && (
        <button type="button" className="la-chip" style={{ bottom: Math.max(16, window.innerHeight - bars().bottom + 4) }}
          onClick={() => {
            const el = chipTarget.current;
            if (el?.classList.contains("fol")) { pauseFollow(12000); el.scrollIntoView({ block: "center", behavior: "smooth" }); }
            else { follow.current.on = true; follow.current.key = ""; setChip(null); }
          }}>
          {chip.text} {chip.down ? "↓" : "↑"}
        </button>
      )}

      {sheet && (
        <div className="la-sheet" role="dialog" aria-label="All steps" onClick={(e) => { if (e.target === e.currentTarget) setSheet(false); }}>
          <div className="la-sheet-in">
            <div className="la-sheet-head">
              <b>The shiur, step by step</b>
              <button type="button" className="x" aria-label="Close" onClick={() => setSheet(false)}>×</button>
            </div>
            <ol className="la-sheet-list">
              {steps.map((s, i) => (
                <li key={i}>
                  <button type="button" className={i === cur ? "on" : undefined} onClick={() => { setSheet(false); jumpTo(i); toNow(); }}>
                    <span className="sn">{i + 1}</span>
                    <span className="st"><b>{s.label}</b><small>{s.kind}, {fmt(s.start)}</small></span>
                  </button>
                </li>
              ))}
            </ol>
          </div>
        </div>
      )}

      {pop && (
        <div className="la-pop" role="dialog" ref={popRef} style={{ left: pop.left, top: pop.top }}>
          <button type="button" className="x" aria-label="Close" onClick={() => setPop(null)}>×</button>
          <b>{data.glossary[pop.i].title}</b>
          <span>{data.glossary[pop.i].meaning}</span>
        </div>
      )}
    </section>
  );
}
