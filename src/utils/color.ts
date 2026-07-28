/** Converts `#rrggbb` (or `#rgb`) plus an alpha 0–1 into an `rgba()` string. */
export function hexToRgba(hex: string, alpha: number): string {
  const normalised = hex.replace('#', '');
  const full =
    normalised.length === 3
      ? normalised
          .split('')
          .map((c) => c + c)
          .join('')
      : normalised;

  const int = Number.parseInt(full.slice(0, 6), 16);
  if (Number.isNaN(int)) return `rgba(0, 0, 0, ${alpha})`;

  const r = (int >> 16) & 255;
  const g = (int >> 8) & 255;
  const b = int & 255;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

/** Picks black or white text for a given background, by relative luminance. */
export function readableTextColor(hex: string): string {
  const normalised = hex.replace('#', '');
  const int = Number.parseInt(normalised.padEnd(6, '0').slice(0, 6), 16);
  if (Number.isNaN(int)) return '#ffffff';

  const r = ((int >> 16) & 255) / 255;
  const g = ((int >> 8) & 255) / 255;
  const b = (int & 255) / 255;
  const luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return luminance > 0.6 ? '#000000' : '#ffffff';
}

export function isValidHex(value: string): boolean {
  return /^#?([0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(value.trim());
}
