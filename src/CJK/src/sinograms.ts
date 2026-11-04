// Bridges char_db.csv rows and the shared types in types/types.tsx.
import { Composition, SinogramData, Stroke, type keystroke, type Pinyin, type Sinogram } from "./types/types.tsx";
import { readCsv, type Row } from "./csv.ts";
import { chars } from "./text.ts";

// How each stroke is spelled in the `strokes` columns of char_db and token_db.
export const STROKE_LETTERS: Record<string, Stroke> = {
  "-": Stroke.horizontal,  // 一
  i: Stroke.vertical,      // 丨
  j: Stroke.lefted,        // 丿
  l: Stroke.righted,       // 丶
  v: Stroke.hooked,        // 乛 and other turning strokes
};

// The key each stroke is typed with.
export const STROKE_KEYS: Record<Stroke, keystroke> = {
  [Stroke.horizontal]: "=",
  [Stroke.vertical]: "l",
  [Stroke.lefted]: "/",
  [Stroke.righted]: "\\",
  [Stroke.hooked]: "v",
};

/** Whether a strokes cell is purely strokes, not blank or holding encoding markers. */
export const isStrokes = (spelled: string | undefined): spelled is string => /^[-ijlv]+$/.test(spelled ?? "");

/** Spelled strokes as Strokes, keeping anything that isn't a stroke letter as-is. */
export const parseStrokes = (spelled: string): (Stroke | string)[] =>
  chars(spelled).map(c => STROKE_LETTERS[c] ?? c);

/** Spelled strokes as the keys they're typed with; non-stroke letters pass through. */
export const strokesToKeys = (spelled: string): keystroke[] =>
  parseStrokes(spelled).map(s => (typeof s === "string" ? s : STROKE_KEYS[s]));

// Ideographic description characters, by how they arrange their components.
export const IDC_COMPOSITION: Record<string, Composition> = {
  "⿰": Composition.horizontal, "⿲": Composition.horizontal,
  "⿱": Composition.vertical, "⿳": Composition.vertical,
  "⿴": Composition.surrounded, "⿵": Composition.surrounded, "⿶": Composition.surrounded,
  "⿷": Composition.surrounded, "⿸": Composition.surrounded, "⿹": Composition.surrounded,
  "⿺": Composition.surrounded,
  "⿻": Composition.overlaid,
};

/** Any ideographic description character (U+2FF0..U+2FFF), including ones with no Composition. */
export const isIdc = (c: string): boolean => c.codePointAt(0)! >= 0x2ff0 && c.codePointAt(0)! <= 0x2fff;

/** A char_db row as SinogramData. Strokes that aren't one of the five are dropped. */
export function toSinogramData(row: Row): SinogramData {
  const data = new SinogramData();
  data.output = row.character as Sinogram;
  data.strokes = parseStrokes(row.strokes ?? "").filter((s): s is Stroke => typeof s !== "string");
  data.keystrokes = chars(row.encoding ?? "").filter(c => c !== ".");
  data.pinyin = (row.pinyin_readings ?? "").split("/").filter(Boolean) as Pinyin[];
  return data;
}

export const loadSinograms = (charDb: string): SinogramData[] => readCsv(charDb).rows.map(toSinogramData);

/** Double-byte hanzi in an encoding's [lead, trail] byte ranges. */
function hanziIn(encoding: string, leads: [number, number], trails: [number, number][]): Sinogram[] {
  const decoder = new TextDecoder(encoding);
  const out: Sinogram[] = [];
  for (let lead = leads[0]; lead <= leads[1]; lead++) {
    for (const [first, last] of trails) {
      for (let trail = first; trail <= last; trail++) {
        const char = decoder.decode(new Uint8Array([lead, trail]));
        if (/^\p{Script=Han}$/u.test(char)) out.push(char);
      }
    }
  }
  return out;
}

/** Chars every dict must be able to type: all ranked chars, GB2312, and Big5 level 1. */
export function commonChars(charDbRows: Row[]): Set<Sinogram> {
  return new Set([
    ...charDbRows.filter(r => r.freq_rank).map(r => r.character),
    ...hanziIn("gb2312", [0xb0, 0xf7], [[0xa1, 0xfe]]),
    ...hanziIn("big5", [0xa4, 0xc6], [[0x40, 0x7e], [0xa1, 0xfe]]),
  ]);
}
