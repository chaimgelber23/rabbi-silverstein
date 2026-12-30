export interface Shiur {
  id: string;
  title: string;
  audioUrl: string;
  duration: string;
  durationSeconds: number;
  pubDate: string;
  description: string;
  link: string;
  categoryId: string;
  subLevel1?: string;
  subLevel2?: string;
  isUncategorized?: boolean;
  navSection?: string;
  summary?: string;
  takeaway?: string;
}

export interface PlayerState {
  currentShiur: Shiur | null;
  isPlaying: boolean;
  currentTime: number;
  duration: number;
  playbackRate: number;
}

export type SortOrder = "newest" | "oldest";
export type NavType = "sequential" | "perek" | "topic" | "parsha";
export type SeriesGroup = string | null;

export interface SeriesDef {
  slug: string;
  name: string;
  description: string;
  patterns: RegExp[];
  group: SeriesGroup;
  navType: NavType;
  extractNav?: (shiur: Shiur) => { section?: string; detail?: string };
  sortDefault?: SortOrder;
  displayOrder?: number;
}

export interface SeriesStats {
  slug: string;
  name: string;
  description: string;
  group: SeriesGroup;
  episodeCount: number;
  latestDate: string;
  displayOrder?: number;
}

/** One shiur as My Learning needs it. `unit` is its perek (or shiur number). */
export interface LearningShiur {
  id: string;
  title: string;
  audioUrl: string;
  duration: string;
  durationSeconds: number;
  pubDate: string;
  unit: number | null;
}

/** One sefer in My Learning, with its shiurim in learning order. */
export interface LearningSefer {
  slug: string;
  name: string;
  groupLabel: string | null;
  unitWord: "Perek" | "Shiur" | null;
  shiurim: LearningShiur[];
}
