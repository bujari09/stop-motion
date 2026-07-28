/**
 * Natural (human) ordering: `frame2.jpg` sorts before `frame10.jpg`.
 *
 * `Intl.Collator` with `numeric: true` does exactly this and is significantly
 * faster than a hand-rolled chunk comparison for the 60-file case, so it is the
 * primary implementation. Directory prefixes are stripped first so that
 * `shots/frame2.png` still compares against `frame10.png` on the file name.
 */
const collator = new Intl.Collator(undefined, {
  numeric: true,
  sensitivity: 'base',
});

export function baseName(path: string): string {
  const normalised = path.replace(/\\/g, '/');
  const idx = normalised.lastIndexOf('/');
  return idx === -1 ? normalised : normalised.slice(idx + 1);
}

export function naturalCompare(a: string, b: string): number {
  return collator.compare(a, b);
}

/** Sorts by file name first, falling back to the full path for stability. */
export function naturalComparePaths(a: string, b: string): number {
  const byName = collator.compare(baseName(a), baseName(b));
  return byName !== 0 ? byName : collator.compare(a, b);
}

export function naturalSortBy<T>(items: T[], key: (item: T) => string): T[] {
  return [...items].sort((a, b) => naturalComparePaths(key(a), key(b)));
}
