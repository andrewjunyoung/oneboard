#!/usr/bin/env -S npx tsx
import { readFileSync, writeFileSync, existsSync, mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { createInterface } from "node:readline/promises";
import { parseArgs } from "node:util";
import { readCsv, writeCsv, isNA, pdStr, type Row } from "./csv.ts";
import { commonChars, isIdc, isStrokes, strokesToKeys } from "./sinograms.ts";
import { chars, cpLen, cpSlice, cmp, replaceAll, fixed, isMain, lines, padStart } from "./text.ts";
import type { keystroke, Sinogram } from "./types/types.tsx";

export const DATA_DIR = fileURLToPath(new URL("../../data/", import.meta.url));
export const dataPath = (file: string): string => DATA_DIR + file;
export const OUTPUT_DIR = fileURLToPath(new URL("../../outputs/dicts/", import.meta.url));
export const outputPath = (file: string): string => OUTPUT_DIR + file;

export function compressDuplications(s: string): string {
  s = s.replace(/(.{2,}|.)\1\1/gu, '$1"');
  s = s.replace(/(.{2,})\1/gu, (_, unit) => unit + "2");
  return s;
}

export function loadCharDb(): { header: string[]; rows: Row[] } {
  return readCsv(dataPath("char_db.csv"));
}

function printHead(rows: Row[], columns: string[], n = 20): void {
  const cell = (v: string | undefined) => (isNA(v) ? "NaN" : v);
  const table = [["", ...columns], ...rows.slice(0, n).map((r, i) => [String(i), ...columns.map(c => cell(r[c]))])];
  const widths = table[0].map((_, j) => Math.max(...table.map(r => cpLen(r[j]))));
  for (const r of table) console.log(r.map((v, j) => padStart(v, widths[j])).join("  "));
}

function readDictEntries(dictPath: string): string[][] {
  return lines(readFileSync(dictPath, "utf-8"))
    .map(line => line.trim().split("\t"))
    .filter(parts => parts.length >= 2);
}

function showLongestKeys(dictPath: string, n = 10): void {
  const entries: [number, string, string][] = readDictEntries(dictPath)
    .map(([key, char]) => [cpLen(key.replace(/[A-Z']/g, "")), key, char]);

  const allKeys = new Map(entries.map(([, key, char]) => [key, char]));

  function makePrefix(key: string): string | null {
    const nonCaps = key.replace(/[A-Z']/g, "");
    if (cpLen(nonCaps) <= SKIP_GOAL) return null;
    const prefix = cpSlice(nonCaps, 0, 3);
    const m = key.match(/[^A-Z'][A-Z']*$/u);
    if (!m) return null;
    return prefix + SKIP_KEY + m[0];
  }

  entries.sort((a, b) => b[0] - a[0] || cmp(b[1], a[1]) || cmp(b[2], a[2]));
  for (const [length, key, char] of entries.slice(0, n)) {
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
  char: Sinogram,
  currentEncoding: string,
  newEncodingOptions: string[],
): Promise<string> {
  console.log(`\n🔥 CLASH DETECTED for char: '${char}'`);
  console.log(`Current encoding: '${currentEncoding}'`);
  console.log("New encoding options:");
  newEncodingOptions.forEach((option, i) => console.log(`  ${i + 1}. ${option}`));

  const rl = createInterface({ input: process.stdin, output: process.stdout });
  try {
    while (true) {
      const userInput = (await rl.question(
        `\nChoose option number (1-${newEncodingOptions.length}) or enter custom encoding in quotes: `)).trim();

      if (userInput.length >= 2 && /^(".*"|'.*')$/s.test(userInput)) return userInput.slice(1, -1);

      const choice = /^\s*[+-]?\d+\s*$/.test(userInput) ? parseInt(userInput, 10) : NaN;
      if (Number.isNaN(choice)) {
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

async function greedyEncode(strokes: string, encodings: Map<string, string[]>, char: Sinogram = "",
                            currentEncoding = "", interactive = false): Promise<string> {
  if (!strokes) return "";

  let result = "";
  let i = 0;
  const s: keystroke[] = strokesToKeys(strokes);
  while (i < s.length) {
    let foundMatch = false;
    for (let length = s.length - i; length > 0; length--) {
      const substring = s.slice(i, i + length).join("");
      const matches = encodings.get(substring);
      if (matches) {
        const uniqueMatches = [...new Set(matches)];
        if (uniqueMatches.length === 1) {
          result += uniqueMatches[0];
        } else if (interactive && char && currentEncoding) {
          result += await promptUserChoice(char, currentEncoding, uniqueMatches);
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

  const newEncodings: string[] = [];
  const mismatches: string[] = [];
  for (const [idx, row] of tokens.entries()) {
    const strokes = isNA(row.strokes) ? "" : row.strokes;
    const oldEncoding = isNA(row.encoding) ? "" : row.encoding;
    const char = header.includes("character") && !isNA(row.character) ? row.character : `Row ${idx}`;

    const tempEncoding = await greedyEncode(strokes, encodings);

    const hasClash = tempEncoding.includes("(") && tempEncoding.includes(")");
    const newEncoding = interactive && hasClash && oldEncoding !== tempEncoding
      ? await greedyEncode(strokes, encodings, char, oldEncoding, true)
      : tempEncoding;

    newEncodings.push(newEncoding);
    mismatches.push(oldEncoding !== newEncoding ? oldEncoding : "");
  }

  tokens.forEach((row, i) => {
    row.encoding = newEncodings[i];
    row.mismatch = mismatches[i];
  });
  for (const column of ["encoding", "mismatch"]) {
    if (!header.includes(column)) header.push(column);
  }

  writeCsv(dataPath("show_me.csv"), header, tokens);
  console.log(`\nSaved results to ${dataPath("show_me.csv")} with ${tokens.length} rows`);

  const mismatchCount = mismatches.filter(m => m !== "").length;
  const matches = tokens.length - mismatchCount;
  console.log(`Exact matches: ${matches}/${tokens.length} (${fixed(matches / tokens.length * 100, 1)}%)`);

  console.log("\nDifferences:");
  mismatches.forEach((mismatch, i) => {
    if (mismatch !== "") console.log(`Row ${i}: Expected '${mismatch}' -> Actual '${newEncodings[i]}'`);
  });

  return tokens;
}

const WHOLE_COMPONENTS = new Set<Sinogram>(["鼠", "弓", "己", "已", "巳", "也", "玉", "成", "重", "斗", "舟", "酉", "饣", "麻"]);

const BENDY_STROKES = new Set<Sinogram>(["乛", "𠃍", "㇍", "㇈", "𠃌", "㇇", "乙", "⺄", "𠄌", "𠃊", "乚", "𠃋", "㇂"]);
const BENDY_KEY: keystroke = "v";
const BENDY_KEY_OVERRIDES = new Map<Sinogram, keystroke>([["乙", "1"]]);

const PLAIN_INSIDE_CHARS = new Set<Sinogram>(["廾", "䒑"]);

const SHORT_FORMS = new Map<Sinogram, string>([["几", "/1"]]);
const SHORT_FORM_ABOVE = 5;

const COMPOSITION_REWRITES = new Map<string, string>([
  ["⿻丿土", "⿻土丿"],
  ["⿱𠃍一", "コ"],
  ["⿰𠄌丨", "⿰㇉丨"],
  ["⿰糹乛丨", "⿰糹⿰㇉丨"],
  ["⿻未丷", "⿻一⿻丷木"],
  ["⿴⿱⿱艹一八⿱一一", "⿳艹三八"],
  ["十⿴⿱冂一三", "十⿱目一"],
  ["十⿱⿴⿱冂一三八", "十⿳目一八"],
  ["⿳亠丷厂", "⿳亠䒑丿"],
  ["⿻一厶", "⿱亠厶"],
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
]);

function codeLength(encoding: string): number {
  return cpLen(encoding.replace(/[.)|_VAB⿰-⿿]/g, ""));
}

function updateEncoding(tokensPath: string, useStrokes?: string): Row[] {
  const { header, rows: charRows } = loadCharDb();
  const tokens = readCsv(tokensPath).rows;

  const columnName = useStrokes === "true" ? "strokes" : "encoding";
  const charToCode = new Map<Sinogram, string>();
  for (const t of tokens) {
    if (!isNA(t.character)) charToCode.set(t.character, t[columnName]);
  }

  const tokenIds = new Map<string, Sinogram>();
  for (const { character: char, composition: comp } of charRows) {
    if (WHOLE_COMPONENTS.has(char) && charToCode.has(char) && !isNA(comp) && cpLen(comp) > 1) {
      tokenIds.set(comp, char);
    }
  }
  const contractions = [...tokenIds].sort((a, b) => cpLen(b[0]) - cpLen(a[0]));

  function replaceChars(composition: string | undefined): string | undefined {
    if (isNA(composition)) return undefined;
    for (const [from, to] of COMPOSITION_REWRITES) composition = replaceAll(composition, from, to);
    for (const [ids, char] of contractions) composition = replaceAll(composition, ids, char);
    const components = chars(composition).filter(c => !isIdc(c));

    const encode = (shortForms: Map<Sinogram, string>) => {
      let result = "";
      for (const char of composition!) {
        const nextChar = BENDY_STROKES.has(char) && components.length > 1
          ? BENDY_KEY_OVERRIDES.get(char) ?? BENDY_KEY
          : shortForms.get(char) ?? (charToCode.has(char) ? pdStr(charToCode.get(char)) : char);
        result += "." + (PLAIN_INSIDE_CHARS.has(char) && components.length > 1 ? nextChar.replace(/'/g, "") : nextChar);
      }
      return result;
    };

    let result = encode(new Map());
    if (components.some(c => SHORT_FORMS.has(c)) && codeLength(result) > SHORT_FORM_ABOVE) result = encode(SHORT_FORMS);
    return result;
  }

  for (const row of charRows) row.retokenized = replaceChars(row.composition) ?? "";
  for (const column of ["retokenized", "encoding"]) {
    if (!header.includes(column)) header.push(column);
  }

  function isTypeable(char: Sinogram | undefined): boolean {
    if (isNA(char) || cpLen(char) !== 1) return false;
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
    if (row.decomposition === "No steps" && charToCode.has(row.character)) {
      row.encoding = "." + pdStr(charToCode.get(row.character));
    }
  }

  for (const row of charRows) {
    if (!isNA(row.retokenized)) row.encoding = row.retokenized;
  }

  for (const row of charRows) {
    if (isNA(row.retokenized) && row.decomposition !== "No steps" && charToCode.has(row.character)
        && isTypeable(row.character)) {
      row.encoding = "." + pdStr(charToCode.get(row.character));
    }
  }

  writeCsv(dataPath("char_db.csv"), header, charRows);

  return charRows;
}

function listDupes(dictPath: string, _ignoreVariants = false): void {
  const encodingToChars = new Map<string, Sinogram[]>();

  if (!existsSync(dictPath)) {
    console.log(`Error: Dictionary file '${dictPath}' not found`);
    return;
  }
  try {
    for (const [encoding, character] of readDictEntries(dictPath)) {
      if (!encodingToChars.has(encoding)) encodingToChars.set(encoding, []);
      encodingToChars.get(encoding)!.push(character);
    }
  } catch (e) {
    console.log(`Error reading dictionary file: ${e}`);
    return;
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

function writeDict(dictPath: string, entries: string[][], comments: Map<Sinogram, string>): void {
  mkdirSync(OUTPUT_DIR, { recursive: true });
  const sorted = [...entries].sort((a, b) => cmp(a[0], b[0]));
  const line = ([key, char, tag]: string[]) => `${key}\t${char}\t${tag}\t${comments.get(char) ?? key}\n`;
  writeFileSync(dictPath, sorted.map(line).join(""));
}

const LAYOUT_MARKERS = new Set(["_", "|", ")"]);

export const SIDE_FORM = "_";
export const VERTICAL_FORM = "|";

export const VERTICAL_FORMS = new Set<Sinogram>([
  "艹", "冖", "罒", "亠", "丷", "䒑", "𠂉", "𠆢", "𭕄", "龶", "龴", "𥫗",
  "朩",
]);

interface RadicalAbbreviation {
  radical: Sinogram;
  code: string;
  abbreviation: string;
  markedOnly?: boolean;
  vertical?: Sinogram[];
}

export const RADICAL_ABBREVIATIONS: RadicalAbbreviation[] = [
  { radical: "金", code: "ajh", abbreviation: "ai" },
  { radical: "糸", code: "vdw", abbreviation: "wi" },
  { radical: "虫", code: "of\\", abbreviation: "oi" },
  { radical: "竹", code: "flfl", abbreviation: "fi", vertical: ["⺮"] },
  { radical: "魚", code: "9u=", abbreviation: "9i" },
  { radical: "鳥", code: "9\\c", abbreviation: "/i" },
  { radical: "龍", code: "rva", abbreviation: "ri", markedOnly: true },
  { radical: "鹿", code: "\\rvll=vjvj", abbreviation: "7i" },
  { radical: "鼠", code: "a=c=v\\\\v\\\\v", abbreviation: "ci" },
  { radical: "隹", code: "a-j=", abbreviation: "ji" },
  { radical: "雨", code: "=nl4", abbreviation: "4i", vertical: ["⻗"] },
  { radical: "舟", code: "/g\\\\", abbreviation: "gi" },
  { radical: "酉", code: "=ny==", abbreviation: "yi" },
  { radical: "髟", code: "r3d/3", abbreviation: "3i" },
  { radical: "齒", code: "ffua", abbreviation: "ui" },
  { radical: "食", code: "a\\c7a", abbreviation: "li" },
  { radical: "虍", code: "fvj7", abbreviation: "vi" },
  { radical: "豸", code: "/\\\\/v//", abbreviation: "\\i" },
  { radical: "革", code: "h=o0", abbreviation: "hi" },
  { radical: "麻", code: "\\rmm", abbreviation: "mi" },
  { radical: "骨", code: "nvng", abbreviation: "ni" },
  { radical: "臣", code: "rclv", abbreviation: "xi" },
  { radical: "是", code: "b=fa", abbreviation: "bi" },
];

const OUTPUT_APOSTROPHES = new Set([
  "=m'", "j'", "b'", "bl'", "o'", "6'", "9\\'", "9\\''", "v/'", "cv'", "cv''", "h'",
  "g'",
]);

const OUTPUT_RENAMES = new Map<string, string>([
  ["r''", "r'"], ["vf", "z"], ["-w", "s"], ["/=l=", "/1"], ["/=l", "/1"], ["y4", "/14"],
  ["/3", "/\""],
  ["v?", "1"],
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
];

function abbreviateMultiToken(encoding: string): string {
  for (const [pattern, abbreviation] of MULTI_TOKEN_ABBREVIATIONS) encoding = encoding.replace(pattern, abbreviation);
  return encoding;
}

export function normalizeKey(encoding: string): string {
  if (cpLen(encoding) <= 1) return encoding;
  const key = chars(encoding)[0] + cpSlice(encoding, 1).replace(/[)|_]/g, "");
  return replaceAll(replaceAll(key, "===", "3"), "==", "-")
    .replace(/v\/(?!i)/g, "p")
    .replace(/c\/(?!i)/g, "p")
    .replace(/vv(?!i)/g, "5")
    .replace(/=v(?!i)/g, "7")
    .replace(/\\n(?!i)/g, "u")
    .replace(/4o(?!i)/g, "k")
    .replace(/ll(?!i)/g, "2");
}

export const OUTPUT_KEY_SWAPS = new Map<string, string>([
  ["l", "i"], ["i", "l"], ["9", "g"], ["g", "9"], ["=", "-"], ["-", "="], ["5", "s"], ["s", "5"],
  ["e", "b"], ["b", "e"],
]);
export const swapKeys = (key: string): string => [...key].map(k => OUTPUT_KEY_SWAPS.get(k) ?? k).join("");

export const OUTPUT_KEY_MERGES = new Map<string, string>([
  ['"', "3"],
  ["=", "2"],
  ["k", "i"],
  ["c", "p"],
  ["C", "c"],
]);

export const OUTPUT_KEY_SHIFTS = new Map<string, string>([
  ["d", "q"], ["q", "k"], ["k", "1"], ["1", "s"], ["s", "w"], ["w", "y"], ["y", "l"], ["l", "d"],
]);

export const outputKey = (code: string): string => mergeKeys([[swapKeys(code)]])[0][0];

export const radicalEnd = (): string => outputKey("i");

const mapKeys = (key: string, map: Map<string, string>) => [...key].map(k => map.get(k) ?? k).join("");

export function keyShapes(): Map<string, string> {
  const tokens = readCsv(dataPath("token_db.csv")).rows;
  const best = new Map<string, [string, number]>();
  for (const row of tokens) {
    if (!row.encoding || !row.character || isIdc(row.character)) continue;
    const bareCode = outputCodes("." + row.encoding).replace(/[VABST.]/g, "");
    const key = mergeKeys([[swapKeys(KEY_RULES.compress(normalizeKey(bareCode)))]])[0][0];
    const score = (/[VAB']/.test(row.encoding) ? 0 : 1e9) + (parseFloat(row.count) || 0);
    const beatsBest = score > (best.get(key)?.[1] ?? -1);
    if (cpLen(key) === 1 && !LAYOUT_MARKERS.has(key) && beatsBest) best.set(key, [row.character, score]);
  }
  const shapes = new Map([...best].map(([key, [token]]) => [key, token]));
  shapes.set("j", "扌");
  shapes.set(radicalEnd(), "部");
  if (!shapes.has("v")) shapes.set("v", "乛");
  if (!shapes.has("s")) shapes.set("s", "乛乛");
  shapes.set("T", "繁");
  return shapes;
}

export const TERMINATOR = "=";
export const TERMINATED_LENGTHS = new Set([2, 3]);

export function addTerminators(entries: string[][]): string[][] {
  return entries.map(([key, ...rest]) => {
    const marker = key.endsWith("T") ? "T" : "";
    const body = key.slice(0, key.length - marker.length);
    const open = TERMINATED_LENGTHS.has(cpLen(body)) && !/[_|=]$/.test(body);
    return [open ? body + TERMINATOR + marker : key, ...rest];
  });
}

export const OUTPUT_SEQUENCE_MERGES = new Map<string, string>([
  ["j-", "1"],
  ["g\\", "x"],
  ["yd", "l"],
  ["2/2", "2d"],
  ["-nh", "-d"],
  ["r3i", "'d"],
  ["a-p-", "0d"],
  ["a\\q", "qd"],
  ["28x", "8d"],
  ["v22", "1d"],
  ["2ovi", "5d"],
  ["pv''", "6d"],
  ["tfa", "td"],
  ["pv'", "bd"],
  ["0-o", "cd"],
  ["/b/", "kd"],
  ["qvi/", "sd"],
  ["p7a", "wd"],
  ["/3i3", "zd"],
  ["wi", "'"],
  ["/m", "\\"],
]);

const SEQUENCE_MERGE_EXEMPT = new Set<Sinogram>(["糸", "阝", "禾"]);

const escapeRegex = (s: string): string => s.replace(/[\\^$.*+?()[\]{}|/-]/g, "\\$&");

const mergeSequences = (key: string): string => [...OUTPUT_SEQUENCE_MERGES].reduce(
  (merged, [sequence, target]) => merged.replace(new RegExp(`${escapeRegex(sequence)}(?!d)`, "g"), target),
  key,
);

export function mergeKeys(entries: string[][], merges = OUTPUT_KEY_MERGES, shifts = OUTPUT_KEY_SHIFTS): string[][] {
  return entries.map(([key, ...rest]) => {
    const mapped = mapKeys(mapKeys(key, merges), shifts);
    const exempt = rest[0] !== undefined && SEQUENCE_MERGE_EXEMPT.has(rest[0]);
    return [exempt ? mapped : mergeSequences(mapped), ...rest];
  });
}

const FENCE = "\u0000";

function fenceHorizontals(tokens: string[]): string[] {
  const base = (t: string) => t.replace(/[VABST]/g, "");
  const out: string[] = [];
  let prev = "";
  for (const token of tokens) {
    const b = base(token);
    if (!b || LAYOUT_MARKERS.has(b)) {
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

const DROP_MARKER_FOR = new Set<Sinogram>(["化"]);

export const KEY_RULES: { tokens?: (tokens: string[]) => string[]; compress: (key: string) => string } = {
  compress: compressDuplications,
};

export type Clashes = Map<string, string[]>;

function noteClash(clashes: Clashes | undefined, kind: string, line: string): void {
  if (!clashes) return;
  if (!clashes.has(kind)) clashes.set(kind, []);
  clashes.get(kind)!.push(line);
}

export function genDict(excludeS = false, excludeT = false, clashes?: Clashes): string[][] {
  const filteredRows = loadCharDb().rows.filter(row => row.encoding && row.encoding.trim());
  const bareKey = (row: Row) => normalizeKey(outputCodes(row.encoding.trim()).replace(/[VAB.ST]/g, ""));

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
    if (code.includes("V") && VERTICAL_FORMS.has(row.character)) return VERTICAL_FORM;
    return undefined;
  };
  const simplifiedForms = new Set(filteredRows.filter(row => formOf(row) && row.encoding.includes("S"))
    .map(row => base(codeOf(row)!) + formOf(row)));
  const formEntries: string[][] = [];
  for (const radical of RADICAL_ABBREVIATIONS) {
    const verticalKey = swapKeys(radical.abbreviation) + VERTICAL_FORM;
    for (const form of radical.vertical ?? []) formEntries.push([verticalKey, form, "名詞"]);
  }

  const seenCompositionlessEncodings = new Set<string>();
  const compositionlessEncodingsWithDuplicates = new Set<string>();
  const initialDict = new Map<string, [Sinogram, boolean][]>();
  for (const row of filteredRows) {
    const tokens = fenceHorizontals(outputCodes(row.encoding.trim()).split("."));
    let encoding = (KEY_RULES.tokens ? KEY_RULES.tokens(tokens) : tokens).join(".").replace(/[VAB.]/g, "");

    if (excludeS && encoding.includes("T")) continue;
    if (excludeT && encoding.includes("S")) continue;

    if (excludeS) encoding = encoding.replace(/S/g, "");
    if (excludeT) encoding = encoding.replace(/T/g, "");

    const rawToken = row.encoding.trim().split(".").length - 1 === 1;
    const unmarkedTraditional = !excludeS && !excludeT && !rawToken && !encoding.includes("S")
      && !encoding.includes("T") && simplifiedKeys.has(bareKey(row));

    const marker = encoding.includes("T") || unmarkedTraditional ? "T" : "";
    encoding = normalizeKey(encoding.replace(/[ST]/g, "") + marker).replaceAll(FENCE, "");

    const form = formOf(row);
    if (form) {
      const code = codeOf(row)!;
      const traditional = code.includes("T") || (!code.includes("S") && simplifiedForms.has(base(code) + form));
      if (excludeT && traditional) continue;
      const body = encoding.replace(/T$/, "");
      const formMarker = traditional && !excludeS ? "T" : "";
      formEntries.push([swapKeys(KEY_RULES.compress(body)) + form + formMarker, row.character, "名詞"]);
      continue;
    }

    if (cpLen(encoding) > 1) {
      const rest = cpSlice(encoding, 1);
      if (seenCompositionlessEncodings.has(rest)) {
        compositionlessEncodingsWithDuplicates.add(rest);
      } else {
        seenCompositionlessEncodings.add(rest);
      }
    }

    if (!initialDict.has(encoding)) initialDict.set(encoding, []);
    const variant = rawToken && [..."VAB"].some(m => row.encoding.includes(m));
    initialDict.get(encoding)!.push([row.character, variant]);
  }

  const dropWinner = new Map<string, string>();
  for (const encoding of initialDict.keys()) {
    if (cpLen(encoding) <= 1 || !LAYOUT_MARKERS.has(chars(encoding)[0])) continue;
    if (initialDict.get(encoding)!.some(([c]) => DROP_MARKER_FOR.has(c))) {
      dropWinner.set(cpSlice(encoding, 1), encoding);
    }
  }

  const finalDict = new Map<string, [Sinogram, boolean, boolean][]>();
  const dropped = new Set<string>();
  for (const [encoding, characters] of initialDict) {
    let finalEncoding = encoding;
    const rest = cpSlice(encoding, 1);
    if (cpLen(encoding) > 1 && LAYOUT_MARKERS.has(chars(encoding)[0]) && !initialDict.has(rest)
        && (!compositionlessEncodingsWithDuplicates.has(rest) || dropWinner.get(rest) === encoding)) {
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

  const entries: string[][] = [];
  for (const [encoding, characters] of finalDict) {
    for (const [character] of characters) {
      entries.push([swapKeys(KEY_RULES.compress(encoding)), character, "名詞"]);
    }
  }
  entries.push(...formEntries);
  console.log(`Generated dict.txt with ${entries.length} entries`);
  const result = addTerminators(mergeKeys(entries));
  if (clashes) noteMarkerClashes(clashes, initialDict, dropped, result);
  return result;
}

function noteMarkerClashes(clashes: Clashes, initialDict: Map<string, [Sinogram, boolean][]>,
                           dropped: Set<string>, entries: string[][]): void {
  const keyOf = new Map(entries.map(([key, char]) => [char, key]));
  const show = (encoding: string) => initialDict.get(encoding)!.map(([c]) => `${c} ${keyOf.get(c)}`).join(", ");
  const groups = new Map<string, string[]>();
  for (const encoding of initialDict.keys()) {
    if (cpLen(encoding) <= 1 || !LAYOUT_MARKERS.has(chars(encoding)[0])) continue;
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

export function shortenKeys(entries: string[][], usage?: Map<Sinogram, number>): string[][] {
  const groups = new Map<string, Map<string, string[][]>>();
  for (const entry of entries) {
    const body = entry[0].replace(/[ST]+$/, "");
    const marker = entry[0].slice(body.length);
    if (!groups.has(body)) groups.set(body, new Map());
    const markers = groups.get(body)!;
    if (!markers.has(marker)) markers.set(marker, []);
    markers.get(marker)!.push(entry);
  }

  const taken = new Set(groups.keys());
  const prefixOf = new Map<string, string>();
  const singles = new Set(SINGLE_KEY_CHARS.values());
  const entryWeight = (entry: string[]) => (singles.has(entry[1]) ? 0 : usage?.get(entry[1]) ?? 0);
  const weight = (body: string) => Math.max(0, ...[...groups.get(body)!.values()].flat().map(entryWeight));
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

  const shortened: string[][] = [];
  for (const [body, markers] of groups) {
    for (const [marker, clashing] of markers) {
      for (const entry of clashing) shortened.push([prefixOf.get(body)! + marker, entry[1], entry[2]]);
    }
  }
  return shortened;
}

export const SKIP_KEY = "s";
export const SKIP_GOAL = 5;
export const SKIP_SHAPES: [number, number][] = [[3, 1], [2, 2]];

export function skipKeys(entries: string[][], smol: string[][], shapes = SKIP_SHAPES, clashes?: Clashes): string[][] {
  const full = new Map(entries.map(([key, char]) => [char, key]));
  const taken = new Set(smol.map(([key]) => key));
  let result = smol;
  for (const [before, after] of shapes) {
    const proposals = new Map<string, Sinogram[]>();
    for (const [key, char] of result) {
      if (cpLen(key) <= SKIP_GOAL) continue;
      const marker = full.get(char)!.endsWith("T") ? "T" : "";
      const body = chars(full.get(char)!.slice(0, full.get(char)!.length - marker.length));
      const skip = body.slice(0, before).join("") + SKIP_KEY + body.slice(-after).join("") + marker;
      if (body.length <= before + after + 1 || cpLen(skip) >= cpLen(key)) continue;
      if (!proposals.has(skip)) proposals.set(skip, []);
      proposals.get(skip)!.push(char);
    }
    const assigned = new Map<Sinogram, string>();
    const smolOwner = new Map(result.map(([key, char]) => [key, char]));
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
    result = result.map(([key, char, ...rest]) => [assigned.get(char) ?? key, char, ...rest]);
  }
  return result;
}

export const SINGLE_KEY_CHARS = new Map<string, Sinogram>([
  ["1", "说"],
  ["2", "就"],
  ["4", "对"],
  ["e", "时"],
  ["o", "国"],
  ["r", "不"],
  ["t", "地"],
  ["u", "出"],
  ["v", "了"],
  ["y", "经"],
  ["0", "过"],
  ["3", "所"],
  ["7", "能"],
  ["8", "来"],
  ["9", "有"],
  ["b", "道"],
  ["g", "你"],
  ["h", "要"],
  ["i", "他"],
  ["j", "我"],
  ["m", "和"],
  ["p", "为"],
  ["q", "会"],
  ["x", "这"],
  ["5", "种"],
  ["6", "在"],
  ["c", "的"],
  ["f", "后"],
  ["k", "可"],
  ["l", "到"],
  ["n", "以"],
  ["s", "是"],
  ["w", "行"],
  ["z", "也"],
  ["/", "个"],
  ["\\", "们"],
  ["d", "中"],
  ["'", "上"],
]);

export const displacedKey = (key: string): string => key + TERMINATOR;

export function applySingleKeys(entries: string[][], clashes?: Clashes): string[][] {
  const single = (key: string) => SINGLE_KEY_CHARS.has(key);
  const moved = entries.map(([key, char, ...rest]) => [single(key) ? displacedKey(key) : key, char, ...rest]);
  const taken = new Set(entries.map(([key]) => key));
  for (const [key] of entries) {
    if (single(key) && taken.has(displacedKey(key))) {
      throw new Error(`SINGLE_KEY_CHARS: ${displacedKey(key)} is already a key`);
    }
  }
  for (const [key, single] of SINGLE_KEY_CHARS) {
    const owners = entries.filter(([k]) => k === key).map(([, char]) => char);
    if (owners.length) {
      const kind = `Single key: the single-key char wins, the old owners move to key${TERMINATOR}`;
      noteClash(clashes, kind, `${key}: ${single} wins, ${owners.join(" ")} → ${displacedKey(key)}`);
    }
  }
  return [...moved, ...[...SINGLE_KEY_CHARS].map(([key, char]) => [key, char, "名詞"])];
}

const prefixEntries = (entries: string[][], clashes?: Clashes): string[][] =>
  skipKeys(entries, shortenKeys(entries, charUsage()), SKIP_SHAPES, clashes);

let usageCache: Map<Sinogram, number> | undefined;
export function charUsage(): Map<Sinogram, number> {
  usageCache ??= new Map(loadCharDb().rows
    .filter(r => parseFloat(r.count) > 0)
    .map(r => [r.character, parseFloat(r.count)]));
  return usageCache;
}

export const ABBREVIATIONS = new Map<string, Sinogram>([
  ["dr", "面"],
  ["dz", "她"],
  ["dt", "者"],
  ["d2", "意"],
  ["dh", "期"],
  ["da", "命"],
  ["df", "此"],
  ["sh", "基"],
  ["d-", "正"],
  ["sa", "很"],
  ["sf", "物"],
  ["kf", "战"],
  ["s-", "政"],
  ["dm", "相"],
  ["d'", "等"],
  ["s2", "产"],
  ["q2", "新"],
  ["dp", "己"],
  ["d0", "制"],
  ["sp", "加"],
  ["x-", "西"],
  ["xh", "斯"],
  ["xa", "合"],
  ["do", "回"],
  ["s0", "特"],
  ["d1", "亲"],
  ["qa", "化"],
  ["st", "老"],
  ["sr", "度"],
  ["dy", "常"],
  ["xt", "教"],
  ["sy", "党"],
  ["d3", "立"],
  ["so", "员"],
]);

export function applyAbbreviations(smol: string[][], fullKeys: Set<string>): string[][] {
  const taken = new Set(smol.map(([key]) => key));
  for (const [code, char] of ABBREVIATIONS) {
    if (taken.has(code) || fullKeys.has(code)) {
      throw new Error(`ABBREVIATIONS: ${code} for ${char} is already a key`);
    }
  }
  return [...smol, ...[...ABBREVIATIONS].map(([code, char]) => [code, char, "名詞"])];
}

export const smolEntries = (entries: string[][]): string[][] =>
  applyAbbreviations(applySingleKeys(prefixEntries(entries)), new Set(entries.map(([key]) => key)));

export function imeEntries(entries: string[][], smol: string[][]): string[][] {
  const fullKeys = new Map<string, string[]>();
  for (const [key, char] of entries) fullKeys.set(char, [...(fullKeys.get(char) ?? []), key]);
  const owners = new Map<string, Set<string>>();
  for (const [key, char] of entries) owners.set(key, (owners.get(key) ?? new Set()).add(char));
  const extras = smol.filter(([key, char]) => !(fullKeys.get(char) ?? []).some(full => full.startsWith(key)));
  const clashes = extras.filter(([key, char]) => [...(owners.get(key) ?? [])].some(c => c !== char));
  if (clashes.length) {
    const listed = clashes.map(([k, c]) => `${k} ${c}`).join(", ");
    throw new Error(`ime_dict: extra keys on other chars' full keys: ${listed}`);
  }
  return [...entries, ...extras];
}

function genPrefixDict(prefixes: string[][], clashes?: Clashes): string[][] {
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

  const entries = rows.map(row => [swapKeys(strokesToKeys(row.strokes).join("")), row.character, "名詞"]);
  writeDict(outputPath("stroke_dict.txt"), entries, comments);
  noteSharedKeys(clashes, "stroke_dict.txt: shared stroke keys (all kept as candidates, commonest first)", entries);

  console.log(`Generated stroke_dict.txt with ${rows.length} entries`);
}

function noteSharedKeys(clashes: Clashes | undefined, kind: string, entries: string[][]): void {
  const byKey = new Map<string, Sinogram[]>();
  const sorted = [...entries].sort((a, b) => cmp(a[0], b[0]));
  for (const [key, char] of sorted) byKey.set(key, [...(byKey.get(key) ?? []), char]);
  for (const [key, shared] of byKey) {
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
    const typeable = new Set(readDictEntries(dictPath).map(([, char]) => char));
    const missing = [...required].filter(char => !typeable.has(char));
    console.log(`${dictPath}: ${typeable.size} chars, ${missing.length} common chars missing ${missing.join("")}`);
  }
}

async function main(): Promise<void> {
  const { values: args, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      t: { type: "boolean", default: false },
      s: { type: "boolean", default: false },
      tokens: { type: "string", default: dataPath("token_db.csv") },
      "use-strokes": { type: "string" },
      dict: { type: "string", short: "d", default: outputPath("dict.txt") },
      "ignore-variants": { type: "boolean", default: false },
      interactive: { type: "boolean", short: "i", default: false },
      n: { type: "string", default: "10" },
    },
  });
  if (positionals.length > 1) throw new Error(`unrecognized arguments: ${positionals.slice(1).join(" ")}`);
  if (!/^\s*[+-]?\d+\s*$/.test(args.n!)) throw new Error(`argument -n: invalid int value: '${args.n}'`);
  const command = positionals[0];

  if (command === "gen-dict") {
    const clashes: Clashes = new Map();
    const entries = genDict(args.s, args.t, clashes);
    const prefixes = prefixEntries(entries, clashes);
    const shortened = genPrefixDict(prefixes, clashes);
    noteSharedKeys(clashes, "smol_dict.txt: shared keys (all kept as candidates)", shortened);
    const fullKeys = new Map(entries.map(([key, char]) => [char, key]));
    const comments = new Map(shortened.map(([key, char]) => [char, keyComment(key, fullKeys.get(char)!)]));
    writeDict(outputPath("dict.txt"), entries, comments);
    const fullKeySet = new Set(entries.map(([key]) => key));
    writeDict(outputPath("smol_dict.txt"), applyAbbreviations(shortened, fullKeySet), comments);
    const ime = applySingleKeys(imeEntries(entries, prefixes));
    writeDict(outputPath("ime_dict.txt"), applyAbbreviations(ime, fullKeySet), comments);
    genStrokeDict(comments, args.s, args.t, clashes);
    reportClashes(clashes);
    if (!args.s && !args.t) checkCoverage();
  } else if (command === "show-dupes") {
    listDupes(args.dict!, args["ignore-variants"]);
  } else if (command === "gen-tokens") {
    await genTokens(args.interactive);
  } else if (command === "show-longest") {
    showLongestKeys(args.dict!, parseInt(args.n!, 10));
  } else if (command === "update-encoding") {
    const rows = updateEncoding(args.tokens!, args["use-strokes"]);
    printHead(rows, ["character", "composition", "retokenized"]);
  } else {
    const { header, rows } = loadCharDb();
    console.log(`Loaded ${rows.length} characters`);
    printHead(rows, header);
  }
}

if (isMain(import.meta)) await main();
