export type Rgba = [number, number, number, number];

export function parseColor(value: string): Rgba | null {
  const match = value.match(/rgba?\(([^)]+)\)/);
  if (!match) return null;
  const parts = match[1]!.split(/[\s,/]+/).filter(Boolean).map(Number);
  if (parts.length < 3 || parts.some((part) => Number.isNaN(part))) return null;
  return [parts[0]!, parts[1]!, parts[2]!, parts[3] ?? 1];
}

const relativeLuminance = ([r, g, b]: Rgba): number => {
  const linear = (channel: number): number => {
    const value = Math.round(channel) / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b);
};
export const contrast = (a: Rgba, b: Rgba): number => {
  const first = relativeLuminance(a), second = relativeLuminance(b);
  return (Math.max(first, second) + 0.05) / (Math.min(first, second) + 0.05);
};
const black: Rgba = [0, 0, 0, 1];
export const white: Rgba = [255, 255, 255, 1];
export const neutral = (surface: Rgba): Rgba => contrast(black, surface) >= contrast(white, surface) ? black : white;

export function hasTextContrast(candidate: Rgba, background: Rgba): boolean {
  return candidate[3] > 0.95 && contrast(candidate, background) >= 4.5;
}
