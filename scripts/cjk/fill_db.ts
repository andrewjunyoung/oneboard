#!/usr/bin/env -S npx tsx
/**
 * Fills the gaps in char_db that keep chars out of the dicts. Run from src/cjk:
 *
 *   npx tsx scripts/cjk/fill_db.ts --ids <ids.txt> --strokes <stroke.dict.yaml>
 *
 * ids.txt is github.com/cjkvi/cjkvi-ids, stroke.dict.yaml is github.com/rime/rime-stroke.
 * Blanks are filled, and two kinds of broken composition are repaired: parts with no
 * token (which leave the char untypeable) are expanded, and compositions that use 竹
 * as a placeholder where the char has none (所, 叟) are rebuilt from the IDS.
 * Run update-encoding and gen-dict afterwards.
 */
import { appendFileSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { formatCsv, isNA, readCsv, writeCsv, type Row } from "../../src/cjk/src/csv.ts";
import { commonChars, isStrokes } from "../../src/cjk/src/sinograms.ts";
import { chars, cpLen, lines } from "../../src/cjk/src/text.ts";

const DATA = fileURLToPath(new URL("../../data/", import.meta.url));

// Stroke spelled as the token for that stroke, for components with no usable IDS.
const STROKE_TOKENS: Record<string, string> = { "-": "一", i: "丨", j: "丿", l: "丶", v: "乛" };

// Components cjkvi-ids lists as atomic, but which are built from existing tokens.
const EXTRA_IDS = new Map<string, string>([["衤", "⿰礻丶"]]);

/** cjkvi-ids lines: U+88AB<tab>被<tab>⿰衤皮[GJK]<tab>..., minus the region tags. */
function loadIds(path: string): Map<string, string[]> {
  const ids = new Map<string, string[]>();
  for (const line of lines(readFileSync(path, "utf-8"))) {
    const [code, char, ...variants] = line.split("\t");
    if (code.startsWith("U+")) ids.set(char, variants.map(v => v.replace(/\[.*\]$/, "")));
  }
  return ids;
}

/**
 * rime-stroke lines: 被<tab>nzspnzs.... Chars with several readings list the
 * CNS11643 (Taiwan) one first, then the PRC one, which is the one we want: it
 * matches char_db 2.8x as often, and the CNS one often splits strokes (这, 对, 时).
 */
function loadStrokes(path: string): Map<string, string> {
  const spelling: Record<string, string> = { h: "-", s: "i", p: "j", n: "l", z: "v" };
  const readings = new Map<string, Set<string>>();
  for (const line of lines(readFileSync(path, "utf-8"))) {
    const [char, code] = line.split("\t");
    if (char && cpLen(char) === 1 && /^[hspnz]+$/.test(code ?? "")) {
      if (!readings.has(char)) readings.set(char, new Set());
      readings.get(char)!.add(chars(code).map(c => spelling[c]).join(""));
    }
  }
  return new Map([...readings].map(([char, set]) => {
    const [first, second] = set;
    return [char, second ?? first];
  }));
}

const { values: args } = parseArgs({ options: { ids: { type: "string" }, strokes: { type: "string" } } });
if (!args.ids || !args.strokes) throw new Error("--ids and --strokes are required");

const ids = loadIds(args.ids);
const strokeSource = loadStrokes(args.strokes);
const { header, rows } = readCsv(DATA + "char_db.csv");
const recorded = new Set(readCsv(DATA + "decomposition_db.csv").rows.map(d => d.component));
const tokens = new Set(readCsv(DATA + "token_db.csv").rows.filter(t => !isNA(t.encoding)).map(t => t.character));

const byChar = new Map(rows.map(r => [r.character, r]));
const required = commonChars(rows);
for (const char of required) {
  if (!byChar.has(char) && !tokens.has(char)) {
    const row: Row = { character: char, strokes: "", decomposition: "" };
    rows.push(row);
    byChar.set(char, row);
  }
}

let strokesFilled = 0;
const noStrokes: string[] = [];
for (const row of rows) {
  if (isStrokes(row.strokes)) continue;
  const strokes = strokeSource.get(row.character);
  if (strokes) {
    row.strokes = strokes;
    strokesFilled += 1;
  } else {
    noStrokes.push(row.character);
  }
}

const spelledInStrokes = new Map<string, number>();

// 竹 written as a component of chars that don't contain it, per their IDS.
const BAMBOO = new Set(["竹", "⺮", "𥫗"]);

/** Whether a char's IDS contains bamboo anywhere, or undefined if it has no IDS. */
function hasBamboo(char: string, parents = new Set<string>()): boolean | undefined {
  const variants = (ids.get(char) ?? []).filter(v => v !== char);
  if (!variants.length || parents.has(char)) return undefined;
  const inside = new Set([...parents, char]);
  return variants.some(v => chars(v).some(c => BAMBOO.has(c) || hasBamboo(c, inside) === true));
}

const falseBamboo = new Set(rows.filter(r => !isNA(r.composition) && r.composition.includes("竹")
  && !BAMBOO.has(r.character) && hasBamboo(r.character) === false).map(r => r.character));

/** Expands a char down to tokens, or spells it in strokes if its IDS doesn't get there. */
function expand(char: string, parents: Set<string>): string | null {
  if (tokens.has(char)) return char;
  if (parents.has(char)) return null;

  const row = byChar.get(char);
  const own = falseBamboo.has(char) ? undefined : row?.composition;
  const candidates = [EXTRA_IDS.get(char), own, ...(ids.get(char) ?? [])];
  for (const candidate of candidates) {
    if (isNA(candidate) || candidate === char) continue;
    const parts = chars(candidate).map(c => expand(c, new Set([...parents, char])));
    if (parts.every(p => p !== null)) return parts.join("");
  }

  const strokes = row?.strokes ?? strokeSource.get(char);
  if (!isStrokes(strokes)) return null;
  if (parents.size) spelledInStrokes.set(char, (spelledInStrokes.get(char) ?? 0) + 1);
  return chars(strokes).map(s => STROKE_TOKENS[s]).join("");
}

const unresolved: string[] = [];
const fullySpelled: string[] = [];
let compositionsFilled = 0;
const newDecompositions: string[][] = [];
for (const char of required) {
  const row = byChar.get(char);
  if (!row || tokens.has(char) || !isNA(row.composition)) continue;

  const composition = expand(char, new Set());
  if (!composition) {
    unresolved.push(char);
    continue;
  }
  row.composition = composition;
  compositionsFilled += 1;

  const source = (ids.get(char) ?? []).find(v => v !== char);
  if (!source) fullySpelled.push(char);
  else if (!recorded.has(char)) newDecompositions.push([char, source]);
}

// Rebuild false-bamboo compositions, then expand any part that has no token.
const rebuilt: string[] = [], expanded: string[] = [], stillUntypeable: string[] = [];
for (const row of rows) {
  if (isNA(row.composition)) continue;
  if (falseBamboo.has(row.character)) {
    const composition = expand(row.character, new Set());
    if (composition) {
      row.composition = composition;
      rebuilt.push(row.character);
    }
  }
  const parts = chars(row.composition);
  if (parts.every(c => tokens.has(c))) continue;
  const repaired = parts.map(c => (tokens.has(c) ? c : expand(c, new Set([row.character])) ?? c)).join("");
  if (repaired !== row.composition) {
    row.composition = repaired;
    expanded.push(row.character);
  }
  if (!chars(row.composition).every(c => tokens.has(c))) stillUntypeable.push(row.character);
}

writeCsv(DATA + "char_db.csv", header, rows);
appendFileSync(DATA + "decomposition_db.csv", formatCsv(newDecompositions, "\n"));  // Rewriting would drop stray cells

console.log(`char_db: ${rows.length} rows; filled ${strokesFilled} strokes, ${compositionsFilled} compositions`);
console.log(`No strokes (${noStrokes.length}): ${noStrokes.join("")}`);
console.log(`No composition (${unresolved.length}): ${unresolved.join("")}`);
console.log(`Atomic, spelled in strokes (${fullySpelled.length}): ${fullySpelled.join("")}`);
console.log(`Rebuilt false-bamboo compositions (${rebuilt.length}): ${rebuilt.join("")}`);
console.log(`Expanded parts with no token (${expanded.length}): ${expanded.join("")}`);
console.log(`Still untypeable (${stillUntypeable.length}): ${stillUntypeable.join("")}`);
console.log("Components spelled in strokes: "
  + [...spelledInStrokes].sort((a, b) => b[1] - a[1]).map(([c, n]) => `${c}×${n}`).join(" "));
