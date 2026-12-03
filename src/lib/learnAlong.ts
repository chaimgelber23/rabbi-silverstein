// Learn along: the Bitachon Chabura shiurim that have steps and sources that follow the audio.
// Client-safe. The shiur data itself is loaded only on the server (learnAlongData.ts).
import { AVAILABLE } from "@/data/learn-along/bitachon-chabura/available";

export interface LearnAlongSource {
  label: string;
  /** Hebrew from Sefaria split around the Rav's words: [before, his words, after]. */
  he: [string, string, string];
  /** One line on why this source matters here. */
  why?: string;
  /** Sefaria's English, when Sefaria has one. */
  en?: string;
  /** Follow the Rav: his words where he quotes this source, its paragraph, and the second he says them. */
  cue?: string;
  para?: number;
  at?: number;
}

/** A picture for a big moment, the same four kinds as the interactive pages. */
export type LearnAlongVisual =
  | { type: "pairs"; title: string; rows: { a: string; b: string; ref?: string }[] }
  | { type: "compare"; title: string; left: { title: string; items: string[] }; right: { title: string; items: string[] } }
  | { type: "list"; title: string; items: string[] }
  | { type: "timeline"; title: string; items: { label: string; sub?: string }[] };

export interface LearnAlongStep {
  start: number;
  kind: string;
  label: string;
  rav: string[];
  sources: LearnAlongSource[];
  visual?: LearnAlongVisual;
  /** Real start of each paragraph (seconds), from the timed transcript. */
  para_t?: number[];
  /** Per paragraph: [character offset, start second] of each sentence. */
  sent_t?: [number, number][][];
}

export interface LearnAlongShiur {
  n: number;
  steps: LearnAlongStep[];
  glossary: { term: string; title: string; meaning: string }[];
  quiz: { q: string; a: string; step: number }[];
}

/** "Bitachon Shiur 19 | ..." -> 19. The feed sometimes spells it "Shuir". */
export function bitachonChaburaNumber(title: string): number | null {
  const m = title.match(/^Bitachon\s+Sh(?:iu|ui)r\s*(\d+)\b/i);
  return m ? Number(m[1]) : null;
}

export function hasLearnAlong(title: string): boolean {
  const n = bitachonChaburaNumber(title);
  return n !== null && AVAILABLE.includes(n);
}

/** Address of a shiur page. Learn-along shiurim get a readable one to share ("/shiurim/bitachon-chabura/shiur-6");
 *  the rest keep the feed id. */
export function shiurHref(slug: string, shiur: { id: string; title: string }): string {
  const n = bitachonChaburaNumber(shiur.title);
  if (n !== null && AVAILABLE.includes(n)) return `/shiurim/${slug}/shiur-${n}`;
  return `/shiurim/${slug}/${encodeURIComponent(shiur.id)}`;
}

/** "shiur-6" -> 6 (the readable address); a feed id -> null. */
export function learnAlongNumberFromPath(segment: string): number | null {
  const m = segment.match(/^shiur-(\d+)$/);
  return m ? Number(m[1]) : null;
}
