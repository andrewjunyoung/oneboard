import { fileURLToPath } from "node:url";

export const chars = (s: string): string[] => Array.from(s);

export const cpLen = (s: string): number => {
  let n = 0;
  for (const _ of s) n++;
  return n;
};

export const cpSlice = (s: string, start: number, end?: number): string =>
  chars(s).slice(start, end).join("");

export function cmp(a: string, b: string): number {
  const x = chars(a), y = chars(b);
  for (let i = 0; i < Math.min(x.length, y.length); i++) {
    const d = x[i].codePointAt(0)! - y[i].codePointAt(0)!;
    if (d) return d;
  }
  return x.length - y.length;
}

export function lines(text: string): string[] {
  const out = text.split(/\r\n|\r|\n/);
  if (out[out.length - 1] === "") out.pop();
  return out;
}

export const fixed = (x: number, digits: number): string => x.toFixed(digits);

export const signed = (x: number, digits: number): string => {
  const s = fixed(x, digits);
  return s.startsWith("-") ? s : "+" + s;
};

export const pct = (x: number, digits: number): string => fixed(x * 100, digits) + "%";

export function grouped(n: number): string {
  const [int, frac] = String(n).split(".");
  const g = int.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return frac === undefined ? g : `${g}.${frac}`;
}

export const padStart = (s: string, width: number): string => " ".repeat(Math.max(0, width - cpLen(s))) + s;
export const padEnd = (s: string, width: number): string => s + " ".repeat(Math.max(0, width - cpLen(s)));

export function mostCommon<T>(items: Iterable<T>): [T, number][] {
  const counts = new Map<T, number>();
  for (const x of items) counts.set(x, (counts.get(x) ?? 0) + 1);
  return [...counts].sort((a, b) => b[1] - a[1]);
}

export const xmlEscape = (s: string): string =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

export const isMain = (meta: ImportMeta): boolean => process.argv[1] === fileURLToPath(meta.url);
