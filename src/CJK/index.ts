#!/usr/bin/env -S npx tsx
import { existsSync, writeFileSync, mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { createInterface } from "node:readline/promises";
import { parseArgs } from "node:util";
import { Converter } from "opencc-js";
import { readCsv, writeCsv, type Row } from "./csv.ts";
import { type DictEntry, NOUN, keyOfChar, readDict } from "./dictEntry.ts";
import { commonChars, isIdc, isStrokes, strokesToKeys } from "./sinograms.ts";
import { chars, cpLen, cpSlice, cmp, fixed, isMain, padStart } from "./text.ts";
import type { Keystroke, Sinogram, SinogramComponent } from "./types/types.tsx";
import {
  isIn,
  keystroke,
  keystrokes,
  keystrokesByKey,
  lookup,
  sinogram,
  sinogramComponent,
  sinogramComponents,
  sinogramsByKey,
  sinograms,
} from "./glyph.ts";

export const DATA_DIR = fileURLToPath(new URL("../../data/", import.meta.url));
export const dataPath = (file: string): string => DATA_DIR + file;
export const OUTPUT_DIR = fileURLToPath(new URL("../../outputs/dicts/", import.meta.url));
export const outputPath = (file: string): string => OUTPUT_DIR + file;

const UNDOUBLED_UNITS = new Set(["9\\"]);

export function compressDuplications(s: string): string {
  s = s.replace(/(.{2,}|.)\1\1/gu, '$1"');
  s = s.replace(/(.{2,})\1/gu, (pair: string, unit: string) => UNDOUBLED_UNITS.has(unit) ? pair : unit + "2");
  return s;
}

export function loadCharDb(): { header: string[]; rows: Row[] } {
  return readCsv(dataPath("char_db.csv"));
}

function printHead(rows: Row[], columns: string[], n = 20): void {
  const body = rows.slice(0, n).map((row, i) => [String(i), ...columns.map(column => row[column] ?? "")]);
  const table = [["", ...columns], ...body];
  const widths = table[0].map((_, j) => Math.max(...table.map(r => cpLen(r[j]))));
  for (const r of table) console.log(r.map((v, j) => padStart(v, widths[j])).join("  "));
}

function showLongestKeys(dictPath: string, n = 10): void {
  const entries = readDict(dictPath).map(entry => ({ ...entry, length: cpLen(entry.key.replace(/[A-Z']/g, "")) }));

  const allKeys = new Map(entries.map(({ key, char }) => [key, char]));

  function makePrefix(key: string): string | null {
    const nonCaps = key.replace(/[A-Z']/g, "");
    if (cpLen(nonCaps) <= SKIP_GOAL) return null;
    const prefix = cpSlice(nonCaps, 0, 3);
    const m = key.match(/[^A-Z'][A-Z']*$/u);
    if (!m) return null;
    return prefix + SKIP_KEY + m[0];
  }

  entries.sort((a, b) => b.length - a.length || cmp(b.key, a.key) || cmp(b.char, a.char));
  for (const { length, key, char } of entries.slice(0, n)) {
    const prefix = makePrefix(key);
    let clash = "";
    if (prefix) {
      const clashing = [...allKeys].filter(([k]) => k !== key && makePrefix(k) === prefix);
      if (clashing.length) clash = " ⚠ clashes with " + clashing.map(([k, v]) => `${k}(${v})`).join(", ");
    }
    console.log(`${key}(${char})\t(${length})${prefix ? " → " + prefix : ""}${clash}`);
  }
}

function loadStrokeEncodings(): Map<string, string[]> {
  const encodings = new Map<string, string[]>();
  for (const row of readCsv(dataPath("stroke_encodings.csv")).rows) {
    const strokes = row.strokes.trim();
    const char = row.char.trim();
    if (strokes && char) {
      if (!encodings.has(strokes)) encodings.set(strokes, []);
      encodings.get(strokes)!.push(char);
    }
  }
  return encodings;
}

async function promptUserChoice(
  label: string,
  currentEncoding: string,
  newEncodingOptions: string[],
): Promise<string> {
  console.log(`\n🔥 CLASH DETECTED for char: '${label}'`);
  console.log(`Current encoding: '${currentEncoding}'`);
  console.log("New encoding options:");
  newEncodingOptions.forEach((option, i) => console.log(`  ${i + 1}. ${option}`));

  const rl = createInterface({ input: process.stdin, output: process.stdout });
  try {
    while (true) {
      const userInput = (await rl.question(
        `\nChoose option number (1-${newEncodingOptions.length}) or enter custom encoding in quotes: `)).trim();

      if (userInput.length >= 2 && /^(".*"|'.*')$/s.test(userInput)) return userInput.slice(1, -1);

      const choice = Number(userInput);
      if (!userInput || !Number.isInteger(choice)) {
        console.log("Please enter a valid number or quoted string.");
      } else if (choice >= 1 && choice <= newEncodingOptions.length) {
        return newEncodingOptions[choice - 1];
      } else {
        console.log(`Please enter a number between 1 and ${newEncodingOptions.length}, or a quoted string.`);
      }
    }
  } finally {
    rl.close();
  }
}

async function greedyEncode(strokes: string, encodings: Map<string, string[]>, label = "",
                            currentEncoding = "", interactive = false): Promise<string> {
  if (!strokes) return "";

  let result = "";
  let i = 0;
  const s: Keystroke[] = strokesToKeys(strokes);
  while (i < s.length) {
    let foundMatch = false;
    for (let length = s.length - i; length > 0; length--) {
      const substring = s.slice(i, i + length).join("");
      const matches = encodings.get(substring);
      if (matches) {
        const uniqueMatches = [...new Set(matches)];
        if (uniqueMatches.length === 1) {
          result += uniqueMatches[0];
        } else if (interactive && label && currentEncoding) {
          result += await promptUserChoice(label, currentEncoding, uniqueMatches);
        } else {
          result += "(" + uniqueMatches.join("/") + ")";
        }
        i += length;
        foundMatch = true;
        break;
      }
    }

    if (!foundMatch) {
      result += s[i];
      i += 1;
    }
  }

  return result;
}

async function genTokens(interactive = false): Promise<Row[]> {
  const encodings = loadStrokeEncodings();
  console.log(`Loaded ${encodings.size} stroke encodings`);

  const { header, rows: tokens } = readCsv(dataPath("token_db.csv"));

  for (const [idx, row] of tokens.entries()) {
    const strokes = row.strokes ?? "";
    const oldEncoding = row.encoding ?? "";
    const char = row.character || `Row ${idx}`;

    const tempEncoding = await greedyEncode(strokes, encodings);

    const hasClash = tempEncoding.includes("(") && tempEncoding.includes(")");
    const newEncoding = interactive && hasClash && oldEncoding !== tempEncoding
      ? await greedyEncode(strokes, encodings, char, oldEncoding, true)
      : tempEncoding;

    row.encoding = newEncoding;
    row.mismatch = oldEncoding !== newEncoding ? oldEncoding : "";
  }

  for (const column of ["encoding", "mismatch"]) {
    if (!header.includes(column)) header.push(column);
  }

  writeCsv(dataPath("show_me.csv"), header, tokens);
  console.log(`\nSaved results to ${dataPath("show_me.csv")} with ${tokens.length} rows`);

  const mismatched = tokens.filter(row => row.mismatch);
  const matches = tokens.length - mismatched.length;
  const share = fixed(matches / tokens.length * 100, 1);
  console.log(`Exact matches: ${matches}/${tokens.length} (${share}%)`);

  console.log("\nDifferences:");
  tokens.forEach((row, i) => {
    if (row.mismatch) console.log(`Row ${i}: Expected '${row.mismatch}' -> Actual '${row.encoding}'`);
  });

  return tokens;
}

const WHOLE_COMPONENTS = new Set(sinogramComponents(..."鼠弓己已巳也玉成重斗舟酉饣麻少"));

const BENDY_STROKES = new Set(sinogramComponents(..."乛𠃍㇍㇈𠃌㇇乙⺄𠄌𠃊乚𠃋㇂"));
const BENDY_KEY = keystroke("v");
const BENDY_KEY_OVERRIDES = new Map([[sinogramComponent("乙"), keystroke("1")]]);

const PLAIN_INSIDE_CHARS = new Set(sinogramComponents(..."廾䒑"));

const SHORT_FORMS = new Map([[sinogramComponent("几"), "/1"]]);
const SHORT_FORM_ABOVE = 5;

const COMPOSITION_REWRITES = new Map<string, string>([
  ["⿻丿土", "⿻土丿"],
  ["⿱𠃍一", "コ"],
  ["⿰𠄌丨", "⿰㇇丨"],
  ["⿰糹乛丨", "⿰糹⿰㇉丨"],
  ["⿻未丷", "⿻一⿻丷木"],
  ["⿴⿱⿱艹一八⿱一一", "⿳艹三八"],
  ["十⿴⿱冂一三", "十⿱目一"],
  ["十⿱⿴⿱冂一三八", "十⿳目一八"],
  ["⿳亠丷厂", "⿳亠䒑丿"],
  ["⿻一厶", "⿱亠厶"],
  ["⿻⿻𠃋一⿻𠃌八", "⿻⿻一𠃋小"],
  ["⿻𠃋⿱一亅", "⿻⿻一𠃋亅"],
  ["乛一乛一乛", "コ乛一乛"],
  ["⿸⿰𠄌コ⿻一㇂", "コ乛一乛"],
  ["⿱亠⿲丿⿰丨丨丶", "⿱亠⿲丿丨八"],
  ["⿻小丿", "⿻丿小"],
  ["丶丶一丨", "斗"],
  ["⿳𠃋𠃋㇀", "纟"],
  ["⿱⿽𠃋厶小", "糸"],
  ["⿱幺小", "糸"],
  ["⿱⿱⿰口口犬⿰口口", "⿱⿱⿰口口大⿰口口"],
  ["⿸丆𠃌", "⿱一刀"],
  ["⿻𠂉⿻㇀丨", "牛"],
  ["⿹⿺㇉一一", "⿱一⿺㇉一"],
  ["⿻乚丿", "匕"],
  ["⿱一丨乛一丨一乛丨", "⿱一⿶凵田"],
  ["⿶凵田", "⿶田凵"],
  ["⿰丿㇍", "几"],
  ["⿻二山", "⿻干凵"],
  ["⿹㇉丿", "⿹勹丿"],
  ["⿱丷⿱一廾", "⿱䒑廾"],
  ["⿺㇏㇇", "⿺㇇㇏"],
  ["⿺㇏丿", "人"],
  ["⿻一氺", "⿻十⿰二人"],
  ["曰", "日"],
  ["丶丶乛", "⿱丶冖"],
  ["⿱一⿱丿日", "⿱丆日"],
  ["⿺⺄⿱丿丶", "⿺⺄人"],
]);

function codeLength(encoding: string): number {
  return cpLen(encoding.replace(/[.)|_VAB⿰-⿿]/g, ""));
}

function updateEncoding(tokensPath: string, useStrokes: boolean): Row[] {
  const { header, rows: charRows } = loadCharDb();
  const tokens = readCsv(tokensPath).rows;

  const columnName = useStrokes ? "strokes" : "encoding";
  const charToCode = new Map<string, string>();
  for (const t of tokens) {
    if (t.character) charToCode.set(t.character, t[columnName]);
  }

  const tokenIds = new Map<string, SinogramComponent>();
  for (const { character: char, composition: comp } of charRows) {
    if (isIn(WHOLE_COMPONENTS, char) && charToCode.has(char) && comp && cpLen(comp) > 1) {
      tokenIds.set(comp, char);
    }
  }
  const contractions = [...tokenIds].sort((a, b) => cpLen(b[0]) - cpLen(a[0]));

  function rewriteComposition(composition: string): string {
    let rewritten = composition;
    for (const [from, to] of COMPOSITION_REWRITES) rewritten = rewritten.replaceAll(from, to);
    for (const [ids, char] of contractions) rewritten = rewritten.replaceAll(ids, char);
    return rewritten;
  }

  function replaceChars(original: string | undefined): string | undefined {
    if (!original) return undefined;
    const composition = rewriteComposition(original);
    const components = chars(composition).filter(c => !isIdc(c));

    const encode = (shortForms: ReadonlyMap<SinogramComponent, string>) => {
      let result = "";
      for (const char of composition) {
        const nextChar = isIn(BENDY_STROKES, char) && components.length > 1
          ? lookup(BENDY_KEY_OVERRIDES, char) ?? BENDY_KEY
          : lookup(shortForms, char) ?? charToCode.get(char) ?? char;
        const plainInside = isIn(PLAIN_INSIDE_CHARS, char) && components.length > 1;
        result += "." + (plainInside ? nextChar.replace(/'/g, "") : nextChar);
      }
      return result;
    };

    let result = encode(new Map());
    const hasShortForm = components.some(c => lookup(SHORT_FORMS, c) !== undefined);
    if (hasShortForm && codeLength(result) > SHORT_FORM_ABOVE) result = encode(SHORT_FORMS);
    return result;
  }

  for (const row of charRows) row.retokenized = replaceChars(row.composition) ?? "";
  for (const column of ["retokenized", "encoding"]) {
    if (!header.includes(column)) header.push(column);
  }

  function isTypeable(char: string | undefined): boolean {
    if (!char || cpLen(char) !== 1) return false;
    const cp = char.codePointAt(0)!;
    return !(cp < 0x80 || (cp >= 0x2e80 && cp <= 0x2fff) || (cp >= 0x31c0 && cp <= 0x31ef));
  }

  const known = new Set(charRows.map(r => r.character));
  for (const t of tokens) {
    if (!known.has(t.character) && isTypeable(t.character)) {
      known.add(t.character);
      charRows.push({ strokes: t.strokes, character: t.character, decomposition: "No steps" });
    }
  }

  for (const row of charRows) {
    const code = charToCode.get(row.character);
    if (row.decomposition === "No steps" && code !== undefined) {
      row.encoding = "." + code;
    }
  }

  for (const row of charRows) {
    if (row.retokenized) row.encoding = row.retokenized;
  }

  for (const row of charRows) {
    const code = charToCode.get(row.character);
    if (!row.retokenized && row.decomposition !== "No steps" && code !== undefined && isTypeable(row.character)) {
      row.encoding = "." + code;
    }
  }

  writeCsv(dataPath("char_db.csv"), header, charRows);

  return charRows;
}

function listDupes(dictPath: string): void {
  const encodingToChars = new Map<string, Sinogram[]>();
  for (const { key: encoding, char: character } of readDict(dictPath)) {
    if (!encodingToChars.has(encoding)) encodingToChars.set(encoding, []);
    encodingToChars.get(encoding)!.push(character);
  }

  let duplicatesFound = false;
  for (const [encoding, chars] of encodingToChars) {
    if (chars.length > 1) {
      duplicatesFound = true;
      console.log(`Encoding '${encoding}': ${chars.join(", ")}`);
    }
  }

  if (!duplicatesFound) console.log("No characters found with the same encoding");
}

export function keyComment(short: string, full: string): string {
  if (short === full) return short;
  const marker = short.endsWith("T") && full.endsWith("T") ? "T" : "";
  const [s, f] = [short.slice(0, short.length - marker.length), full.slice(0, full.length - marker.length)];
  if (f.startsWith(s)) return `${s}[${f.slice(s.length)}]${marker}`;
  return `${short} (${full})`;
}

const byKey = (a: DictEntry, b: DictEntry): number => cmp(a.key, b.key);

function writeDict(dictPath: string, entries: DictEntry[], comments: Map<Sinogram, string>): void {
  mkdirSync(OUTPUT_DIR, { recursive: true });
  const usage = charUsage();
  const singleKeyOf = new Map([...SINGLE_KEY_CHARS].map(([key, char]) => [char, key]));
  const typedElsewhere = ({ key, char }: DictEntry): number => {
    const single = singleKeyOf.get(char);
    return single !== undefined && single !== key ? 1 : 0;
  };
  const byFrequency = (a: DictEntry, b: DictEntry): number =>
    (usage.get(b.char) ?? 0) - (usage.get(a.char) ?? 0) || cmp(a.char, b.char);
  const traditional = ({ char }: DictEntry): number => (toSimplified(char) === char ? 0 : 1);
  const sorted = [...entries].sort((a, b) =>
    byKey(a, b) || typedElsewhere(a) - typedElsewhere(b) || traditional(a) - traditional(b) || byFrequency(a, b));
  const line = ({ key, char }: DictEntry) => `${key}\t${char}\t${NOUN}\t${comments.get(char) ?? key}\n`;
  writeFileSync(dictPath, sorted.map(line).join(""));
}

const LAYOUT_MARKERS = new Set(keystrokes("_|)O"));

export const SIDE_FORM = keystroke("_");
export const VERTICAL_FORM = keystroke("|");
const SIDE_SUFFIX = keystroke("=");
const toSimplified = Converter({ from: "t", to: "cn" });

export const VERTICAL_FORMS = new Set(sinogramComponents(..."艹冖罒亠丷䒑𠂉𠆢𭕄龶龴𥫗朩"));

interface RadicalAbbreviation {
  radical: SinogramComponent;
  code: string;
  abbreviation: string;
  markedOnly?: boolean;
  vertical?: SinogramComponent[];
}

type RadicalAbbreviationSpec = Omit<RadicalAbbreviation, "radical" | "vertical"> & {
  radical: string;
  vertical?: string[];
};

const radicalAbbreviation = ({ radical, vertical, ...rest }: RadicalAbbreviationSpec): RadicalAbbreviation => ({
  ...rest,
  radical: sinogramComponent(radical),
  vertical: vertical?.map(sinogramComponent),
});

const RADICAL_ABBREVIATION_SPECS: RadicalAbbreviationSpec[] = [
  { radical: "金", code: "ajh", abbreviation: "J" },
  { radical: "糸", code: "vdw", abbreviation: "wi" },
  { radical: "虫", code: "of\\", abbreviation: "oi" },
  { radical: "竹", code: "flfl", abbreviation: "f", vertical: ["⺮"] },
  { radical: "魚", code: "9u=", abbreviation: "9i" },
  { radical: "鳥", code: "9\\c", abbreviation: "/i" },
  { radical: "龍", code: "rva", abbreviation: "xi", markedOnly: true },
  { radical: "戊", code: "rva", abbreviation: "ri" },
  { radical: "鹿", code: "\\rvll=vjvj", abbreviation: "7i" },
  { radical: "鼠", code: "a=c=v\\\\v\\\\v", abbreviation: "0i" },
  { radical: "雨", code: "=nl4", abbreviation: "4i", vertical: ["⻗"] },
  { radical: "酉", code: "=ny==", abbreviation: "yi" },
  { radical: "髟", code: "r3d/3", abbreviation: "3i" },
  { radical: "齒", code: "ffua", abbreviation: "ui" },
  { radical: "食", code: "a\\c7a", abbreviation: "9l" },
  { radical: "虍", code: "fvj7", abbreviation: "fi" },
  { radical: "豸", code: "/\\\\/v//", abbreviation: "\\i" },
  { radical: "革", code: "h=o0", abbreviation: "hi" },
  { radical: "麻", code: "\\rmm", abbreviation: "mi" },
  { radical: "骨", code: "nvng", abbreviation: "ni" },
  { radical: "臣", code: "rclv", abbreviation: "ci" },
  { radical: "舟", code: "/g\\\\", abbreviation: "-i" },
];

export const RADICAL_ABBREVIATIONS: RadicalAbbreviation[] = RADICAL_ABBREVIATION_SPECS.map(radicalAbbreviation);

const OUTPUT_APOSTROPHES = new Set([
  "=m'",
  "j'",
  "b'",
  "bl'",
  "o'",
  "6'",
  "9\\'",
  "9\\''",
  "v/'",
  "cv'",
  "cv''",
  "g'",
]);

const OUTPUT_RENAMES = new Map<string, string>([
  ["r''", "x"],
  ["vf", "z"],
  ["-w", "s"],
  ["/=l=", "Q"],
  ["/=l", "Q"],
  ["/1", "Q"],
  ["/3", "/\""],
  ["v?", "1"],
  ["-v/", "C"],
  ["v/'", "`"],
  ["9\\'", "1"],
  ["9\\''", "1"],
  ["/v/", "qi"],
  ["vl", "d"],
  ["r=", "K"],
  ["o'", "W"],
  ["//", "X"],
  ["//r", "Xr"],
  ["b'", "si"],
  ["j'", "ji"],
  ["6'", "6i"],
  ["g'", "gi"],
  ["bl'", "bli"],
  ["=m'", "=mi"],
  ["=vvl", "Gi"],
]);

function outputCode(code: string): string {
  const base = code.replace(/[VABST]/g, "");
  const swap = (to: string) => code.includes(base) ? code.replace(base, to) : to + code.replace(/[^VABST]/g, "");
  const isMarked = /[ST]/.test(code);
  const abbreviation = RADICAL_ABBREVIATIONS
    .find(r => r.code === base && (!r.markedOnly || isMarked))?.abbreviation;
  if (abbreviation) return swap(abbreviation);
  const renamed = OUTPUT_RENAMES.get(base);
  if (renamed) return swap(renamed);
  return OUTPUT_APOSTROPHES.has(base) ? code : code.replace(/'/g, "");
}

export const outputCodes = (encoding: string): string =>
  abbreviateMultiToken(encoding.split(".").map(outputCode).join("."));

export const MULTI_TOKEN_ABBREVIATIONS: [RegExp, string][] = [
  [/(^|\.)o\.ff(?=\.|[VABST]*$)/g, "$1ii"],
  [/(^|\.)a-c=\.(?:\)\.)?n([VABST]*)(?=\.|$)/g, "$1wn$2"],
  [/(^|\.)\|\.\\\.r(?=\.|[VABST]*$)/g, "$1Y"],
  [/(^|\.)\|\.\|\.\/\.0\.o(?=\.|[VABST]*$)/g, "$1li"],
  [/(^|\.)\|\.\|\.\/\.6\._\.y\.d(?=\.|[VABST]*$)/g, "$1/C"],
];

function abbreviateMultiToken(encoding: string): string {
  for (const [pattern, abbreviation] of MULTI_TOKEN_ABBREVIATIONS) encoding = encoding.replace(pattern, abbreviation);
  return encoding;
}

export const CODE_KEYS = keystrokesByKey([
  ['"', "3"],
  [")", "O"],
  ["-", "2"],
  ["1", "s"],
  ["5", "w"],
  ["9", "g"],
  ["=", "-"],
  ["C", "c"],
  ["J", "v"],
  ["K", "5"],
  ["Q", "`"],
  ["W", "6"],
  ["X", "s"],
  ["Y", "0"],
  ["R", "k"],
  ["F", "1"],
  ["G", "\""],
  ["b", "e"],
  ["c", "p"],
  ["d", "q"],
  ["e", "b"],
  ["g", "9"],
  ["i", "d"],
  ["k", "i"],
  ["l", "i"],
  ["q", "k"],
  ["s", "5"],
  ["w", "y"],
  ["y", "l"],
]);

export const codeKeys = (code: string): string => [...code].map(k => lookup(CODE_KEYS, k) ?? k).join("");

export function canonicalCode(encoding: string): string {
  if (cpLen(encoding) <= 1) return encoding;
  const key = chars(encoding)[0] + cpSlice(encoding, 1).replace(/[)|_]/g, "");
  return key.replaceAll("===", "3").replaceAll("==", "-")
    .replace(/v\/(?!i)/g, "p")
    .replace(/c\/(?!i)/g, "p")
    .replace(/vv(?!i)/g, "5")
    .replace(/=v(?!i)/g, "7")
    .replace(/\\n(?!i)/g, "u")
    .replace(/4o(?!i)/g, "k")
    .replace(/ll(?!i)/g, "2")
    .replaceAll(FENCE, "");
}

export interface TypedUnit {
  unit: string;
  key: Keystroke;
  fencedBefore?: boolean;
}

export type Typer = (canonical: string, char?: Sinogram) => string;

const codeUnits = (code: string): TypedUnit[] => code.split(MERGE_FENCE).flatMap((part, partIndex) =>
  [...part].map((unit, index) => {
    const typed: TypedUnit = { unit, key: lookup(CODE_KEYS, unit) ?? keystroke(unit) };
    return partIndex > 0 && index === 0 ? { ...typed, fencedBefore: true } : typed;
  }));

export function typedUnits(canonical: string, char?: Sinogram): TypedUnit[] {
  const units = codeUnits(KEY_RULES.compress(canonical));
  return char !== undefined && SEQUENCE_MERGE_EXEMPT.has(char) ? units : mergeAtStart(mergeSequences(units));
}

export const START_MERGES = new Map<string, Keystroke>([
  ["2/2", keystroke("=")],
]);

function mergeAtStart(units: TypedUnit[]): TypedUnit[] {
  const lead = units[0] && isIn(LAYOUT_MARKERS, units[0].key) ? 1 : 0;
  for (const [sequence, target] of START_MERGES) {
    const merged = chars(OUTPUT_SEQUENCE_MERGES.get(sequence) ?? "");
    const matches = merged.length > 0
      && merged.every((_, index) => units[lead + index]?.unit === mergedUnitName(sequence, merged.join(""), index));
    if (matches) {
      const startUnit = { unit: `${sequence}→${target}`, key: target };
      return [...units.slice(0, lead), startUnit, ...units.slice(lead + merged.length)];
    }
  }
  return units;
}

export const joinUnits = (units: TypedUnit[]): string => units.map(({ key }) => key).join("");

const typedKeys: Typer = (canonical, char) => joinUnits(typedUnits(canonical, char));

export const normalizeKey = (encoding: string, char?: Sinogram): string => typedKeys(canonicalCode(encoding), char);

export const radicalEnd = (): Keystroke => keystroke(codeKeys("i"));

export function keyShapes(): Map<Keystroke, string> {
  const tokens = readCsv(dataPath("token_db.csv")).rows;
  const best = new Map<Keystroke, [string, number]>();
  for (const row of tokens) {
    if (!row.encoding || !row.character || isIdc(row.character)) continue;
    const bareCode = outputCodes("." + row.encoding).replace(/[VABST.]/g, "");
    const key = normalizeKey(bareCode);
    const score = (/[VAB']/.test(row.encoding) ? 0 : 1e9) + (parseFloat(row.count) || 0);
    const beatsBest = score > (lookup(best, key)?.[1] ?? -1);
    if (cpLen(key) === 1 && !isIn(LAYOUT_MARKERS, key) && beatsBest) best.set(keystroke(key), [row.character, score]);
  }
  const shapes = new Map([...best].map(([key, [token]]) => [key, token]));
  const setDefault = (key: string, shape: string): void => {
    if (lookup(shapes, key) === undefined) shapes.set(keystroke(key), shape);
  };
  shapes.set(keystroke("j"), "扌");
  shapes.set(radicalEnd(), "部");
  setDefault("v", "乛");
  setDefault("s", "乛乛");
  shapes.set(keystroke("T"), "繁");
  return shapes;
}

export const TERMINATOR = keystroke("=");
export const TERMINATED_LENGTHS = new Set([2, 3]);

export function addTerminators(entries: DictEntry[]): DictEntry[] {
  const taken = new Set(entries.map(({ key }) => key));
  return entries.map(({ key, char }) => {
    const marker = key.endsWith("T") ? "T" : "";
    const body = key.slice(0, key.length - marker.length);
    const open = TERMINATED_LENGTHS.has(cpLen(body)) && !/[_|=]$/.test(body)
      && !taken.has(body + TERMINATOR + marker);
    return { key: open ? body + TERMINATOR + marker : key, char };
  });
}

export const OUTPUT_SEQUENCE_MERGES = new Map<string, string>([
  ["j-", "1"],
  ["g\\", "w"],
  ["yd", "l"],
  ["2/2", "2d"],
  ["-nh", "-d"],
  ["r3i", "'d"],
  ["a-p-", "ed"],
  ["a\\q", "qd"],
  ["28x", "8d"],
  ["v22", "1d"],
  ["2ovi", "vd"],
  ["pv''", "`d"],
  ["tfa", "td"],
  ["pv'", "bd"],
  ["0-o", "cd"],
  ["qvi/", "sd"],
  ["p7a", "wd"],
  ["/3i3", "zd"],
  ["rp/a", "yd"],
  ["wi", "'"],
  ["/m", "\\"],
  ["2h", "\""],
  ["-nl-", "-d"],
]);

const SEQUENCE_MERGE_EXEMPT = new Set(sinograms("禾"));

const MERGE_BLOCKER = keystroke("d");

export const mergedUnitName = (sequence: string, target: string, index: number): string => {
  if (index === 0) return `${sequence}→${chars(target)[0]}`;
  return chars(target)[index] === MERGE_BLOCKER ? "i" : `${sequence}→${target}#${index}`;
};

function mergeSequence(units: TypedUnit[], sequence: string, target: string): TypedUnit[] {
  const wanted = chars(sequence);
  const merged: TypedUnit[] = [];
  const matchesAt = (at: number): boolean => wanted.every((key, offset) => units[at + offset]?.key === key
    && (offset === 0 || !units[at + offset].fencedBefore))
    && units[at + wanted.length]?.key !== MERGE_BLOCKER;
  let at = 0;
  while (at < units.length) {
    if (matchesAt(at)) {
      merged.push(...keystrokes(target).map((key, index) => ({ unit: mergedUnitName(sequence, target, index), key })));
      at += wanted.length;
    } else {
      merged.push(units[at]);
      at += 1;
    }
  }
  return merged;
}

const mergeSequences = (units: TypedUnit[]): TypedUnit[] => [...OUTPUT_SEQUENCE_MERGES].reduce(
  (merged, [sequence, target]) => mergeSequence(merged, sequence, target),
  units,
);

const FENCE = "\u0000";

const MERGE_FENCE = "\u0001";

const CROSS_TOKEN_MERGE_BLOCKS: [string, string][] = [["j", "="]];

const CROSS_TOKEN_CANONICAL_BLOCKS: [string, string][] = [["v", "/"]];

function fenceCrossTokenMerges(tokens: string[]): string[] {
  const base = (t: string) => t.replace(/[VABST]/g, "");
  const matches = (pairs: [string, string][], prev: string, next: string) => pairs
    .some(([end, start]) => prev.endsWith(end) && next.startsWith(start));
  const blocked = (prev: string, next: string) => matches(CROSS_TOKEN_MERGE_BLOCKS, prev, next);
  const fenced = (prev: string, next: string) => matches(CROSS_TOKEN_CANONICAL_BLOCKS, prev, next);
  const out: string[] = [];
  let prev = "";
  for (const token of tokens) {
    const b = base(token);
    if (!b || b === FENCE || isIn(LAYOUT_MARKERS, b)) {
      out.push(token);
      continue;
    }
    if (prev && blocked(prev, b)) out.push(MERGE_FENCE);
    if (prev && fenced(prev, b)) out.push(FENCE);
    out.push(token);
    prev = b;
  }
  return out;
}

function fenceHorizontals(tokens: string[]): string[] {
  const base = (t: string) => t.replace(/[VABST]/g, "");
  const out: string[] = [];
  let prev = "";
  for (const token of tokens) {
    const b = base(token);
    if (!b || isIn(LAYOUT_MARKERS, b)) {
      out.push(token);
      continue;
    }
    const lone = (x: string) => x === "=";
    const strokeThenLone = !lone(prev) && prev.endsWith("=") && lone(b);
    const loneThenStroke = lone(prev) && !lone(b) && b.startsWith("=");
    if (prev && (strokeThenLone || loneThenStroke)) out.push(FENCE);
    out.push(token);
    prev = b;
  }
  return out;
}

const DROP_MARKER_FOR = new Set(sinograms("化"));

export const KEY_RULES: { tokens?: (tokens: string[]) => string[]; compress: (key: string) => string } = {
  compress: compressDuplications,
};

export type Clashes = Map<string, string[]>;

function noteClash(clashes: Clashes | undefined, kind: string, line: string): void {
  if (!clashes) return;
  if (!clashes.has(kind)) clashes.set(kind, []);
  clashes.get(kind)!.push(line);
}

export function genDict(
  excludeS = false,
  excludeT = false,
  clashes?: Clashes,
  typer: Typer = typedKeys,
): DictEntry[] {
  const filteredRows = loadCharDb().rows.filter(row => row.encoding && row.encoding.trim());
  const bareKey = (row: Row) => canonicalCode(outputCodes(row.encoding.trim()).replace(/[VAB.ST]/g, ""));

  const simplifiedKeys = new Set(filteredRows.filter(row => row.encoding.includes("S")).map(bareKey));

  const codeOf = (row: Row) => {
    const codes = row.encoding.trim().split(".").filter(Boolean);
    return codes.length === 1 ? codes[0] : undefined;
  };
  const base = (code: string) => code.replace(/[VABST]/g, "");
  const plainCodes = new Set(filteredRows
    .map(codeOf)
    .filter(c => c !== undefined && !/[VAB]/.test(c))
    .map(c => base(c!)));
  const formOf = (row: Row): string | undefined => {
    const code = codeOf(row);
    if (!code || !plainCodes.has(base(code))) return undefined;
    if (code.includes("A")) return SIDE_FORM;
    if (code.includes("V") && isIn(VERTICAL_FORMS, row.character)) return VERTICAL_FORM;
    return undefined;
  };
  const simplifiedForms = new Set(filteredRows.filter(row => formOf(row) && row.encoding.includes("S"))
    .map(row => base(codeOf(row)!) + formOf(row)));
  const formEntries: DictEntry[] = [];
  for (const radical of RADICAL_ABBREVIATIONS) {
    const verticalKey = normalizeKey(radical.abbreviation) + VERTICAL_FORM;
    for (const form of radical.vertical ?? []) formEntries.push({ key: verticalKey, char: form });
  }

  const seenCompositionlessEncodings = new Set<string>();
  const compositionlessEncodingsWithDuplicates = new Set<string>();
  const initialDict = new Map<string, [Sinogram, boolean][]>();
  for (const row of filteredRows) {
    const tokens = fenceCrossTokenMerges(fenceHorizontals(outputCodes(row.encoding.trim()).split(".")));
    let encoding = (KEY_RULES.tokens ? KEY_RULES.tokens(tokens) : tokens).join(".").replace(/[VAB.]/g, "");

    if (excludeS && encoding.includes("T")) continue;
    if (excludeT && encoding.includes("S")) continue;

    if (excludeS) encoding = encoding.replace(/S/g, "");
    if (excludeT) encoding = encoding.replace(/T/g, "");

    const rawToken = row.encoding.trim().split(".").length - 1 === 1;
    const unmarkedTraditional = !excludeS && !excludeT && !rawToken && !encoding.includes("S")
      && !encoding.includes("T") && simplifiedKeys.has(bareKey(row));

    const marker = encoding.includes("T") || unmarkedTraditional ? "T" : "";
    encoding = canonicalCode(encoding.replace(/[ST]/g, "") + marker);

    const form = formOf(row);
    if (form) {
      const code = codeOf(row)!;
      const traditional = code.includes("T") || (!code.includes("S") && simplifiedForms.has(base(code) + form));
      if (excludeT && traditional) continue;
      const body = encoding.replace(/T$/, "");
      const formMarker = traditional && !excludeS ? "T" : "";
      const char = sinogram(row.character);
      formEntries.push({ key: typer(body, char) + form + formMarker, char });
      continue;
    }

    if (cpLen(encoding) > 1 && isIn(LAYOUT_MARKERS, chars(encoding)[0])) {
      const rest = cpSlice(encoding, 1);
      if (seenCompositionlessEncodings.has(rest)) {
        compositionlessEncodingsWithDuplicates.add(rest);
      } else {
        seenCompositionlessEncodings.add(rest);
      }
    }

    if (!initialDict.has(encoding)) initialDict.set(encoding, []);
    const variant = rawToken && [..."VAB"].some(m => row.encoding.includes(m));
    initialDict.get(encoding)!.push([sinogram(row.character), variant]);
  }

  const dropWinner = new Map<string, string>();
  for (const encoding of initialDict.keys()) {
    if (cpLen(encoding) <= 1 || !isIn(LAYOUT_MARKERS, chars(encoding)[0])) continue;
    if (initialDict.get(encoding)!.some(([c]) => DROP_MARKER_FOR.has(c))) {
      dropWinner.set(cpSlice(encoding, 1), encoding);
    }
  }

  const finalDict = new Map<string, [Sinogram, boolean, boolean][]>();
  const dropped = new Set<string>();
  for (const [encoding, characters] of initialDict) {
    let finalEncoding = encoding;
    const rest = cpSlice(encoding, 1);
    const head = chars(encoding)[0];
    const layoutMarker = cpLen(encoding) > 1 && isIn(LAYOUT_MARKERS, head) ? head : undefined;
    const restIsFree = !initialDict.has(rest)
      && (!compositionlessEncodingsWithDuplicates.has(rest) || dropWinner.get(rest) === encoding);
    if (layoutMarker === VERTICAL_FORM || (layoutMarker !== undefined && restIsFree)) {
      finalEncoding = rest;
      dropped.add(encoding);
    }

    if (!finalDict.has(finalEncoding)) finalDict.set(finalEncoding, []);
    const shortened = finalEncoding !== encoding;
    const withShortened = characters.map(([c, variant]): [Sinogram, boolean, boolean] => [c, variant, shortened]);
    finalDict.get(finalEncoding)!.push(...withShortened);
  }

  for (const entries of finalDict.values()) {
    entries.sort((a, b) => Number(b[1]) - Number(a[1]) || Number(b[2]) - Number(a[2]));
  }

  const entries: DictEntry[] = [];
  for (const [encoding, characters] of finalDict) {
    for (const [character] of characters) {
      entries.push({ key: sideSuffixed(typer(encoding, character)), char: character });
    }
  }
  entries.push(...formEntries);
  console.log(`Generated dict.txt with ${entries.length} entries`);
  const standalone = standaloneKeyed(entries);
  const result = addTerminators(markTraditionalClashes(standalone, traditionalChars(filteredRows)));
  if (clashes) noteMarkerClashes(clashes, initialDict, dropped, result);
  return result;
}

const STANDALONE_KEYS = new Map<Sinogram, string>([
  [sinogram("尸"), "p/"],
]);

function standaloneKeyed(entries: DictEntry[]): DictEntry[] {
  const owners = new Map(entries.map(({ key, char }) => [key, char]));
  for (const [char, key] of STANDALONE_KEYS) {
    const owner = owners.get(key);
    if (owner !== undefined && owner !== char) throw new Error(`STANDALONE_KEYS: ${key} for ${char} is ${owner}'s`);
  }
  return entries.map(({ key, char }) => ({
    key: STANDALONE_KEYS.get(char) ?? key,
    char,
  }));
}

function sideSuffixed(key: string): string {
  if (chars(key)[0] !== SIDE_FORM || cpLen(key) <= 1) return key;
  const body = cpSlice(key, 1);
  const marker = body.endsWith("T") ? "T" : "";
  const stem = body.slice(0, body.length - marker.length);
  return stem.endsWith(SIDE_SUFFIX) ? body : stem + SIDE_SUFFIX + marker;
}

const convertsCache = new Map<string, boolean>();
function convertsToSimplified(part: string): boolean {
  if (!convertsCache.has(part)) convertsCache.set(part, !isIdc(part) && toSimplified(part) !== part);
  return convertsCache.get(part)!;
}

function traditionalChars(rows: Row[]): Set<string> {
  const isTraditional = (row: Row) => chars(row.character + (row.composition ?? "")).some(convertsToSimplified);
  return new Set(rows.filter(isTraditional).map(row => row.character));
}

function markTraditionalClashes(entries: DictEntry[], traditional: Set<string>): DictEntry[] {
  const charsByKey = new Map<string, Set<string>>();
  for (const { key, char } of entries) charsByKey.set(key, (charsByKey.get(key) ?? new Set()).add(char));
  return entries.map(({ key, char }) => {
    if (key.endsWith(TRADITIONAL_MARKER)) return { key, char };
    const sharers = [...charsByKey.get(key)!];
    const simplified = toSimplified(char);
    const clashesWithSimplified = simplified !== char && sharers.includes(simplified);
    const losesToSimplified = traditional.has(char) && sharers.some(other => !traditional.has(other));
    return clashesWithSimplified || losesToSimplified ? { key: key + TRADITIONAL_MARKER, char } : { key, char };
  });
}

const CHARACTER_ALIASES: DictEntry[] = [
  { key: "2y", char: sinogram("示") },
];

function aliasEntries(typed: DictEntry[]): DictEntry[] {
  const taken = new Map(typed.map(({ key, char }) => [key, char]));
  for (const { key, char } of CHARACTER_ALIASES) {
    const owner = taken.get(key);
    if (owner !== undefined && owner !== char) throw new Error(`CHARACTER_ALIASES: ${key} for ${char} is ${owner}'s`);
  }
  return CHARACTER_ALIASES;
}

const LHS_SKIP_PREFIX = keystroke("d");
const LHS_SKIP_MIN_KEYS = 2;
const LHS_SKIP_MIN_CHAR_KEYS = 3;
const LEFT_RIGHT_LAYOUTS = new Set(["⿰", "⿲"]);
const THREE_PART_LAYOUT = "__";
const TOKEN_ARITY = new Map([
  ["|", 2],
  ["_", 2],
  [")", 2],
  [THREE_PART_LAYOUT, 3],
  ["||", 3],
]);

function subtreeEnd(tokens: string[], start: number): number {
  let open = 1;
  let index = start;
  while (open > 0 && index < tokens.length) {
    open += (TOKEN_ARITY.get(tokens[index]) ?? 0) - 1;
    index++;
  }
  return index;
}

function typedSubtree(tokens: string[], char: Sinogram, typer: Typer): string {
  const fenced = fenceCrossTokenMerges(fenceHorizontals(outputCodes("." + tokens.join(".")).split(".")));
  const joined = (KEY_RULES.tokens ? KEY_RULES.tokens(fenced) : fenced).join(".").replace(/[VAB.]/g, "");
  const marker = joined.includes("T") ? "T" : "";
  const key = typer(canonicalCode(joined.replace(/[ST]/g, "") + marker), char);
  return cpLen(key) > 1 && isIn(LAYOUT_MARKERS, chars(key)[0]) ? cpSlice(key, 1) : key;
}

export function lhsSkipEntries(
  typed: DictEntry[],
  usage: Map<Sinogram, number>,
  typer: Typer = typedKeys,
): DictEntry[] {
  const shortest = new Map<Sinogram, number>();
  for (const { key, char } of typed) shortest.set(char, Math.min(shortest.get(char) ?? Infinity, cpLen(key)));
  const typeable = new Set([...shortest]
    .filter(([, length]) => length >= LHS_SKIP_MIN_CHAR_KEYS)
    .map(([char]) => char));
  const seen = new Set<Sinogram>();
  const candidates: DictEntry[] = [];
  for (const row of loadCharDb().rows) {
    const encoding = row.encoding?.trim();
    const char = sinogram(row.character);
    if (!encoding || seen.has(char) || !typeable.has(char)) continue;
    if (!LEFT_RIGHT_LAYOUTS.has(chars(row.composition ?? "")[0])) continue;
    seen.add(char);
    const tokens = encoding.split(".").filter(Boolean);
    const lhsEnd = subtreeEnd(tokens, 1);
    if (cpLen(typedSubtree(tokens.slice(1, lhsEnd), char, typer)) < LHS_SKIP_MIN_KEYS) continue;
    const rest = tokens.slice(lhsEnd);
    const rhs = typedSubtree(tokens[0] === THREE_PART_LAYOUT ? ["_", ...rest] : rest, char, typer);
    if (rhs) candidates.push({ key: LHS_SKIP_PREFIX + rhs, char });
  }
  candidates.sort((a, b) => (usage.get(b.char) ?? 0) - (usage.get(a.char) ?? 0) || cmp(a.char, b.char));
  const taken = new Set(typed.map(({ key }) => key));
  const out: DictEntry[] = [];
  for (const { key, char } of candidates) {
    for (let length = 2; length <= cpLen(key); length++) {
      const prefix = cpSlice(key, 0, length);
      if (taken.has(prefix)) continue;
      taken.add(prefix);
      out.push({ key: prefix, char });
      break;
    }
  }
  return out;
}

function noteMarkerClashes(clashes: Clashes, initialDict: Map<string, [Sinogram, boolean][]>,
                           dropped: Set<string>, entries: DictEntry[]): void {
  const keyOf = keyOfChar(entries);
  const show = (encoding: string) => initialDict.get(encoding)!.map(([c]) => `${c} ${keyOf.get(c)}`).join(", ");
  const groups = new Map<string, string[]>();
  for (const encoding of initialDict.keys()) {
    if (cpLen(encoding) <= 1 || !isIn(LAYOUT_MARKERS, chars(encoding)[0])) continue;
    const rest = cpSlice(encoding, 1);
    groups.set(rest, [...(groups.get(rest) ?? []), encoding]);
  }
  for (const [rest, encodings] of groups) {
    const blocker = initialDict.has(rest);
    if (encodings.length < 2 && !blocker) continue;
    const winners = encodings.filter(e => dropped.has(e));
    const losers = encodings.filter(e => !dropped.has(e));
    const parts = [
      winners.length ? `${winners.map(show).join("; ")} dropped its marker` : "none dropped its marker",
      losers.length ? `kept: ${losers.map(show).join("; ")}` : "",
      blocker ? `(${show(rest)} has the bare key)` : "",
    ].filter(Boolean);
    noteClash(clashes, "Layout marker: keys that only differ by their leading marker", parts.join(" · "));
  }
}

export function shortenKeys(entries: DictEntry[], usage?: Map<Sinogram, number>): DictEntry[] {
  const groups = new Map<string, Map<string, DictEntry[]>>();
  for (const entry of entries) {
    const body = entry.key.replace(/[ST]+$/, "");
    const marker = entry.key.slice(body.length);
    if (!groups.has(body)) groups.set(body, new Map());
    const markers = groups.get(body)!;
    if (!markers.has(marker)) markers.set(marker, []);
    markers.get(marker)!.push(entry);
  }

  const taken = new Set(groups.keys());
  const prefixOf = new Map<string, string>();
  const singles = new Set(SINGLE_KEY_CHARS.values());
  const entryWeight = ({ char }: DictEntry) => (singles.has(char) ? 0 : usage?.get(char) ?? 0);
  const weight = (body: string) => Math.max(...[...groups.get(body)!.values()].flat().map(entryWeight));
  for (const body of [...groups.keys()].sort((a, b) => weight(b) - weight(a) || cpLen(b) - cpLen(a) || cmp(a, b))) {
    let chosen = body;
    const exact = /^.+[_|]/u.test(body);
    for (let length = 1; !exact && length < cpLen(body); length++) {
      const prefix = cpSlice(body, 0, length);
      if (!taken.has(prefix)) {
        chosen = prefix;
        break;
      }
    }
    if (chosen !== body) {
      taken.add(chosen);
      if ([...groups.get(body)!.keys()].every(m => m === "")) taken.delete(body);
    }
    prefixOf.set(body, chosen);
  }

  const shortened: DictEntry[] = [];
  for (const [body, markers] of groups) {
    for (const [marker, clashing] of markers) {
      for (const { char } of clashing) shortened.push({ key: prefixOf.get(body)! + marker, char });
    }
  }
  return shortened;
}

export const SKIP_KEY = keystroke("s");
export const SKIP_GOAL = 5;
export const SKIP_SHAPES: [number, number][] = [[3, 1], [2, 2]];

export function skipKeys(
  entries: DictEntry[],
  smol: DictEntry[],
  shapes = SKIP_SHAPES,
  clashes?: Clashes,
): DictEntry[] {
  const full = keyOfChar(entries);
  const taken = new Set(smol.map(({ key }) => key));
  let result = smol;
  for (const [before, after] of shapes) {
    const proposals = new Map<string, Sinogram[]>();
    for (const { key, char } of result) {
      if (cpLen(key) <= SKIP_GOAL) continue;
      const marker = full.get(char)!.endsWith("T") ? "T" : "";
      const body = chars(full.get(char)!.slice(0, full.get(char)!.length - marker.length));
      const skip = body.slice(0, before).join("") + SKIP_KEY + body.slice(-after).join("") + marker;
      if (body.length <= before + after + 1 || cpLen(skip) >= cpLen(key)) continue;
      if (!proposals.has(skip)) proposals.set(skip, []);
      proposals.get(skip)!.push(char);
    }
    const assigned = new Map<Sinogram, string>();
    const smolOwner = new Map(result.map(({ key, char }) => [key, char]));
    for (const [skip, owners] of proposals) {
      if (owners.length === 1 && !taken.has(skip)) {
        assigned.set(owners[0], skip);
        taken.add(skip);
      } else {
        const holder = smolOwner.get(skip) ?? [...assigned].find(([, k]) => k === skip)?.[0];
        const reason = owners.length > 1 ? `wanted by ${owners.join(", ")}` : `wanted by ${owners[0]}`;
        noteClash(clashes, `Skip key [${before}, ${after}]: nobody new gets it`,
          `${skip}: ${reason}${holder ? `, already ${holder}'s key` : ""}`);
      }
    }
    result = result.map(({ key, char }) => ({ key: assigned.get(char) ?? key, char }));
  }
  return result;
}

export const SINGLE_KEY_CHARS = sinogramsByKey([
  ["\"", "下"],
  ["1", "以"],
  ["3", "们"],
  ["5", "可"],
  ["p", "上"],
  ["s", "是"],
  ["y", "子"],
  ["z", "也"],
  ["-", "一"],
  ["/", "我"],
  ["\\", "和"],
  ["2", "就"],
  ["4", "对"],
  ["6", "国"],
  ["c", "这"],
  ["e", "时"],
  ["f", "生"],
  ["h", "着"],
  ["j", "于"],
  ["k", "大"],
  ["o", "中"],
  ["r", "不"],
  ["t", "地"],
  ["u", "出"],
  ["v", "了"],
  ["x", "在"],
  ["'", "那"],
  ["`", "为"],
  ["=", "个"],
  ["0", "得"],
  ["7", "能"],
  ["8", "到"],
  ["9", "有"],
  ["b", "自"],
  ["d", "要"],
  ["g", "你"],
  ["i", "他"],
  ["l", "说"],
  ["m", "来"],
  ["n", "而"],
  ["q", "会"],
  ["w", "的"],
]);

export const displacedKey = (key: string): string => key + TERMINATOR;

export function applySingleKeys(entries: DictEntry[], clashes?: Clashes): DictEntry[] {
  const single = (key: string) => lookup(SINGLE_KEY_CHARS, key) !== undefined;
  const moved = entries.map(({ key, char }) => ({ key: single(key) ? displacedKey(key) : key, char }));
  const taken = new Set(entries.map(({ key }) => key));
  for (const { key } of entries) {
    if (single(key) && taken.has(displacedKey(key))) {
      throw new Error(`SINGLE_KEY_CHARS: ${displacedKey(key)} is already a key`);
    }
  }
  for (const [key, single] of SINGLE_KEY_CHARS) {
    const owners = entries.filter(entry => entry.key === key).map(({ char }) => char);
    if (owners.length) {
      const kind = `Single key: the single-key char wins, the old owners move to key${TERMINATOR}`;
      noteClash(clashes, kind, `${key}: ${single} wins, ${owners.join(" ")} → ${displacedKey(key)}`);
    }
  }
  return [...moved, ...[...SINGLE_KEY_CHARS].map(([key, char]) => ({ key, char }))];
}

const TRADITIONAL_MARKER = keystroke("T");

const prefixEntries = (entries: DictEntry[], clashes?: Clashes): DictEntry[] =>
  skipKeys(entries, shortenKeys(entries, keyPriority()), SKIP_SHAPES, clashes);

let usageCache: Map<Sinogram, number> | undefined;
export function charUsage(): Map<Sinogram, number> {
  usageCache ??= new Map(loadCharDb().rows
    .filter(r => parseFloat(r.count) > 0)
    .map(r => [sinogram(r.character), parseFloat(r.count)]));
  return usageCache;
}

function priorityOf(row: Row): number {
  const count = parseFloat(row.count);
  if (count > 0) return count;
  const rank = parseFloat(row.freq_rank);
  return Number.isFinite(rank) ? -rank : 0;
}

let priorityCache: Map<Sinogram, number> | undefined;
export function keyPriority(): Map<Sinogram, number> {
  priorityCache ??= new Map(loadCharDb().rows
    .map((r): [Sinogram, number] => [sinogram(r.character), priorityOf(r)])
    .filter(([, priority]) => priority !== 0));
  return priorityCache;
}

export const smolEntries = (entries: DictEntry[]): DictEntry[] => applySingleKeys(prefixEntries(entries));

export function imeEntries(entries: DictEntry[], smol: DictEntry[]): DictEntry[] {
  const fullKeys = new Map<string, string[]>();
  for (const { key, char } of entries) fullKeys.set(char, [...(fullKeys.get(char) ?? []), key]);
  const owners = new Map<string, Set<string>>();
  for (const { key, char } of entries) owners.set(key, (owners.get(key) ?? new Set()).add(char));
  const extras = smol.filter(({ key, char }) => !(fullKeys.get(char) ?? []).some(full => full.startsWith(key)));
  const clashes = extras.filter(({ key, char }) => [...(owners.get(key) ?? [])].some(c => c !== char));
  if (clashes.length) {
    const listed = clashes.map(({ key, char }) => `${key} ${char}`).join(", ");
    throw new Error(`ime_dict: extra keys on other chars' full keys: ${listed}`);
  }
  return [...entries, ...extras];
}

function genPrefixDict(prefixes: DictEntry[], clashes?: Clashes): DictEntry[] {
  const shortened = applySingleKeys(prefixes, clashes);
  console.log(`Generated smol_dict.txt with ${shortened.length} entries`);
  return shortened;
}

function genStrokeDict(comments: Map<Sinogram, string>, excludeS = false, excludeT = false, clashes?: Clashes): void {
  const rank = (row: Row) => (row.freq_rank ? parseFloat(row.freq_rank) : Infinity);
  const rows = loadCharDb().rows
    .filter(row => isStrokes(row.strokes))
    .filter(row => !(excludeS && row.encoding.includes("T")) && !(excludeT && row.encoding.includes("S")))
    .sort((a, b) => rank(a) - rank(b));

  const entries = rows.map(row => ({
    key: codeKeys(strokesToKeys(row.strokes).join("")),
    char: sinogram(row.character),
  }));
  writeDict(outputPath("stroke_dict.txt"), entries, comments);
  noteSharedKeys(clashes, "stroke_dict.txt: shared stroke keys (all kept as candidates, commonest first)", entries);

  console.log(`Generated stroke_dict.txt with ${rows.length} entries`);
}

function noteSharedKeys(clashes: Clashes | undefined, kind: string, entries: DictEntry[]): void {
  const charsByKey = new Map<string, Sinogram[]>();
  for (const { key, char } of [...entries].sort(byKey)) charsByKey.set(key, [...(charsByKey.get(key) ?? []), char]);
  for (const [key, shared] of charsByKey) {
    if (shared.length > 1) noteClash(clashes, kind, `${key}: ${shared.join(" ")}`);
  }
}

function reportClashes(clashes: Clashes, clashesPath = outputPath("clashes.txt"), maxPrinted = 200): void {
  const out: string[] = [];
  for (const [kind, found] of clashes) {
    out.push(`\n${kind}: ${found.length}`, ...found.map(line => `  ${line}`));
    console.log(`\n⚠ ${kind}: ${found.length}`);
    if (found.length <= maxPrinted) {
      for (const line of found) console.log(`  ${line}`);
    } else {
      console.log(`  (too many to print; see ${clashesPath})`);
    }
  }
  writeFileSync(clashesPath, out.join("\n").trimStart() + "\n");
  console.log(`\nWrote ${clashesPath}`);
}

function checkCoverage(): void {
  const required = commonChars(loadCharDb().rows);
  for (const dictPath of [outputPath("smol_dict.txt"), outputPath("stroke_dict.txt")]) {
    const typeable = new Set(readDict(dictPath).map(({ char }) => char));
    const missing = [...required].filter(char => !typeable.has(char));
    console.log(`${dictPath}: ${typeable.size} chars, ${missing.length} common chars missing ${missing.join("")}`);
  }
}

function keyDrift(dictName: string, entries: DictEntry[]): string[] {
  const dictPath = outputPath(dictName);
  if (!existsSync(dictPath)) return [];
  const keysByChar = (dict: DictEntry[]): Map<Sinogram, string> => {
    const keys = new Map<Sinogram, string[]>();
    for (const { key, char } of dict) keys.set(char, [...(keys.get(char) ?? []), key]);
    return new Map([...keys].map(([char, list]) => [char, [...new Set(list)].sort(cmp).join(" ")]));
  };
  const before = keysByChar(readDict(dictPath));
  const after = keysByChar(entries);
  return [...before]
    .filter(([char, keys]) => after.get(char) !== keys)
    .map(([char, keys]) => `${dictName}: ${char} ${keys} -> ${after.get(char) ?? "(removed)"}`);
}

function reportDrift(drift: string[], accepted: boolean, maxPrinted = 60): void {
  if (!drift.length) return;
  const verdict = accepted ? "accepted" : "nothing written; rerun with --accept to keep them";
  console.log(`\n${drift.length} existing keys change (${verdict}):`);
  for (const line of drift.slice(0, maxPrinted)) console.log("  " + line);
  if (drift.length > maxPrinted) console.log(`  ... and ${drift.length - maxPrinted} more`);
}

async function main(): Promise<void> {
  const { values: args, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      t: { type: "boolean", default: false },
      s: { type: "boolean", default: false },
      tokens: { type: "string", default: dataPath("token_db.csv") },
      "use-strokes": { type: "boolean", default: false },
      dict: { type: "string", short: "d", default: outputPath("dict.txt") },
      interactive: { type: "boolean", short: "i", default: false },
      n: { type: "string", default: "10" },
      accept: { type: "boolean", default: false },
    },
  });
  if (positionals.length > 1) throw new Error(`unexpected arguments: ${positionals.slice(1).join(" ")}`);
  const count = Number(args.n);
  if (!Number.isInteger(count)) throw new Error(`-n must be an integer, got: ${args.n}`);
  const command = positionals[0];

  if (command === "gen-dict") {
    const clashes: Clashes = new Map();
    const entries = genDict(args.s, args.t, clashes);
    const prefixes = prefixEntries(entries, clashes);
    const shortened = genPrefixDict(prefixes, clashes);
    noteSharedKeys(clashes, "smol_dict.txt: shared keys (all kept as candidates)", shortened);
    const fullKeys = keyOfChar(entries);
    const comments = new Map(shortened.map(({ key, char }) => [char, keyComment(key, fullKeys.get(char)!)]));
    const skips = [...lhsSkipEntries(shortened, keyPriority()), ...aliasEntries(shortened)];
    const drift = [...keyDrift("dict.txt", entries), ...keyDrift("smol_dict.txt", [...shortened, ...skips])];
    reportDrift(drift, args.accept);
    if (drift.length && !args.accept) {
      process.exitCode = 1;
      return;
    }
    writeDict(outputPath("dict.txt"), entries, comments);
    writeDict(outputPath("smol_dict.txt"), [...shortened, ...skips], comments);
    writeDict(outputPath("ime_dict.txt"), [...applySingleKeys(imeEntries(entries, prefixes)), ...skips], comments);
    genStrokeDict(comments, args.s, args.t, clashes);
    reportClashes(clashes);
    if (!args.s && !args.t) checkCoverage();
  } else if (command === "show-dupes") {
    listDupes(args.dict!);
  } else if (command === "gen-tokens") {
    await genTokens(args.interactive);
  } else if (command === "show-longest") {
    showLongestKeys(args.dict!, count);
  } else if (command === "update-encoding") {
    const rows = updateEncoding(args.tokens!, args["use-strokes"]!);
    printHead(rows, ["character", "composition", "retokenized"]);
  } else {
    const { header, rows } = loadCharDb();
    console.log(`Loaded ${rows.length} characters`);
    printHead(rows, header);
  }
}

if (isMain(import.meta)) await main();
