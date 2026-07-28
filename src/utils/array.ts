/** Immutably moves an item from one index to another. */
export function moveItem<T>(items: T[], from: number, to: number): T[] {
  if (from === to || from < 0 || from >= items.length) return items;
  const next = [...items];
  const [moved] = next.splice(from, 1);
  next.splice(Math.max(0, Math.min(next.length, to)), 0, moved);
  return next;
}

/**
 * Moves several items (identified by index) so they land contiguously at
 * `to`, preserving their relative order. Used for multi-select drag & drop.
 */
export function moveItems<T>(items: T[], indices: number[], to: number): T[] {
  const sorted = [...new Set(indices)].sort((a, b) => a - b);
  if (sorted.length === 0) return items;

  const moving = sorted.map((i) => items[i]).filter(Boolean);
  const rest = items.filter((_, i) => !sorted.includes(i));
  // How many extracted items sat before the drop target — the insertion point
  // shifts left by that amount once they are removed.
  const before = sorted.filter((i) => i < to).length;
  const insertAt = Math.max(0, Math.min(rest.length, to - before));

  return [...rest.slice(0, insertAt), ...moving, ...rest.slice(insertAt)];
}

export function insertAt<T>(items: T[], index: number, ...values: T[]): T[] {
  const next = [...items];
  next.splice(Math.max(0, Math.min(next.length, index)), 0, ...values);
  return next;
}

/** Fisher–Yates shuffle (immutable). */
export function shuffle<T>(items: T[]): T[] {
  const next = [...items];
  for (let i = next.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [next[i], next[j]] = [next[j], next[i]];
  }
  return next;
}

export function toggle<T>(items: T[], value: T): T[] {
  return items.includes(value) ? items.filter((item) => item !== value) : [...items, value];
}

/** Inclusive index range, in either direction. */
export function range(from: number, to: number): number[] {
  const [start, end] = from <= to ? [from, to] : [to, from];
  return Array.from({ length: end - start + 1 }, (_, i) => start + i);
}

export function arraysEqual<T>(a: readonly T[], b: readonly T[]): boolean {
  return a.length === b.length && a.every((value, i) => value === b[i]);
}
