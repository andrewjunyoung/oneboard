import { Composition, SinogramData, Stroke, type Keystroke, type Pinyin, type Sinogram } from "./types/types.tsx";
import { keystroke, sinogram } from "./glyph.ts";
import { readCsv, type Row } from "./csv.ts";
import { chars } from "./text.ts";

export const STROKE_LETTERS: Record<string, Stroke> = {
  "-": Stroke.horizontal,
  i: Stroke.vertical,
  j: Stroke.lefted,
  l: Stroke.righted,
  v: Stroke.hooked,
};

export const STROKE_KEYS: Record<Stroke, Keystroke> = {
  [Stroke.horizontal]: keystroke("="),
  [Stroke.vertical]: keystroke("l"),
  [Stroke.lefted]: keystroke("/"),
  [Stroke.righted]: keystroke("\\"),
  [Stroke.hooked]: keystroke("v"),
};

export const isStrokes = (spelled: string | undefined): spelled is string => /^[-ijlv]+$/.test(spelled ?? "");

export const parseStrokes = (spelled: string): (Stroke | string)[] =>
  chars(spelled).map(c => STROKE_LETTERS[c] ?? c);

export const strokesToKeys = (spelled: string): Keystroke[] =>
  parseStrokes(spelled).map(s => (typeof s === "string" ? keystroke(s) : STROKE_KEYS[s]));

export const IDC_COMPOSITION: Record<string, Composition> = {
  "⿰": Composition.horizontal,
  "⿲": Composition.horizontal,
  "⿱": Composition.vertical,
  "⿳": Composition.vertical,
  "⿴": Composition.surrounded,
  "⿵": Composition.surrounded,
  "⿶": Composition.surrounded,
  "⿷": Composition.surrounded,
  "⿸": Composition.surrounded,
  "⿹": Composition.surrounded,
  "⿺": Composition.surrounded,
  "⿻": Composition.overlaid,
};

export const isIdc = (c: string): boolean => c.codePointAt(0)! >= 0x2ff0 && c.codePointAt(0)! <= 0x2fff;

export function toSinogramData(row: Row): SinogramData {
  const data = new SinogramData();
  data.output = sinogram(row.character);
  data.strokes = parseStrokes(row.strokes ?? "").filter((s): s is Stroke => typeof s !== "string");
  data.keystrokes = chars(row.encoding ?? "").filter(c => c !== ".").map(keystroke);
  data.pinyin = (row.pinyin_readings ?? "").split("/").filter(Boolean) as Pinyin[];
  return data;
}

export const loadSinograms = (charDb: string): SinogramData[] => readCsv(charDb).rows.map(toSinogramData);

function hanziIn(encoding: string, leads: [number, number], trails: [number, number][]): Sinogram[] {
  const decoder = new TextDecoder(encoding);
  const out: Sinogram[] = [];
  for (let lead = leads[0]; lead <= leads[1]; lead++) {
    for (const [first, last] of trails) {
      for (let trail = first; trail <= last; trail++) {
        const char = decoder.decode(new Uint8Array([lead, trail]));
        if (/^\p{Script=Han}$/u.test(char)) out.push(sinogram(char));
      }
    }
  }
  return out;
}

export function commonChars(charDbRows: Row[]): Set<Sinogram> {
  return new Set([
    ...charDbRows.filter(r => r.freq_rank).map(r => sinogram(r.character)),
    ...hanziIn("gb2312", [0xb0, 0xf7], [[0xa1, 0xfe]]),
    ...hanziIn("big5", [0xa4, 0xc6], [[0x40, 0x7e], [0xa1, 0xfe]]),
  ]);
}
