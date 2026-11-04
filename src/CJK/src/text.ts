import { fileURLToPath } from "node:url";

// String and number helpers. Keys and chars can be astral (e.g. 𠃍), so lengths,
// slices and sorting work on code points, not UTF-16 units.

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

export const replaceAll = (s: string, from: string, to: string): string => s.split(from).join(to);

export const replaceFirst = (s: string, from: string, to: string): string => s.replace(from, () => to);

export function strip(s: string, set: string): string {
  let i = 0, j = s.length;
  while (i < j && set.includes(s[i])) i++;
  while (j > i && set.includes(s[j - 1])) j--;
  return s.slice(i, j);
}

export function lines(text: string): string[] {
  const out = text.split(/\r\n|\r|\n/);
  if (out[out.length - 1] === "") out.pop();
  return out;
}

export function linesKeepEnds(text: string): string[] {
  return text.replace(/\r\n?/g, "\n").match(/[^\n]*\n|[^\n]+$/g) ?? [];
}

export function fixed(x: number, digits: number): string {
  const neg = x < 0 || Object.is(x, -0);
  const a = Math.abs(x), scale = 10 ** digits, scaled = a * scale;
  let out: string;
  if (!Number.isInteger(scaled) && Number.isInteger(scaled * 2)) {
    let n = Math.floor(scaled);
    if (n % 2) n++;
    out = (n / scale).toFixed(digits);
  } else {
    out = a.toFixed(digits);
  }
  return neg ? "-" + out : out;
}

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

export function repr(s: string): string {
  const q = s.includes("'") && !s.includes('"') ? '"' : "'";
  let out = "";
  for (const c of s) {
    const cp = c.codePointAt(0)!;
    if (c === "\\") out += "\\\\";
    else if (c === q) out += "\\" + c;
    else if (c === "\n") out += "\\n";
    else if (c === "\r") out += "\\r";
    else if (c === "\t") out += "\\t";
    else if (cp < 0x20 || cp === 0x7f) out += "\\x" + cp.toString(16).padStart(2, "0");
    else out += c;
  }
  return q + out + q;
}

export const reprDict = (d: Map<string, string> | Record<string, string>): string =>
  "{" + Array.from(d instanceof Map ? d : Object.entries(d), ([k, v]) => `${repr(k)}: ${repr(v)}`).join(", ") + "}";

export function mostCommon<T>(items: Iterable<T>): [T, number][] {
  const counts = new Map<T, number>();
  for (const x of items) counts.set(x, (counts.get(x) ?? 0) + 1);
  return [...counts].sort((a, b) => b[1] - a[1]);
}

export const htmlEscape = (s: string): string =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;").replace(/'/g, "&#x27;");

export const xmlEscape = (s: string): string =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

export const isMain = (meta: ImportMeta): boolean => process.argv[1] === fileURLToPath(meta.url);
