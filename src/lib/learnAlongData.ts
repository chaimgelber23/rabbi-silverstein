// Server-only: imported by the shiur page so only that one shiur's data reaches the browser.
import { BITACHON_CHABURA } from "@/data/learn-along/bitachon-chabura";
import { bitachonChaburaNumber, type LearnAlongShiur } from "./learnAlong";

export function getLearnAlong(title: string): LearnAlongShiur | null {
  const n = bitachonChaburaNumber(title);
  return n === null ? null : BITACHON_CHABURA[n] ?? null;
}
