// Learn along: the Bitachon Chabura shiurim that have steps and sources that follow the audio.
// Client-safe. The shiur data itself is loaded only on the server (learnAlongData.ts).
import { AVAILABLE } from "@/data/learn-along/bitachon-chabura/available";

export interface LearnAlongSource {
  label: string;
  /** Hebrew from Sefaria split around the Rav's words: [before, his words, after]. */
  he: [string, string, string];
  /** Sefaria's English, when Sefaria has one. */
  en?: string;
}

export interface LearnAlongStep {
  start: number;
  kind: string;
  label: string;
  rav: string[];
  sources: LearnAlongSource[];
}

export interface LearnAlongShiur {
  n: number;
  steps: LearnAlongStep[];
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
