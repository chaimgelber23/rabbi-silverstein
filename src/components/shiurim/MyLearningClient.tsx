"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useAuth } from "@/components/AuthProvider";
import AuthModal from "@/components/AuthModal";
import { getAllProgress, getNextShiur, PROGRESS_LOADED, type ShiurProgress } from "@/lib/progress";
import { hasLearnAlong, shiurHref } from "@/lib/learnAlong";
import { useAudioPlayer } from "@/components/shiurim/AudioPlayerProvider";
import type { LearningSefer, LearningShiur, Shiur } from "@/lib/types";

type ProgressMap = Record<string, ShiurProgress>;
type Played = { sefer: LearningSefer; shiur: LearningShiur; p: ShiurProgress };

const RECENT_FIRST = 4;

/* ------------------------------------------------------------------ */
/*  Where am I holding                                                 */
/* ------------------------------------------------------------------ */

const heard = (p?: ShiurProgress) => !!p && (p.completed || p.currentTime > 10);
const at = (p: ShiurProgress) => new Date(p.lastListened).getTime();

interface Holding {
  sefer: LearningSefer;
  done: number;
  total: number;
  lastAt: number;
  /** The shiur to play now: the one in the middle, or the one after the last finished. */
  next: LearningShiur | null;
  units: { n: number; shiurim: LearningShiur[]; done: boolean }[];
}

function holdingIn(sefer: LearningSefer, progress: ProgressMap): Holding | null {
  const { shiurim } = sefer;
  const isDone = (s: LearningShiur) => !!progress[s.id]?.completed;
  let last = -1;
  shiurim.forEach((s, i) => {
    const p = progress[s.id];
    if (heard(p) && (last < 0 || at(p) >= at(progress[shiurim[last].id]))) last = i;
  });
  if (last < 0) return null;

  const next = !isDone(shiurim[last])
    ? shiurim[last]
    : shiurim.slice(last + 1).find((s) => !isDone(s)) || shiurim.find((s) => !isDone(s)) || null;

  const byUnit = new Map<number, LearningShiur[]>();
  for (const s of shiurim) {
    if (s.unit !== null) byUnit.set(s.unit, [...(byUnit.get(s.unit) || []), s]);
  }
  return {
    sefer,
    done: shiurim.filter(isDone).length,
    total: shiurim.length,
    lastAt: at(progress[shiurim[last].id]),
    next,
    units: [...byUnit]
      .sort((a, b) => a[0] - b[0])
      .map(([n, list]) => ({ n, shiurim: list, done: list.every(isDone) })),
  };
}

function daysInARow(played: Played[]): number {
  const days = new Set(played.map(({ p }) => new Date(p.lastListened).toDateString()));
  const day = new Date();
  if (!days.has(day.toDateString())) day.setDate(day.getDate() - 1);
  let n = 0;
  while (days.has(day.toDateString())) { n++; day.setDate(day.getDate() - 1); }
  return n;
}

function clock(seconds: number): string {
  const s = Math.floor(seconds);
  const h = Math.floor(s / 3600);
  const mm = Math.floor((s % 3600) / 60);
  const ss = String(s % 60).padStart(2, "0");
  return h ? `${h}:${String(mm).padStart(2, "0")}:${ss}` : `${mm}:${ss}`;
}

function when(p: ShiurProgress): string {
  const start = new Date(); start.setHours(0, 0, 0, 0);
  const days = Math.ceil((start.getTime() - at(p)) / 86400000);
  if (days <= 0) return "Today";
  if (days === 1) return "Yesterday";
  if (days < 7) return `${days} days ago`;
  return new Date(p.lastListened).toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

const fullName = (s: LearningSefer) => (s.groupLabel ? `${s.groupLabel} ${s.name}` : s.name);

function whereText(h: Holding): string {
  if (!h.next) return "Finished";
  if (h.sefer.unitWord && h.next.unit !== null) return `Holding at ${h.sefer.unitWord} ${h.next.unit}`;
  return `${h.done} of ${h.total} learned`;
}

/* ------------------------------------------------------------------ */
/*  Pieces                                                             */
/* ------------------------------------------------------------------ */

function PlayIcon({ playing, className = "w-4 h-4" }: { playing: boolean; className?: string }) {
  return (
    <svg className={`${className} ${playing ? "" : "translate-x-px"}`} fill="currentColor" viewBox="0 0 24 24" aria-hidden="true">
      <path d={playing ? "M6 19h4V5H6v14zm8-14v14h4V5h-4z" : "M8 5v14l11-7z"} />
    </svg>
  );
}

/** The one gold button on each sefer: plays the shiur you are up to. */
function ContinueLine({ h, progress, playing, onCream = false, onPlay }: {
  h: Holding; progress: ProgressMap; playing: boolean; onCream?: boolean; onPlay: (sefer: LearningSefer, s: LearningShiur) => void;
}) {
  if (!h.next) return null;
  const p = progress[h.next.id];
  const label = playing ? "Playing now" : heard(p) && !p.completed ? `Continue from ${clock(p.currentTime)}` : "Next shiur";
  return (
    <button onClick={() => onPlay(h.sefer, h.next!)}
      className={`w-full flex items-center gap-4 rounded-xl px-4 py-3 text-left transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-text ${onCream ? "bg-gold-tint hover:bg-gold-line" : "bg-cream hover:bg-gold-tint"}`}>
      <span className="shrink-0 w-11 h-11 rounded-full bg-amber text-brown flex items-center justify-center">
        <PlayIcon playing={playing} className="w-5 h-5" />
      </span>
      <span className="min-w-0">
        <span className="block text-gold-deep text-sm font-semibold">{label}</span>
        <span className="block text-brown font-semibold leading-snug" dir="auto">{h.next.title}</span>
      </span>
    </button>
  );
}

function squareClass(done: boolean, here: boolean): string {
  if (here) return "border-2 border-brown bg-amber text-brown font-bold";
  if (done) return "border border-gold-deep bg-gold-deep text-white font-semibold";
  return "border border-gold-line bg-white text-brown/75";
}

function ShiurRow({ sefer, shiur, p, playing, note, onPlay }: {
  sefer: LearningSefer; shiur: LearningShiur; p?: ShiurProgress; playing: boolean; note?: string;
  onPlay: (sefer: LearningSefer, s: LearningShiur) => void;
}) {
  const state = p?.completed ? "✓ Learned" : heard(p) ? `At ${clock(p!.currentTime)}` : "";
  return (
    <li className="flex items-center gap-3 py-1.5">
      <button onClick={() => onPlay(sefer, shiur)} aria-label={`${playing ? "Pause" : "Play"} ${shiur.title}`}
        className={`shrink-0 w-11 h-11 rounded-full flex items-center justify-center transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-text ${playing ? "bg-amber text-brown" : "bg-gold-tint text-gold-deep hover:bg-amber hover:text-brown"}`}>
        <PlayIcon playing={playing} />
      </button>
      <Link href={shiurHref(sefer.slug, shiur)} className="flex-1 min-w-0 min-h-12 py-1 flex flex-col justify-center hover:text-amber-text transition-colors">
        <span className="block text-[15px] font-semibold leading-snug" dir="auto">{shiur.title}</span>
        {note && <span className="block text-sm text-brown/65">{note}</span>}
      </Link>
      {state && <span className={`shrink-0 text-sm ${p?.completed ? "text-gold-deep font-semibold" : "text-brown/65"}`}>{state}</span>}
    </li>
  );
}

/* ------------------------------------------------------------------ */
/*  Page                                                               */
/* ------------------------------------------------------------------ */

export default function MyLearningClient({ sefarim }: { sefarim: LearningSefer[] }) {
  const { user, loading: authLoading } = useAuth();
  const { playShiur, playerState } = useAudioPlayer();
  const router = useRouter();
  const openSlug = useSearchParams().get("sefer");

  const [progress, setProgress] = useState<ProgressMap | null>(null);
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [showAllRecent, setShowAllRecent] = useState(false);
  const [pickedUnit, setPickedUnit] = useState<number | null>(null);
  const cameFromList = useRef(false);
  const listScroll = useRef(0);
  const unitPanel = useRef<HTMLDivElement>(null);

  const playingId = playerState.isPlaying ? playerState.currentShiur?.id : undefined;

  // Progress lives in localStorage; read it after sign-in has merged the saved
  // copy, and again whenever a shiur starts, stops or changes.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (!authLoading) setProgress(getAllProgress());
  }, [authLoading, user, playingId]);

  // Signing in on this page: the saved learning arrives a moment later.
  useEffect(() => {
    const reload = () => setProgress(getAllProgress());
    window.addEventListener(PROGRESS_LOADED, reload);
    return () => window.removeEventListener(PROGRESS_LOADED, reload);
  }, []);

  // Opening a sefer starts at its top; going back returns to the same spot.
  useEffect(() => {
    window.scrollTo({ top: openSlug ? 0 : listScroll.current, behavior: "instant" });
  }, [openSlug]);

  const onPlay = useCallback((sefer: LearningSefer, s: LearningShiur) => {
    const asShiur = (x: LearningShiur): Shiur => ({
      id: x.id, title: x.title, audioUrl: x.audioUrl, duration: x.duration, durationSeconds: x.durationSeconds,
      pubDate: x.pubDate, description: "", link: "", categoryId: sefer.slug,
    });
    const list = sefer.shiurim.map(asShiur);
    const isPlaying = playingId === s.id;
    playShiur(asShiur(s), false, sefer.slug, getNextShiur(list, s.id), list);
    // A learn-along shiur plays on its own page, so the sources come up as he reads them.
    if (!isPlaying && hasLearnAlong(s.title)) router.push(shiurHref(sefer.slug, s));
  }, [playShiur, playingId, router]);

  const holdings = useMemo(
    () => (progress ? sefarim.map((s) => holdingIn(s, progress)).filter((h): h is Holding => !!h).sort((a, b) => b.lastAt - a.lastAt) : []),
    [sefarim, progress]
  );
  const played = useMemo<Played[]>(
    () => (progress
      ? sefarim.flatMap((sefer) => sefer.shiurim.filter((s) => heard(progress[s.id])).map((shiur) => ({ sefer, shiur, p: progress[shiur.id] })))
        .sort((a, b) => at(b.p) - at(a.p))
      : []),
    [sefarim, progress]
  );

  if (authLoading || !progress) return <main className="min-h-screen bg-cream" aria-busy="true" />;

  const open = holdings.find((h) => h.sefer.slug === openSlug) || null;
  const learned = played.filter(({ p }) => p.completed).length;
  const minutes = Math.round(played.reduce((n, { p }) => n + (p.currentTime || 0), 0) / 60);
  const totals = [
    { n: learned, label: learned === 1 ? "shiur learned" : "shiurim learned" },
    minutes < 60 ? { n: minutes, label: minutes === 1 ? "minute" : "minutes" } : { n: Math.round(minutes / 60), label: Math.round(minutes / 60) === 1 ? "hour" : "hours" },
    { n: daysInARow(played), label: "days in a row" },
  ];

  const pickUnit = (n: number) => {
    setPickedUnit(n);
    // On a phone the shiurim can be below the screen; bring them up.
    requestAnimationFrame(() => unitPanel.current?.scrollIntoView({ behavior: "smooth", block: "nearest" }));
  };
  const openSefer = (slug: string) => {
    listScroll.current = window.scrollY;
    cameFromList.current = true;
    setPickedUnit(null);
    router.push(`/my-learning?sefer=${encodeURIComponent(slug)}`, { scroll: false });
  };
  const backToList = () => {
    if (cameFromList.current) { cameFromList.current = false; router.back(); }
    else router.push("/my-learning", { scroll: false });
  };

  const shownUnit = open ? pickedUnit ?? open.next?.unit ?? open.units[0]?.n ?? null : null;
  const unit = open?.units.find((u) => u.n === shownUnit) || null;
  const loose = open ? open.sefer.shiurim.filter((s) => s.unit === null) : [];

  return (
    <main className="min-h-screen bg-cream">
      <section className="bg-brown px-6 pt-8 pb-10 sm:pt-12 sm:pb-14 text-center">
        <div className="max-w-3xl mx-auto">
          {open && (
            <button onClick={backToList} className="mb-3 min-h-11 px-3 text-sm font-semibold text-white/80 hover:text-amber transition-colors">
              ‹ My Learning
            </button>
          )}
          <h1 className="serif-heading lining-nums text-amber text-4xl md:text-5xl font-bold text-balance">
            {open ? fullName(open.sefer) : "My Learning"}
          </h1>
          {open ? (
            <p className="text-white/80 text-lg mt-3">
              {whereText(open)}{open.units.length > 0 && open.next && <span className="block text-base text-white/65">{open.done} of {open.total} learned</span>}
            </p>
          ) : played.length > 0 ? (
            <dl className="grid grid-cols-3 max-w-md mx-auto mt-6">
              {totals.map((t) => (
                <div key={t.label} className="flex flex-col-reverse">
                  <dt className="text-white/70 text-sm">{t.label}</dt>
                  <dd className="text-white text-2xl font-bold">{t.n}</dd>
                </div>
              ))}
            </dl>
          ) : (
            <p className="text-white/80 text-lg mt-3 text-balance">See where you are holding in every sefer</p>
          )}
        </div>
      </section>

      <section className="px-4 sm:px-6 py-8 sm:py-12">
        <div className="max-w-3xl mx-auto">
          {!user && (
            <div className="mb-8 text-center text-brown/80">
              <p>Sign in to keep your place on every device.</p>
              <button onClick={() => setShowAuthModal(true)} className="mt-3 min-h-11 px-8 rounded-xl bg-brown text-amber font-semibold hover:bg-brown-light transition-colors">Sign In</button>
            </div>
          )}

          {!open && holdings.length === 0 && (
            <div className="text-center py-10">
              <p className="text-brown text-lg mb-6 text-balance">Play any shiur and your place will show here.</p>
              <Link href="/" className="inline-flex items-center min-h-11 px-8 rounded-xl bg-amber text-brown font-semibold hover:bg-amber-light transition-colors">Browse Shiurim</Link>
            </div>
          )}

          {/* ── The list: one box for each sefer ── */}
          {!open && holdings.length > 0 && (
            <>
              <div className="space-y-5">
                {holdings.map((h) => (
                  <article key={h.sefer.slug} className="bg-white border border-gold-line rounded-2xl overflow-hidden">
                    <button onClick={() => openSefer(h.sefer.slug)} className="group w-full flex items-center justify-between gap-4 bg-gold-tint px-5 sm:px-6 py-4 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-amber-text">
                      <span className="min-w-0">
                        <span className="block serif-heading lining-nums text-2xl font-bold text-gold-deep leading-tight group-hover:text-brown transition-colors">{fullName(h.sefer)}</span>
                        <span className="block text-brown/80 mt-1">
                          {whereText(h)}{h.units.length > 0 && h.next && <span className="ml-3">{h.done} of {h.total} learned</span>}
                        </span>
                      </span>
                      <span className="shrink-0 text-2xl text-gold-deep" aria-hidden="true">›</span>
                    </button>

                    <div className="p-5 sm:p-6">
                    <ContinueLine h={h} progress={progress} playing={!!h.next && playingId === h.next.id} onPlay={onPlay} />

                    <button onClick={() => openSefer(h.sefer.slug)} className={`block w-full ${h.units.length > 0 ? "mt-4" : "mt-1 -mb-3 py-4"}`} aria-label={`Open ${fullName(h.sefer)}: ${h.done} of ${h.total} learned`}>
                      {h.units.length > 0 ? (
                        <span className="grid grid-cols-[repeat(auto-fill,minmax(1.65rem,1fr))] gap-1" aria-hidden="true">
                          {h.units.map((u) => (
                            <span key={u.n} className={`h-7 rounded flex items-center justify-center text-xs ${squareClass(u.done, u.n === h.next?.unit)}`}>
                              {u.done ? "✓" : u.n}
                            </span>
                          ))}
                        </span>
                      ) : (
                        <span className="block h-2 rounded-full bg-gold-tint overflow-hidden" aria-hidden="true">
                          <span className="block h-full rounded-full bg-gold-deep" style={{ width: `${(h.done / h.total) * 100}%` }} />
                        </span>
                      )}
                    </button>
                    </div>
                  </article>
                ))}
              </div>

              <h2 className="serif-heading lining-nums text-2xl font-bold text-gold-deep text-center mt-12 mb-3">Recently played</h2>
              <ul className="divide-y divide-brown/10 border-y border-brown/10">
                {(showAllRecent ? played : played.slice(0, RECENT_FIRST)).map(({ sefer, shiur, p }) => (
                  <ShiurRow key={shiur.id} sefer={sefer} shiur={shiur} p={p} playing={playingId === shiur.id} note={when(p)} onPlay={onPlay} />
                ))}
              </ul>
              <div className="flex flex-col sm:flex-row justify-center gap-3 mt-6">
                {played.length > RECENT_FIRST && (
                  <button onClick={() => setShowAllRecent((v) => !v)} className="min-h-11 sm:w-56 rounded-xl border border-amber text-brown font-semibold hover:bg-tan transition-colors">
                    {showAllRecent ? "Show less" : `Show all ${played.length}`}
                  </button>
                )}
                <Link href="/" className="min-h-11 sm:w-56 rounded-xl border border-amber text-brown font-semibold hover:bg-tan transition-colors flex items-center justify-center">Browse Shiurim</Link>
              </div>
            </>
          )}

          {/* ── One sefer: Continue, its perakim, the shiurim in the chosen perek ── */}
          {open && (
            <>
              <ContinueLine h={open} onCream progress={progress} playing={!!open.next && playingId === open.next.id} onPlay={onPlay} />
              {open.units.length > 0 && (
                <>
                  <div className="grid grid-cols-[repeat(auto-fill,minmax(2.75rem,1fr))] gap-2 mt-8">
                    {open.units.map((u) => (
                      <button key={u.n} onClick={() => pickUnit(u.n)} aria-pressed={u.n === shownUnit}
                        aria-label={`${open.sefer.unitWord} ${u.n}${u.done ? ", learned" : ""}${u.n === open.next?.unit ? ", holding here" : ""}`}
                        className={`relative h-11 rounded-lg text-[15px] transition-colors hover:border-brown ${squareClass(u.done, u.n === open.next?.unit)} ${u.n === shownUnit ? "ring-2 ring-amber-text ring-offset-2 ring-offset-cream" : ""}`}>
                        {u.n}
                        {u.done && <span className="absolute top-0 right-1 text-[10px]" aria-hidden="true">✓</span>}
                      </button>
                    ))}
                  </div>
                  {unit && (
                    <div ref={unitPanel} className="mt-8 scroll-mt-24 scroll-mb-32" aria-live="polite">
                      <h2 className="serif-heading lining-nums text-2xl font-bold text-gold-deep text-center mb-3">{open.sefer.unitWord} {unit.n}</h2>
                      <ul className="divide-y divide-brown/10 border-y border-brown/10">
                        {unit.shiurim.map((s) => <ShiurRow key={s.id} sefer={open.sefer} shiur={s} p={progress[s.id]} playing={playingId === s.id} onPlay={onPlay} />)}
                      </ul>
                    </div>
                  )}
                </>
              )}
              {loose.length > 0 && (
                <div className="mt-8">
                  {open.units.length > 0 && <h2 className="serif-heading lining-nums text-2xl font-bold text-gold-deep text-center mb-3">Also in this sefer</h2>}
                  <ul className="divide-y divide-brown/10 border-y border-brown/10">
                    {loose.map((s) => <ShiurRow key={s.id} sefer={open.sefer} shiur={s} p={progress[s.id]} playing={playingId === s.id} onPlay={onPlay} />)}
                  </ul>
                </div>
              )}
              <div className="mt-8 text-center">
                <Link href={`/shiurim/${open.sefer.slug}`} className="inline-flex items-center min-h-11 px-8 rounded-xl border border-amber text-brown font-semibold hover:bg-tan transition-colors">
                  All {open.total} shiurim
                </Link>
              </div>
            </>
          )}
        </div>
      </section>
      <AuthModal isOpen={showAuthModal} onClose={() => setShowAuthModal(false)} />
    </main>
  );
}
