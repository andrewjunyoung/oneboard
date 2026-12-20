import type { Keystroke, Sinogram, SinogramComponent } from "./types/types.tsx";

const HAN = /^\p{Script=Han}$/u;
const CJK_STROKE = /^[㇀-㇯]$/u;
const SHAPE_LOOKALIKES = new Set(["リ", "コ", "ユ", "ス", "ㄣ"]);
const PRINTABLE_ASCII = /^[\x21-\x7e]$/;

export const isSinogram = (s: string): s is Sinogram => HAN.test(s) || CJK_STROKE.test(s) || SHAPE_LOOKALIKES.has(s);

export const isSinogramComponent = (s: string): s is SinogramComponent => isSinogram(s);

export const isKeystroke = (s: string): s is Keystroke => PRINTABLE_ASCII.test(s);

function checked<T extends string>(s: string, guard: (s: string) => s is T, kind: string): T {
  if (!guard(s)) throw new Error(`not a ${kind}: ${JSON.stringify(s)}`);
  return s;
}

export const sinogram = (s: string): Sinogram => checked(s, isSinogram, "sinogram");

export const sinogramComponent = (s: string): SinogramComponent =>
  checked(s, isSinogramComponent, "sinogram component");

export const keystroke = (s: string): Keystroke => checked(s, isKeystroke, "keystroke");

export const sinograms = (...chars: string[]): Sinogram[] => chars.map(sinogram);

export const sinogramComponents = (...chars: string[]): SinogramComponent[] => chars.map(sinogramComponent);

export const keystrokes = (keys: string): Keystroke[] => Array.from(keys, keystroke);

export function isIn<T extends string>(set: ReadonlySet<T>, value: string): value is T {
  const wide: ReadonlySet<string> = set;
  return wide.has(value);
}

export function lookup<K extends string, V>(map: ReadonlyMap<K, V>, key: string): V | undefined {
  const wide: ReadonlyMap<string, V> = map;
  return wide.get(key);
}

export const sinogramsByKey = (pairs: [string, string][]): Map<Keystroke, Sinogram> =>
  new Map(pairs.map(([key, char]) => [keystroke(key), sinogram(char)]));

export const keystrokesByKey = (pairs: [string, string][]): Map<Keystroke, Keystroke> =>
  new Map(pairs.map(([from, to]) => [keystroke(from), keystroke(to)]));

export const keyedByComponent = <V>(pairs: [string, V][]): [SinogramComponent, V][] =>
  pairs.map(([char, value]) => [sinogramComponent(char), value]);
