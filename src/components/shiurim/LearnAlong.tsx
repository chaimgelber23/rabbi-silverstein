"use client";

import { useEffect, useRef, useState } from "react";
import type { Shiur } from "@/lib/types";
import type { LearnAlongShiur, LearnAlongStep } from "@/lib/learnAlong";
import { useAudioPlayer } from "./AudioPlayerProvider";
import { getNextShiur, getShiurProgress } from "@/lib/progress";

function fmt(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = String(s % 60).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${r}` : `${m}:${r}`;
}

function stepAt(steps: LearnAlongStep[], t: number): number {
  let i = -1;
  for (let k = 0; k < steps.length; k++) if (steps[k].start <= t + 0.25) i = k;
  return i;
}

/** Which paragraph of the step he is saying now: by its share of the step's words, as on the preview pages. */
function paraAt(step: LearnAlongStep, end: number, t: number): number {
  const lens = step.rav.map((p) => p.length);
  const tot = lens.reduce((a, b) => a + b, 0);
  if (!tot) return -1;
  const f = (t - step.start) / Math.max(1, end - step.start);
  let acc = 0;
  for (let k = 0; k < lens.length; k++) {
    acc += lens[k];
    if (acc / tot >= f) return k;
  }
  return lens.length - 1;
}

/**
 * The Rav's words and the sources for one step. The paragraph he is saying is lit.
 * `onePara`: on a phone only that paragraph shows, so the page moves along with him.
 */
function StepBody({ step, para, time, onePara }: { step: LearnAlongStep; para: number; time?: boolean; onePara?: boolean }) {
  return (
    <div className="space-y-3">
      <div className="bg-white border border-amber/15 rounded-xl p-4">
        <p className="text-amber-text text-[11px] font-semibold uppercase tracking-wider mb-2">
          The Rav{time ? `, ${fmt(step.start)}` : ""}
        </p>
        <div className="space-y-3 text-[15px] leading-relaxed">
          {step.rav.map((p, i) => {
            const on = i === para;
            return (
              <p
                key={onePara ? `${i}-${on}` : i}
                data-para={i}
                className={`pl-3 border-l-2 transition-colors duration-300 ${
                  on ? "text-brown border-amber" : "text-brown/45 border-transparent"
                } ${onePara && !on ? "max-sm:hidden" : ""} ${onePara && on ? "max-sm:animate-[la-rise_.35s_ease_both]" : ""}`}
              >
                {p}
              </p>
            );
          })}
        </div>
      </div>
      {step.sources.map((s, i) => (
        <div key={i} className="bg-tan rounded-xl p-4">
          <p className="text-amber-text text-xs font-bold mb-2">{s.label}</p>
          <p dir="rtl" lang="he" className="hebrew-heading text-brown text-xl leading-loose">
            {s.he[0]}
            {s.he[1] && <mark className="bg-amber/35 text-brown rounded px-0.5">{s.he[1]}</mark>}
            {s.he[2]}
          </p>
          {s.en && (
            <div className="mt-3 pt-3 border-t border-amber/30">
              <p className="text-brown/70 text-sm leading-relaxed">{s.en}</p>
              <p className="text-brown/45 text-[11px] mt-1">English from Sefaria</p>
            </div>
          )}
        </div>
      ))}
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

  // Where they stopped last time (read after mount so server and browser render the same).
  const [savedAt, setSavedAt] = useState<number | null>(null);
  useEffect(() => {
    const p = getShiurProgress(shiur.id);
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (p && p.currentTime > 5) setSavedAt(p.currentTime);
  }, [shiur.id]);

  const panelRef = useRef<HTMLDivElement | null>(null);
  const sectionRef = useRef<HTMLElement | null>(null);
  const t = isCurrent ? playerState.currentTime : savedAt;
  const cur = t !== null ? stepAt(steps, t) : -1;
  const total = (isCurrent && playerState.duration) || shiur.durationSeconds || 0;
  const stepEnd = cur >= 0 ? (cur + 1 < steps.length ? steps[cur + 1].start : total) : 0;
  const para = cur >= 0 && t !== null ? paraAt(steps[cur], stepEnd, t) : -1;

  // Computer: keep the paragraph he is saying in view inside the right-hand panel.
  useEffect(() => {
    const panel = panelRef.current;
    if (!panel || para < 0 || !window.matchMedia("(min-width: 1024px)").matches) return;
    const p = panel.querySelector<HTMLElement>(`[data-para="${para}"]`);
    if (!p) return;
    const top = panel.scrollTop + p.getBoundingClientRect().top - panel.getBoundingClientRect().top - 24;
    panel.scrollTo({ top: Math.max(0, top), behavior: "smooth" });
  }, [cur, para]);

  // Phone: when the open step moves on and the reader was looking at it, bring the new one into view.
  const listRef = useRef<HTMLOListElement | null>(null);
  const openVisible = useRef(false);
  const jumped = useRef(false);
  useEffect(() => {
    if (panelRef.current) panelRef.current.scrollTop = 0;
    const li = listRef.current?.querySelector<HTMLElement>(`[data-step="${cur}"]`);
    if (!li) return;
    const wide = window.matchMedia("(min-width: 1024px)").matches;
    if (!wide && (openVisible.current || jumped.current)) {
      li.scrollIntoView({ behavior: "smooth", block: "start" });
    }
    jumped.current = false;
    const body = li.querySelector<HTMLElement>("[data-open]");
    if (!body || wide) return;
    const io = new IntersectionObserver(([e]) => { openVisible.current = e.isIntersecting; }, { threshold: 0.15 });
    io.observe(body);
    return () => io.disconnect();
  }, [cur]);

  const jump = (i: number) => {
    jumped.current = true;
    // Computer: bring the learn-along area to the top so the panel sits fully above the play bar.
    if (window.matchMedia("(min-width: 1024px)").matches) {
      sectionRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    }
    const t = steps[i].start;
    if (isCurrent) {
      seek(t);
      if (!playerState.isPlaying) togglePlayPause();
    } else {
      playShiur(shiur, false, seriesSlug, getNextShiur(seriesShiurim, shiur.id), seriesShiurim);
      seek(t);
    }
  };

  const now = cur >= 0 ? steps[cur] : null;

  return (
    <section ref={sectionRef} className="mt-8 scroll-mt-20" aria-labelledby="learn-along-h">
      <div className="flex items-baseline justify-between gap-4 lg:max-w-[360px]">
        <h2 id="learn-along-h" className="serif-heading text-brown text-xl font-bold">Learn along</h2>
        <span className="text-amber-text text-xs font-semibold whitespace-nowrap">
          {cur >= 0 ? `Step ${cur + 1} of ${steps.length}` : `${steps.length} steps`}
        </span>
      </div>
      <p className="text-brown/60 text-sm mt-1 mb-4">
        <span className="lg:hidden">Tap a step to hear it from there.</span>
        <span className="hidden lg:inline">Click a step to hear it from there.</span>
      </p>

      <div className="lg:grid lg:grid-cols-[360px_1fr] lg:gap-10 lg:items-start">
        <ol ref={listRef} className="border-l-2 border-amber/20 ml-2">
          {steps.map((s, i) => {
            const on = i === cur;
            const done = cur >= 0 && i < cur;
            return (
              <li key={i} data-step={i} className="relative pl-5 scroll-mt-20">
                <span
                  aria-hidden="true"
                  className={`absolute -left-[7px] top-[15px] w-3 h-3 rounded-full border-2 ${
                    on ? "bg-amber border-amber ring-4 ring-amber/25" : done ? "bg-amber/50 border-amber/50" : "bg-cream border-amber/50"
                  }`}
                />
                <button
                  type="button"
                  onClick={() => jump(i)}
                  aria-current={on ? "step" : undefined}
                  className="w-full text-left py-2.5 group"
                >
                  <span className="block text-amber-text text-[11px] font-semibold uppercase tracking-wider">{s.kind}</span>
                  <span className="flex justify-between gap-3">
                    <span className={`text-[15px] font-semibold leading-snug group-hover:text-amber-text transition-colors ${done ? "text-brown/55" : "text-brown"}`}>
                      {s.label}
                    </span>
                    <span className="text-brown/45 text-xs tabular-nums pt-0.5 shrink-0">{fmt(s.start)}</span>
                  </span>
                </button>
                {on && (
                  <div data-open className="pb-4 lg:hidden">
                    <StepBody step={s} para={para} onePara />
                  </div>
                )}
              </li>
            );
          })}
        </ol>

        <div
          ref={panelRef}
          className="hidden lg:block lg:sticky lg:top-24 lg:max-h-[calc(100vh-15rem)] lg:overflow-y-auto scrollbar-thin pr-1"
        >
          {now ? (
            <StepBody step={now} para={para} time />
          ) : (
            <div className="bg-white border border-amber/15 rounded-xl p-6 text-brown/70 text-[15px] leading-relaxed">
              Press Play. The Rav&apos;s words and the sources for each step show here while he speaks.
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
