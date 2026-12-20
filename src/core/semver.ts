// mktg - Shared semver comparison helpers (zero external deps)

/** Parse a version string into numeric segments, stripping leading `v` and prerelease/build suffixes. */
export const parseSemver = (raw: string): readonly number[] => {
  const normalized = raw.trim().replace(/^v/i, "").split(/[-+]/)[0]!;
  if (!normalized) return [];
  const parts = normalized.split(".");
  const nums: number[] = [];
  for (const part of parts) {
    if (!/^\d+$/.test(part)) return [];
    nums.push(Number.parseInt(part, 10));
  }
  return nums;
};

/**
 * Compare two semver strings:
 *   negative if a < b
 *   0        if a === b
 *   positive if a > b
 * Strips leading "v" and `-prerelease` / `+build` suffixes; falls back to
 * lexicographic compare on malformed tags rather than throwing.
 */
export const compareSemver = (a: string, b: string): number => {
  const norm = (s: string): string => s.trim().replace(/^v/i, "").split(/[-+]/)[0]!;
  const av = parseSemver(a);
  const bv = parseSemver(b);
  if (av.length === 0 || bv.length === 0) {
    return norm(a).localeCompare(norm(b));
  }
  const len = Math.max(av.length, bv.length);
  for (let i = 0; i < len; i++) {
    const x = av[i] ?? 0;
    const y = bv[i] ?? 0;
    if (x !== y) return x - y;
  }
  return 0;
};

/** Return true when `candidate` is strictly newer than `current`. */
export const isNewerSemver = (candidate: string, current: string): boolean =>
  compareSemver(candidate, current) > 0;
