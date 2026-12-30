import { fetchAllShiurim } from "./shiurim";
import { getAllSeriesWithCustom, getAllGroupsWithCustom } from "./seriesConfigServer";
import { bitachonChaburaNumber } from "./learnAlong";
import type { LearningSefer, LearningShiur, SeriesDef, Shiur } from "./types";

/** The perek (or shiur number) a shiur belongs to, for the squares in My Learning. */
function unitNumber(series: SeriesDef, shiur: Shiur): number | null {
  if (series.slug === "bitachon-chabura") return bitachonChaburaNumber(shiur.title);
  const section = series.extractNav?.(shiur).section;
  const m = (series.extractNav ? section : shiur.title)?.match(/Perek\s+(\d+)/i);
  return m ? Number(m[1]) : null;
}

/**
 * Every sefer with its shiurim in learning order. Each shiur is in exactly one
 * sefer (first match wins, as in matchTitleToSeries), so a shiur counts for its
 * own sefer no matter which page it was played from.
 */
export async function getLearningSefarim(): Promise<LearningSefer[]> {
  const [all, series, groups] = await Promise.all([
    fetchAllShiurim(),
    getAllSeriesWithCustom(),
    getAllGroupsWithCustom(),
  ]);
  const real = series.filter((s) => s.slug !== "other");
  const slugs = new Set(real.map((s) => s.slug));
  const buckets = new Map<string, Shiur[]>();

  for (const shiur of all) {
    const home =
      (slugs.has(shiur.categoryId) && real.find((s) => s.slug === shiur.categoryId)) ||
      real.find((s) => s.patterns.some((p) => p.test(shiur.title)));
    const slug = home ? home.slug : "other";
    buckets.set(slug, [...(buckets.get(slug) || []), shiur]);
  }

  const sefarim: LearningSefer[] = [];
  for (const s of [...real, ...series.filter((x) => x.slug === "other")]) {
    const mine = buckets.get(s.slug);
    if (!mine) continue;
    const shiurim: LearningShiur[] = mine
      .map((x) => ({
        id: x.id, title: x.title, audioUrl: x.audioUrl, duration: x.duration,
        durationSeconds: x.durationSeconds, pubDate: x.pubDate,
        unit: s.slug === "other" ? null : unitNumber(s, x),
      }))
      .sort((a, b) => new Date(a.pubDate).getTime() - new Date(b.pubDate).getTime());

    // Squares only where the shiurim really go by number.
    const numbered = shiurim.filter((x) => x.unit !== null);
    const units = new Set(numbered.map((x) => x.unit)).size;
    const hasUnits = units >= 4 && numbered.length >= shiurim.length * 0.75;
    if (hasUnits) {
      // Introductions stay first; the rest go by perek, then by date.
      shiurim.sort((a, b) => (a.unit ?? 0) - (b.unit ?? 0));
    } else {
      shiurim.forEach((x) => { x.unit = null; });
    }

    const group = s.group ? (groups as Record<string, { label: string }>)[s.group] : undefined;
    sefarim.push({
      slug: s.slug,
      name: s.slug === "other" ? "Other shiurim" : s.name,
      groupLabel: group && !s.name.includes(group.label) ? group.label : null,
      unitWord: hasUnits ? (s.slug === "bitachon-chabura" ? "Shiur" : "Perek") : null,
      shiurim,
    });
  }
  return sefarim;
}
