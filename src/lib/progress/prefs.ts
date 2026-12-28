export interface ProgressPrefs {
  weeklyGoal: number;
  weekStart: 0 | 1;
  /** Badge ids already celebrated, so each one is announced once. */
  seenBadges: string[];
}

export const DEFAULT_PROGRESS_PREFS: ProgressPrefs = { weeklyGoal: 3, weekStart: 1, seenBadges: [] };

export function normalizeProgressPrefs(v: unknown): ProgressPrefs {
  const o = (v && typeof v === "object" ? v : {}) as Partial<ProgressPrefs>;
  const g = Number(o.weeklyGoal);
  return {
    weeklyGoal: Number.isFinite(g) ? Math.min(7, Math.max(1, Math.round(g))) : 3,
    weekStart: o.weekStart === 0 ? 0 : 1,
    seenBadges: Array.isArray(o.seenBadges) ? o.seenBadges.filter((s): s is string => typeof s === "string").slice(0, 500) : [],
  };
}
