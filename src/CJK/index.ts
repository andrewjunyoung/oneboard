#!/usr/bin/env -S npx tsx
import { readFileSync, writeFileSync, existsSync, mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { createInterface } from "node:readline/promises";
import { parseArgs } from "node:util";
import { readCsv, writeCsv, isNA, pdStr, type Row } from "./src/csv.ts";
import { commonChars, isIdc, isStrokes, strokesToKeys } from "./src/sinograms.ts";
import { chars, cpLen, cpSlice, cmp, replaceAll, fixed, isMain, lines, padStart } from "./src/text.ts";
import type { keystroke, Sinogram } from "./src/types/types.tsx";

// The data (char_db, token_db, ...) is in data/, and every generated dict goes in
// outputs/dicts/, both at the project root.
export const DATA_DIR = fileURLToPath(new URL("../../data/", import.meta.url));
export const dataPath = (file: string): string => DATA_DIR + file;
export const OUTPUT_DIR = fileURLToPath(new URL("../../outputs/dicts/", import.meta.url));
export const outputPath = (file: string): string => OUTPUT_DIR + file;

export function compressDuplications(s: string): string {
  s = s.replace(/(.{2,}|.)\1\1/gu, '$1"');  // triples, e.g. ooo -> o"
  s = s.replace(/(.{2,})\1/gu, (_, unit) => unit + "2");
  return s;
}

export function loadCharDb() {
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

  // The first skip shape (see skipKeys): the first 3 keys, SKIP_KEY, then the last key.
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

async function promptUserChoice(char: Sinogram, currentEncoding: string, newEncodingOptions: string[]): Promise<string> {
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

    const newEncoding = interactive && tempEncoding.includes("(") && tempEncoding.includes(")") && oldEncoding !== tempEncoding
      ? await greedyEncode(strokes, encodings, char, oldEncoding, true)
      : tempEncoding;

    newEncodings.push(newEncoding);
    mismatches.push(oldEncoding !== newEncoding ? oldEncoding : "");
  }

  tokens.forEach((row, i) => {
    row.encoding = newEncodings[i];
    row.mismatch = mismatches[i];
  });
  for (const column of ["encoding", "mismatch"]) if (!header.includes(column)) header.push(column);

  writeCsv("show_me.csv", header, tokens);
  console.log(`\nSaved results to show_me.csv with ${tokens.length} rows`);

  const mismatchCount = mismatches.filter(m => m !== "").length;
  const matches = tokens.length - mismatchCount;
  console.log(`Exact matches: ${matches}/${tokens.length} (${fixed(matches / tokens.length * 100, 1)}%)`);

  console.log("\nDifferences:");
  mismatches.forEach((mismatch, i) => {
    if (mismatch !== "") console.log(`Row ${i}: Expected '${mismatch}' -> Actual '${newEncodings[i]}'`);
  });

  return tokens;
}

// Tokens typed as one key even where they appear inside other chars.
const WHOLE_COMPONENTS = new Set<Sinogram>(["鼠", "弓", "己", "已", "巳", "也", "玉", "成", "重", "斗", "舟", "酉", "饣", "麻"]);

// Single turning strokes. Typed in full on their own, but as one "v", the same
// as stroke input, inside chars with more than one component. ㇉ is not one of
// these: it has its own key, 1, which is what separates 弓 (c1) from 己 (cv).
// 1 is also 乙 inside chars and the end of 几's short form.
const BENDY_STROKES = new Set<Sinogram>(["乛", "𠃍", "㇍", "㇈", "𠃌", "㇇", "乙", "⺄", "𠄌", "𠃊", "乚", "𠃋", "㇂"]);
const BENDY_KEY: keystroke = "v";
const BENDY_KEY_OVERRIDES = new Map<Sinogram, keystroke>([["乙", "1"]]);  // Separates 钇 from 钆

// The h family keeps its ' on its own, but is plain h inside other chars.
const PLAIN_INSIDE_CHARS = new Set<Sinogram>(["廾", "䒑"]);

// Components with a short form, used only inside chars whose full code would
// otherwise be longer than SHORT_FORM_ABOVE keys.
const SHORT_FORMS = new Map<Sinogram, string>([["几", "/1"]]);
const SHORT_FORM_ABOVE = 5;

// Compositions to rewrite before encoding. 耂 is written 土 then 丿, but comes
// through as ⿻丿土 (not ⿱丿土, where 丿 is first, as in 廷). 𠃍 over 一 is コ.
// 丩 starts with ㇉, which separates 叫 from 叩; 糾 is stored without the 丩 box.
// 来 is written 一 then 米, but comes through as 未 and 丷. 其 is 艹, 三 then 八,
// but comes through with its horizontals split around the 八. 直 and 真 are 十, 目
// then 一, but come through with 目 split into 冂, 一 and 三. 产 is 立 then 丿, but
// comes through as 亠, 丷 and 厂. The top of 充 is 亠 over 厶, not 一 and 厶. 民
// starts with コ, but comes through as loose strokes. The bottom of 亦 is 丿, 丨
// and 八, but comes through as 丿, 丨, 丨 and 丶. Where 亦 and 赤 come through as
// 小 and 丿, the 丿 goes first.
const COMPOSITION_REWRITES = new Map<string, string>([
  ["⿻丿土", "⿻土丿"], ["⿱𠃍一", "コ"], ["⿰𠄌丨", "⿰㇉丨"], ["⿰糹乛丨", "⿰糹⿰㇉丨"],
  ["⿻未丷", "⿻一⿻丷木"], ["⿴⿱⿱艹一八⿱一一", "⿳艹三八"],
  ["十⿴⿱冂一三", "十⿱目一"], ["十⿱⿴⿱冂一三八", "十⿳目一八"],
  ["⿳亠丷厂", "⿳亠䒑丿"], ["⿻一厶", "⿱亠厶"],
  ["乛一乛一乛", "コ乛一乛"], ["⿸⿰𠄌コ⿻一㇂", "コ乛一乛"],
  ["⿱亠⿲丿⿰丨丨丶", "⿱亠⿲丿丨八"], ["⿻小丿", "⿻丿小"],
  ["丶丶一丨", "斗"],  // 枓 spells out 斗 in loose strokes
  ["⿳𠃋𠃋㇀", "纟"], ["⿱⿽𠃋厶小", "糸"], ["⿱幺小", "糸"],  // Spelled-out forms of these radicals
  ["⿱⿱⿰口口犬⿰口口", "⿱⿱⿰口口大⿰口口"],  // 器 keeps 大 in its middle, not 犬
  ["⿸丆𠃌", "⿱一刀"],  // 万: 一 over the same 𠃌丿 as 刀
  ["⿻𠂉⿻㇀丨", "牛"],  // 牛 as a left side (牾, 物), spelled out in parts
  ["⿹⿺㇉一一", "⿱一⿺㇉一"],  // 与 in stroke order: 一, ㇉, 一
  ["⿻乚丿", "匕"],  // 𠤎 (化, 叱) types as 匕
  ["⿱一丨乛一丨一乛丨", "⿱一⿶凵田"],  // 画, spelled out in strokes: 一 over 𰢵 (凵 around 田)
  ["⿶凵田", "⿶田凵"],  // 𰢵 in stroke order: 田, then 凵
  ["⿰丿㇍", "几"],  // 𠘧 spelled out in strokes (朵, 沿)
  ["⿻二山", "⿻干凵"],  // 击 in stroke order: 干, then 凵 (陆 is 5lju)
  ["⿹㇉丿", "⿹勹丿"],  // 𠚣 in 黎's top is 勹 and 丿, not ㇉ (菞 is h/mg/)
]);

function codeLength(encoding: string): number {
  return cpLen(encoding.replace(/[.)|_VAB⿰-⿿]/g, ""));
}

function updateEncoding(tokensPath: string, useStrokes?: string): Row[] {
  const { header, rows: charRows } = loadCharDb();
  const tokens = readCsv(tokensPath).rows;

  const columnName = useStrokes === "true" ? "strokes" : "encoding";
  const charToCode = new Map<Sinogram, string>();
  for (const t of tokens) if (!isNA(t.character)) charToCode.set(t.character, t[columnName]);

  // Compositions are fully expanded, so a token like 鼠 appears as its whole
  // IDS. Collapse the IDS of each token in WHOLE_COMPONENTS back to the token,
  // longest first. IDS is prefix notation, so a match is exactly that component.
  const tokenIds = new Map<string, Sinogram>();
  for (const { character: char, composition: comp } of charRows) {
    if (WHOLE_COMPONENTS.has(char) && charToCode.has(char) && !isNA(comp) && cpLen(comp) > 1) tokenIds.set(comp, char);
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
  for (const column of ["retokenized", "encoding"]) if (!header.includes(column)) header.push(column);

  // Raw tokens (e.g. 日, 于) may be missing from char_db; add them so they
  // make it into the dict. Skip non-characters: ASCII, radical forms (⺜),
  // IDCs (⿰) and strokes (㇀).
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

  for (const row of charRows) if (!isNA(row.retokenized)) row.encoding = row.retokenized;

  // Tokens with a decomposition but no composition (e.g. 有, 我) would
  // otherwise have no encoding; fall back to the token's own code. Refreshed
  // every run so token code changes reach these rows too.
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

/**
 * Writes entries sorted by key. The sort is stable, so same-key candidates keep
 * their order. The last column is the IME's comment, shown beside each candidate,
 * and falls back to the entry's own key for chars with no comment.
 */
/**
 * A char's IME comment: its short key, with the rest of its full key in brackets
 * when the short key is a prefix of it (a7[\-ya], bir[e8]T), or the full key in parentheses
 * when it isn't, as for skip keys (-/-1a (-/-=na)).
 */
export function keyComment(short: string, full: string): string {
  if (short === full) return short;
  // A trailing T sits outside the brackets: bir[e8]T, not birT (bire8T).
  const marker = short.endsWith("T") && full.endsWith("T") ? "T" : "";
  const [s, f] = [short.slice(0, short.length - marker.length), full.slice(0, full.length - marker.length)];
  if (f.startsWith(s)) return `${s}[${f.slice(s.length)}]${marker}`;
  return `${short} (${full})`;
}

function writeDict(dictPath: string, entries: string[][], comments: Map<Sinogram, string>): void {
  mkdirSync(OUTPUT_DIR, { recursive: true });
  const sorted = [...entries].sort((a, b) => cmp(a[0], b[0]));
  writeFileSync(dictPath, sorted.map(([key, char, tag]) => `${key}\t${char}\t${tag}\t${comments.get(char) ?? key}\n`).join(""));
}

// Keys that say how a char's components are arranged. Only these are safe to
// drop from the start of a key: any other first key is a real part of the char.
const LAYOUT_MARKERS = new Set(["_", "|", ")"]);

// Kangxi radicals with a short form in the output, always ending in the delimiter i.
// The token and char dbs keep the full code. Variants (钅, 纟) share their radical's code.
// A component's positional forms type as its plain form's key plus how they sit:
// SIDE_FORM beside the rest, VERTICAL_FORM above or below it, then T if traditional.
// 金 ad, 钅 ad_, 釒 ad_T; 言 d1, 讠 d1_, 訁 d1_T; 人 a, 亻 a_, 𠆢 a|; 竹 fd, ⺮ fd|.
// Side forms are the A-marked tokens in char_db, vertical forms are VERTICAL_FORMS, and
// either only counts if char_db has the plain form (same code, unmarked): 豸 is only ever
// A, so it's plain. These keys are exact: they never shorten.
export const SIDE_FORM = "_";
export const VERTICAL_FORM = "|";

// V-marked tokens that are a component's form above or below the rest. The other V tokens
// are stroke variants (乛, 𠄌), which share their plain form's key as before.
export const VERTICAL_FORMS = new Set<Sinogram>([
  "艹", "冖", "罒", "亠", "丷", "䒑", "𠂉", "𠆢", "𭕄", "龶", "龴", "𥫗",  // above
  "朩",  // below
]);

// `vertical`: VERTICAL_FORMS that char_db doesn't have, typed as the radical's key plus |.
export const RADICAL_ABBREVIATIONS: { radical: Sinogram; code: string; abbreviation: string; markedOnly?: boolean; vertical?: Sinogram[] }[] = [
  { radical: "金", code: "ajh", abbreviation: "ai" },
  { radical: "糸", code: "vdw", abbreviation: "wi" },
  { radical: "虫", code: "of\\", abbreviation: "oi" },
  { radical: "竹", code: "flfl", abbreviation: "fi", vertical: ["⺮"] },
  { radical: "魚", code: "9u=", abbreviation: "9i" },
  { radical: "鳥", code: "9\\c", abbreviation: "/i" },
  { radical: "龍", code: "rva", abbreviation: "ri", markedOnly: true },  // Not 戊, which is also rva
  { radical: "鹿", code: "\\rvll=vjvj", abbreviation: "7i" },
  { radical: "鼠", code: "a=c=v\\\\v\\\\v", abbreviation: "ci" },
  { radical: "隹", code: "a-j=", abbreviation: "ji" },
  { radical: "雨", code: "=nl4", abbreviation: "4i", vertical: ["⻗"] },
  { radical: "舟", code: "/g\\\\", abbreviation: "gi" },
  { radical: "酉", code: "=ny==", abbreviation: "yi" },
  { radical: "髟", code: "r3d/3", abbreviation: "3i" },
  { radical: "齒", code: "ffua", abbreviation: "ui" },
  { radical: "食", code: "a\\c7a", abbreviation: "li" },  // Also 飠 and 饣
  { radical: "虍", code: "fvj7", abbreviation: "vi" },
  { radical: "豸", code: "/\\\\/v//", abbreviation: "\\i" },
  { radical: "革", code: "h=o0", abbreviation: "hi" },
  { radical: "麻", code: "\\rmm", abbreviation: "mi" },
  { radical: "骨", code: "nvng", abbreviation: "ni" },
  { radical: "臣", code: "rclv", abbreviation: "xi" },
  { radical: "是", code: "b=fa", abbreviation: "bi" },  // Not a Kangxi radical, but a common component
];

// Token codes that keep their ' in the output, because their variants would
// otherwise clash on common chars. Every other ' only matters in the token and
// char dbs. h' stays so that 廾 and 䒑 don't join the plain h group on their own.
const OUTPUT_APOSTROPHES = new Set([
  "=m'", "j'", "b'", "bl'", "o'", "6'", "9\\'", "9\\''", "v/'", "cv'", "cv''", "h'",
  "g'",  // 九, typed 9' (月 is 9): ' keeps it off 月
]);

// Token codes that output as a different code: 𠂇 (r'') takes the r' that 丆 gives
// up, 女 (vf) is z, and 示/礻 (-w) is s, so 衤 is s\. 几 is always /1: as itself
// (/V=l=), as 𠘨 (/V=l, 风), and as the top of 殳 (y4, so 没 is 3/14).
const OUTPUT_RENAMES = new Map<string, string>([
  ["r''", "r'"], ["vf", "z"], ["-w", "s"], ["/=l=", "/1"], ["/=l", "/1"], ["y4", "/14"],
  ["/3", "/\""],  // 彡: three 丿, written like any other triple (/// is /")
  ["v?", "1"],  // ㇡ (乃's hook) types as s, like ㇉
]);

/** A token's code in the output: abbreviated if it's a radical, without any ' it doesn't need. */
function outputCode(code: string): string {
  const base = code.replace(/[VABST]/g, "");
  // Swap the base for its new code, keeping the markers (which may sit mid-code, as in /V=l=).
  const swap = (to: string) => code.includes(base) ? code.replace(base, to) : to + code.replace(/[^VABST]/g, "");
  const abbreviation = RADICAL_ABBREVIATIONS.find(r => r.code === base && (!r.markedOnly || /[ST]/.test(code)))?.abbreviation;
  if (abbreviation) return swap(abbreviation);
  const renamed = OUTPUT_RENAMES.get(base);
  if (renamed) return swap(renamed);
  return OUTPUT_APOSTROPHES.has(base) ? code : code.replace(/'/g, "");
}

/** A char_db encoding as output: each of its token codes passed through outputCode. */
export const outputCodes = (encoding: string): string =>
  abbreviateMultiToken(encoding.split(".").map(outputCode).join("."));

// Radicals spanning several tokens, abbreviated only when the tokens are adjacent
// (no layout marker between them): 𧾷 (口 over 止, o.ff) is ii, but 呲 (口 beside 止) isn't.
// 𦥑 then n is wn, whether n is the 冖 under it (學/覺/礐, a-c=.n) or the top of what
// it wraps (興, a-c=.).n).
export const MULTI_TOKEN_ABBREVIATIONS: [RegExp, string][] = [
  [/(^|\.)o\.ff(?=\.|[VABST]*$)/g, "$1ii"],
  [/(^|\.)a-c=\.(?:\)\.)?n([VABST]*)(?=\.|$)/g, "$1wn$2"],
];

function abbreviateMultiToken(encoding: string): string {
  for (const [pattern, abbreviation] of MULTI_TOKEN_ABBREVIATIONS) encoding = encoding.replace(pattern, abbreviation);
  return encoding;
}

/** Drops the layout markers after the first key, and merges horizontals (三 / 二). */
export function normalizeKey(encoding: string): string {
  if (cpLen(encoding) <= 1) return encoding;
  const key = chars(encoding)[0] + cpSlice(encoding, 1).replace(/[)|_]/g, "");
  // v/ (刀, so 力 is p') types as p, two bent strokes in a row as 5, a horizontal then
  // a bent stroke as 7 (which puts 匚 on 七's key), and 丶 then 冂 (门, 宀-type tops)
  // as u, and two verticals in a row (川) as 2. p goes first, so 力 stays p' in 功.
  // None applies if the second key starts a radical abbreviation (vi, ni, /i).
  return replaceAll(replaceAll(key, "===", "3"), "==", "-").replace(/v\/(?!i)/g, "p").replace(/vv(?!i)/g, "5")
    .replace(/=v(?!i)/g, "7").replace(/\\n(?!i)/g, "u").replace(/4o(?!i)/g, "k").replace(/ll(?!i)/g, "2");
}

// Keys swapped as the very last step, so every rule above still reads the codes as
// written: the vertical stroke (and every other l) types as i, the radical
// abbreviations end in l, 9 and g, 5 and s, and e and b trade places, and - is the single
// horizontal (一) with = for two (二). One-to-one swaps, so they can't make two keys meet.
export const OUTPUT_KEY_SWAPS = new Map<string, string>([
  ["l", "i"], ["i", "l"], ["9", "g"], ["g", "9"], ["=", "-"], ["-", "="], ["5", "s"], ["s", "5"],
  ["e", "b"], ["b", "e"],
]);
export const swapKeys = (key: string): string => [...key].map(k => OUTPUT_KEY_SWAPS.get(k) ?? k).join("");

// Keys merged after the swaps: " (three of the unit before it) types as 3, and = (二,
// two horizontals) as 2, so 3 always means "three of" and 2 "two of". Not one-to-one:
// 众 (a", three 人) and 仨 (a3, 亻 and 三) share a3. No " is left after this.
export const OUTPUT_KEY_MERGES = new Map<string, string>([['"', "3"], ["=", "2"]]);

// The last step, after the merges: a chain shift. 厶 (d) types as q, 大 (q) as k, 言/讠
// (k) as 1, 1 (㇉, 乙, and the skip key) as s, s (two bends, vv) as w, 小/心/忄 (w) as
// y, 儿 (y) as l, and l (the end of a radical shortcut) takes the d that 厶 left. " is
// left unused (the merges freed it). One cycle over the keys in use, so it can't make
// two keys meet.
export const OUTPUT_KEY_SHIFTS = new Map<string, string>([
  ["d", "q"], ["q", "k"], ["k", "1"], ["1", "s"], ["s", "w"], ["w", "y"], ["y", "l"], ["l", "d"],
]);

/** The key a code types as: raw codes (as written in this file) through every output step. */
export const outputKey = (code: string): string => mergeKeys([[swapKeys(code)]])[0][0];

/** The typed key that ends a radical shortcut (written i in this file). */
export const radicalEnd = (): string => outputKey("i");

const mapKeys = (key: string, map: Map<string, string>) => [...key].map(k => map.get(k) ?? k).join("");

/**
 * The shape each typed key stands for: the most-used token whose whole key is that one
 * key, after every output step (人 for a, 月 for 9, 大 for k). Keys that aren't a
 * component are named by role.
 */
export function keyShapes(): Map<string, string> {
  const tokens = readCsv(dataPath("token_db.csv")).rows;
  // Plain forms beat variants (言 over 訁, 二 over 亠, 干 over 𰀁), then the most-used wins.
  const best = new Map<string, [string, number]>();
  for (const row of tokens) {
    if (!row.encoding || !row.character || isIdc(row.character)) continue;
    const key = mergeKeys([[swapKeys(KEY_RULES.compress(normalizeKey(outputCodes("." + row.encoding).replace(/[VABST.]/g, ""))))]])[0][0];
    const score = (/[VAB']/.test(row.encoding) ? 0 : 1e9) + (parseFloat(row.count) || 0);
    if (cpLen(key) === 1 && !LAYOUT_MARKERS.has(key) && score > (best.get(key)?.[1] ?? -1)) best.set(key, [row.character, score]);
  }
  const shapes = new Map([...best].map(([key, [token]]) => [key, token]));
  // Keys that mark something rather than stand for a shape.
  shapes.set("j", "扌");  // j is mostly typed for 扌, though 干 is its plain form
  shapes.set(radicalEnd(), "部");  // ends a radical shortcut
  if (!shapes.has("v")) shapes.set("v", "乛");  // any bent stroke
  if (!shapes.has("s")) shapes.set("s", "乛乛");  // two bent strokes (vv)
  shapes.set("T", "繁");  // traditional
  return shapes;
}

// Ends every full key of exactly two keys (before a trailing T), so that a two-key key
// isn't reserved for its owner: a commoner char can shorten onto it, and the owner then
// types its key with the terminator (XY=). Free in typed keys since = merged into 2.
export const TERMINATOR = "=";

/** Appends TERMINATOR to every two-key full key: XY becomes XY=, XYT becomes XY=T. */
export function addTerminators(entries: string[][]): string[][] {
  return entries.map(([key, ...rest]) => {
    const marker = key.endsWith("T") ? "T" : "";
    const body = key.slice(0, key.length - marker.length);
    // Positional forms (a_, 1_) are exact keys already: no other key ends in _ or |.
    return [cpLen(body) === 2 && !/[_|]$/.test(body) ? body + TERMINATOR + marker : key, ...rest];
  });
}

/** Applies OUTPUT_KEY_MERGES, then OUTPUT_KEY_SHIFTS, to every key. */
export function mergeKeys(entries: string[][], merges = OUTPUT_KEY_MERGES, shifts = OUTPUT_KEY_SHIFTS): string[][] {
  return entries.map(([key, ...rest]) => [mapKeys(mapKeys(key, merges), shifts), ...rest]);
}

// Stops horizontals merging (== to -, === to 3) across a component's edge: 王's last 一
// stays its own, so 玩 is 王 + 元 (j= then ==y), not j===y. Removed once keys are merged.
const FENCE = "\u0000";

/**
 * Puts a FENCE between a multi-key token that ends in a horizontal and a lone 一 token
 * after it (or a lone 一 and a multi-key token starting with one). Lone 一 tokens still
 * merge with each other, as in 元 (==y).
 */
function fenceHorizontals(tokens: string[]): string[] {
  const base = (t: string) => t.replace(/[VABST]/g, "");
  const out: string[] = [];
  let prev = "";  // base of the last real token, skipping layout markers
  for (const token of tokens) {
    const b = base(token);
    if (!b || LAYOUT_MARKERS.has(b)) { out.push(token); continue; }
    const lone = (x: string) => x === "=";
    if (prev && ((!lone(prev) && prev.endsWith("=") && lone(b)) || (lone(prev) && !lone(b) && b.startsWith("=")))) out.push(FENCE);
    out.push(token);
    prev = b;
  }
  return out;
}

// Chars whose key drops its leading layout marker even though another char's key differs
// from it only by that marker: 化 is a7, and 仑 keeps |a7.
const DROP_MARKER_FOR = new Set<Sinogram>(["化"]);

// Swappable steps of genDict, so scripts/cjk/explore_keys.ts can try other rules:
// a rewrite of each char's output token codes, and the repeat compressor.
export const KEY_RULES: { tokens?: (tokens: string[]) => string[]; compress: (key: string) => string } = {
  compress: compressDuplications,
};

/**
 * Clashes found while building the dicts, one line each, grouped by kind. gen-dict
 * prints them and writes them to outputs/dicts/clashes.txt; scripts can leave it out.
 */
export type Clashes = Map<string, string[]>;

function noteClash(clashes: Clashes | undefined, kind: string, line: string): void {
  if (!clashes) return;
  if (!clashes.has(kind)) clashes.set(kind, []);
  clashes.get(kind)!.push(line);
}

export function genDict(excludeS = false, excludeT = false, clashes?: Clashes): string[][] {
  const filteredRows = loadCharDb().rows.filter(row => row.encoding && row.encoding.trim());
  const bareKey = (row: Row) => normalizeKey(outputCodes(row.encoding.trim()).replace(/[VAB.ST]/g, ""));

  // Many traditional chars have no T of their own (釒 carries none, so 鏡 doesn't),
  // and only differ from their simplified partner by its S. Simplified is unmarked
  // in the output, so an unmarked char with a simplified char's key is traditional.
  const simplifiedKeys = new Set(filteredRows.filter(row => row.encoding.includes("S")).map(bareKey));

  // Positional forms (钅, 亻, 艹), keyed as their plain form's key plus how they sit.
  const codeOf = (row: Row) => {
    const codes = row.encoding.trim().split(".").filter(Boolean);
    return codes.length === 1 ? codes[0] : undefined;
  };
  const base = (code: string) => code.replace(/[VABST]/g, "");
  const plainCodes = new Set(filteredRows.map(codeOf).filter(c => c !== undefined && !/[VAB]/.test(c)).map(c => base(c!)));
  const formOf = (row: Row): string | undefined => {
    const code = codeOf(row);
    if (!code || !plainCodes.has(base(code))) return undefined;
    if (code.includes("A")) return SIDE_FORM;
    if (code.includes("V") && VERTICAL_FORMS.has(row.character)) return VERTICAL_FORM;
    return undefined;
  };
  // An unmarked form whose plain form also has a simplified one of it (釒 beside 钅) is traditional.
  const simplifiedForms = new Set(filteredRows.filter(row => formOf(row) && row.encoding.includes("S"))
    .map(row => base(codeOf(row)!) + formOf(row)));
  const formEntries: string[][] = [];
  for (const radical of RADICAL_ABBREVIATIONS) {
    for (const form of radical.vertical ?? []) formEntries.push([swapKeys(radical.abbreviation) + VERTICAL_FORM, form, "名詞"]);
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

    // Single components like 言 aren't the traditional half of their pair (讠).
    const rawToken = row.encoding.trim().split(".").length - 1 === 1;  // a single token code, e.g. ".mV"
    const unmarkedTraditional = !excludeS && !excludeT && !rawToken && !encoding.includes("S")
      && !encoding.includes("T") && simplifiedKeys.has(bareKey(row));

    // Simplified is the default, so only traditional is marked: once, at the end.
    const marker = encoding.includes("T") || unmarkedTraditional ? "T" : "";
    encoding = normalizeKey(encoding.replace(/[ST]/g, "") + marker).replaceAll(FENCE, "");

    const form = formOf(row);
    if (form) {
      const code = codeOf(row)!;
      const traditional = code.includes("T") || (!code.includes("S") && simplifiedForms.has(base(code) + form));
      if (excludeT && traditional) continue;
      const body = encoding.replace(/T$/, "");
      formEntries.push([swapKeys(KEY_RULES.compress(body)) + form + (traditional && !excludeS ? "T" : ""), row.character, "名詞"]);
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
    // Variant markers only describe the char itself for raw tokens.
    const variant = rawToken && [..."VAB"].some(m => row.encoding.includes(m));
    initialDict.get(encoding)!.push([row.character, variant]);
  }

  // When several keys only differ by their leading layout marker (化 _a7, 仑 |a7), none
  // drops it, except for the chars in DROP_MARKER_FOR, whose key drops its marker while
  // the rest keep theirs. (Letting the commonest char win every such tie made 22 keys
  // longer and 6 shorter once char_db had full frequency data, so it's opt-in.)
  const dropWinner = new Map<string, string>();
  for (const encoding of initialDict.keys()) {
    if (cpLen(encoding) <= 1 || !LAYOUT_MARKERS.has(chars(encoding)[0])) continue;
    if (initialDict.get(encoding)!.some(([c]) => DROP_MARKER_FOR.has(c))) dropWinner.set(cpSlice(encoding, 1), encoding);
  }

  const finalDict = new Map<string, [Sinogram, boolean, boolean][]>();
  const dropped = new Set<string>();  // Encodings that dropped their layout marker
  for (const [encoding, characters] of initialDict) {
    let finalEncoding = encoding;
    const rest = cpSlice(encoding, 1);
    // Drop a leading layout marker only if that can't land on another char's full key,
    // and no commoner char's key drops to the same place.
    if (cpLen(encoding) > 1 && LAYOUT_MARKERS.has(chars(encoding)[0]) && !initialDict.has(rest)
        && (!compositionlessEncodingsWithDuplicates.has(rest) || dropWinner.get(rest) === encoding)) {
      finalEncoding = rest;
      dropped.add(encoding);
    }

    if (!finalDict.has(finalEncoding)) finalDict.set(finalEncoding, []);
    const shortened = finalEncoding !== encoding;
    finalDict.get(finalEncoding)!.push(...characters.map(([c, variant]): [Sinogram, boolean, boolean] => [c, variant, shortened]));
  }

  // Chars can share an exact key, which the IME shows as candidates. Put the
  // plainest form last: non-variant (no V/A/B), then not shortened.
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

/**
 * Notes each group of keys that only differ by their leading layout marker (or that would
 * land on another char's full key without it), and which of them, if any, dropped it.
 */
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

/**
 * Shortens each key to the shortest prefix no other key needs. Longest keys
 * choose first, as they have the most to gain; full keys are reserved for their
 * own chars, so a shortened key never lands on another char's full key.
 */
export function shortenKeys(entries: string[][], usage?: Map<Sinogram, number>): string[][] {
  // Shorten each key's body (the key without its trailing S/T marker), then
  // re-append the marker, so pairs that differ only by marker still shorten.
  // Bodies never contain S/T, so a re-appended marker can't clash.
  // Chars with an identical key stay together, so a clash can't drop one.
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
  // With usage (corpus counts), the commonest chars pick first; otherwise, or on a tie,
  // the longest keys do, as they have the most to gain.
  // Chars with a single key of their own (SINGLE_KEY_CHARS) pick last: a short prefix is
  // wasted on them (我 is h, so it mustn't take /j from 手).
  const singles = new Set(SINGLE_KEY_CHARS.values());
  const weight = (body: string) => Math.max(0, ...[...groups.get(body)!.values()].flat().map(e => singles.has(e[1]) ? 0 : usage?.get(e[1]) ?? 0));
  for (const body of [...groups.keys()].sort((a, b) => weight(b) - weight(a) || cpLen(b) - cpLen(a) || cmp(a, b))) {
    let chosen = body;
    // Radical forms (ad_, fd|) are exact keys.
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
      // Free for a shorter key to use as its prefix, unless a marked form (bodyT) exists:
      // that full key stays in the IME, and a marked short key could land on it.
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

// Chars still over the goal after shortening type as a skip key: the start of their
// full key, SKIP_KEY, then its end. Shapes are tried in order, as [keys before, keys after].
// SKIP_KEY is what 1 (㇉) types as after OUTPUT_KEY_SHIFTS: s.
export const SKIP_KEY = "s";
export const SKIP_GOAL = 5;
export const SKIP_SHAPES: [number, number][] = [[3, 1], [2, 2]];

/**
 * Gives each char whose smol key is over SKIP_GOAL a skip key, e.g. abc"z for abcdefz.
 * A trailing T stays. A skip key is only used if no other char would get it and no
 * smol key already is it; otherwise the char tries the next shape, or keeps its key.
 */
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

// Common complex chars typed with one key. Whatever had that key on its own (a bare
// component: 口 was o, 日 was e) types as d and the key instead (口 is do). Inside
// longer keys nothing changes: o is still 口 in 中 (oi). Hardcoded from the chars that
// save the most keystrokes in real text (corpus count in char_db times keys saved),
// where that beats the cost of moving the old owners to d: so 人 keeps a, and d (which
// ends the radical shortcuts) isn't used. Which char goes on which of those keys costs
// nothing either way, so scripts/cjk/assign_single_keys.ts puts each on a key from its
// own full key where it can: the first key (10), else one inside it (14), else any (10).
export const SINGLE_KEY_CHARS = new Map<string, Sinogram>([
  // The first key of the char's full key.
  ["1", "说"], ["2", "就"], ["4", "对"], ["e", "时"], ["o", "国"], ["r", "不"], ["t", "地"], ["u", "出"], ["v", "了"],
  ["y", "经"],
  // A key inside it.
  ["0", "过"], ["3", "所"], ["7", "能"], ["8", "来"], ["9", "有"], ["b", "道"], ["g", "你"], ["h", "要"], ["i", "他"],
  ["j", "我"], ["m", "和"], ["p", "为"], ["q", "会"], ["x", "这"],
  // Neither: whatever key was left.
  ["5", "种"], ["6", "在"], ["c", "的"], ["f", "后"], ["k", "可"], ["l", "到"], ["n", "以"], ["s", "是"], ["w", "行"],
  ["z", "也"],
]);

/**
 * Applies SINGLE_KEY_CHARS to a dictionary's entries: an entry whose whole key is one of
 * those keys moves to d and that key, and each char gets its single key added.
 */
export function applySingleKeys(entries: string[][], clashes?: Clashes): string[][] {
  // A key's positional forms (1_, 1_T for 讠 and 訁) move with it.
  const single = (key: string) => SINGLE_KEY_CHARS.has(key.replace(/[_|]T?$/, ""));
  const moved = entries.map(([key, char, ...rest]) => [single(key) ? "d" + key : key, char, ...rest]);
  const taken = new Set(entries.map(([key]) => key));
  for (const [key] of entries) {
    if (single(key) && taken.has("d" + key)) throw new Error(`SINGLE_KEY_CHARS: d${key} is already a key`);
  }
  for (const [key, single] of SINGLE_KEY_CHARS) {
    const owners = entries.filter(([k]) => k === key || k.replace(/[_|]T?$/, "") === key).map(([, char]) => char);
    if (owners.length) noteClash(clashes, "Single key: the single-key char wins, the old owners move to d", `${key}: ${single} wins, ${owners.join(" ")} → d${key}`);
  }
  return [...moved, ...[...SINGLE_KEY_CHARS].map(([key, char]) => [key, char, "名詞"])];
}

/** Each key shortened to its shortest unique prefix (commonest chars first), then skip keys: smol_dict before single-key chars. */
const prefixEntries = (entries: string[][], clashes?: Clashes): string[][] =>
  skipKeys(entries, shortenKeys(entries, charUsage()), SKIP_SHAPES, clashes);

let usageCache: Map<Sinogram, number> | undefined;
/** Corpus count per char (char_db's count column), so the commonest chars get the shortest prefixes. */
export function charUsage(): Map<Sinogram, number> {
  usageCache ??= new Map(loadCharDb().rows.filter(r => parseFloat(r.count) > 0).map(r => [r.character, parseFloat(r.count)]));
  return usageCache;
}

/** smol_dict's keys: prefixEntries, then single-key chars. */
export const smolEntries = (entries: string[][]): string[][] => applySingleKeys(prefixEntries(entries));

/**
 * What the IME gets: every full key (it completes prefixes itself), plus the smol keys
 * it can't reach that way: the skip keys, and traditional short keys. Fails if one of
 * those would land on another char's full key.
 */
export function imeEntries(entries: string[][], smol: string[][]): string[][] {
  const fullKeys = new Map<string, string[]>();
  for (const [key, char] of entries) fullKeys.set(char, [...(fullKeys.get(char) ?? []), key]);
  const owners = new Map<string, Set<string>>();
  for (const [key, char] of entries) owners.set(key, (owners.get(key) ?? new Set()).add(char));
  const extras = smol.filter(([key, char]) => !(fullKeys.get(char) ?? []).some(full => full.startsWith(key)));
  const clashes = extras.filter(([key, char]) => [...(owners.get(key) ?? [])].some(c => c !== char));
  if (clashes.length) throw new Error(`ime_dict: extra keys on other chars' full keys: ${clashes.map(([k, c]) => `${k} ${c}`).join(", ")}`);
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
    .sort((a, b) => rank(a) - rank(b));  // Commonest first among same-stroke chars

  const entries = rows.map(row => [swapKeys(strokesToKeys(row.strokes).join("")), row.character, "名詞"]);
  writeDict(outputPath("stroke_dict.txt"), entries, comments);
  noteSharedKeys(clashes, "stroke_dict.txt: shared stroke keys (all kept as candidates, commonest first)", entries);

  console.log(`Generated stroke_dict.txt with ${rows.length} entries`);
}

/** Notes every key that several chars share, listing them in the dict's candidate order. */
function noteSharedKeys(clashes: Clashes | undefined, kind: string, entries: string[][]): void {
  const byKey = new Map<string, Sinogram[]>();
  for (const [key, char] of [...entries].sort((a, b) => cmp(a[0], b[0]))) byKey.set(key, [...(byKey.get(key) ?? []), char]);
  for (const [key, shared] of byKey) if (shared.length > 1) noteClash(clashes, kind, `${key}: ${shared.join(" ")}`);
}

/** Prints the clashes in full, except the long kinds, which only get a count; all go in clashesPath. */
function reportClashes(clashes: Clashes, clashesPath = outputPath("clashes.txt"), maxPrinted = 200): void {
  const out: string[] = [];
  for (const [kind, found] of clashes) {
    out.push(`\n${kind}: ${found.length}`, ...found.map(line => `  ${line}`));
    console.log(`\n⚠ ${kind}: ${found.length}`);
    if (found.length <= maxPrinted) for (const line of found) console.log(`  ${line}`);
    else console.log(`  (too many to print; see ${clashesPath})`);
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
      t: { type: "boolean", default: false },  // Only include traditional characters
      s: { type: "boolean", default: false },  // Only include simplified characters
      tokens: { type: "string", default: dataPath("token_db.csv") },  // Path to token_db.csv
      "use-strokes": { type: "string" },  // Use the character's strokes as the code
      dict: { type: "string", short: "d", default: outputPath("dict.txt") },  // Path to dictionary file
      // Ignore traditional/simplified variants when listing duplicates
      "ignore-variants": { type: "boolean", default: false },
      // Enable interactive mode for encoding clashes
      interactive: { type: "boolean", short: "i", default: false },
      n: { type: "string", default: "10" },
    },
  });
  if (positionals.length > 1) throw new Error(`unrecognized arguments: ${positionals.slice(1).join(" ")}`);
  if (!/^\s*[+-]?\d+\s*$/.test(args.n!)) throw new Error(`argument -n: invalid int value: '${args.n}'`);
  const command = positionals[0];  // gen-dict, show-dupes, gen-tokens, show-longest, update-encoding

  if (command === "gen-dict") {
    const clashes: Clashes = new Map();
    const entries = genDict(args.s, args.t, clashes);
    const prefixes = prefixEntries(entries, clashes);
    const shortened = genPrefixDict(prefixes, clashes);
    // Same-key chars all stay, as IME candidates; listed in the dicts' order.
    noteSharedKeys(clashes, "smol_dict.txt: shared keys (all kept as candidates)", shortened);
    // Every dict's comment shows both shape keys: the short one, and the full dict.txt one.
    const fullKeys = new Map(entries.map(([key, char]) => [char, key]));
    const comments = new Map(shortened.map(([key, char]) => [char, keyComment(key, fullKeys.get(char)!)]));
    writeDict(outputPath("dict.txt"), entries, comments);
    writeDict(outputPath("smol_dict.txt"), shortened, comments);
    // Single keys go on last, over full keys and prefixes alike, so a bare o is 道, not 口.
    writeDict(outputPath("ime_dict.txt"), applySingleKeys(imeEntries(entries, prefixes)), comments);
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
