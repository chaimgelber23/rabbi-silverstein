"use client";

// Learn along: the interactive shiur page (interactive-shiur skill) inside the site's shiur page.
// Same layout and behaviour as the preview pages: map of the shiur, the step he is on with his words
// (the paragraph he is saying lit), the sources with his words marked, pictures, word meanings and a
// review at the end. It follows the site's own play bar, so there is one player.
import "./learn-along.css";
import { useEffect, useRef, useState, type ReactNode } from "react";
import type { Shiur } from "@/lib/types";
import type { LearnAlongShiur, LearnAlongStep, LearnAlongVisual } from "@/lib/learnAlong";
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

/** The paragraph he is saying: by its share of the step's words (same rule as the preview pages). */
function paraAt(step: LearnAlongStep, end: number, t: number): number {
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

type Gloss = LearnAlongShiur["glossary"];

/** Underline the first use of each glossary word in a paragraph (longest words first). */
function glossify(text: string, gloss: Gloss, onTerm: (i: number, el: HTMLElement) => void): ReactNode[] {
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
      <button key={s} type="button" className="term" onClick={(ev) => { ev.stopPropagation(); onTerm(i, ev.currentTarget); }}>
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
  const para = step ? paraAt(step, cur + 1 < steps.length ? steps[cur + 1].start : total, t) : -1;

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
  const popRef = useRef<HTMLDivElement | null>(null);
  const nowRef = useRef<HTMLDivElement | null>(null);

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
  const toNow = () => {
    const el = nowRef.current;
    if (el) window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - 90, behavior: "smooth" });
  };

  return (
    <section className="la mt-10" aria-label="Learn along">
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
                  <p key={`${cur}-${k}-${k === para}`} className={k === para ? "cur" : undefined}>
                    {glossify(p, data.glossary, openTerm)}
                  </p>
                ))}
              </div>
              <div className="side" key={cur}>
                {step.visual && <Visual v={step.visual} />}
                {step.sources.map((x, k) => (
                  <div className="src" key={k}>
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
                ))}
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
