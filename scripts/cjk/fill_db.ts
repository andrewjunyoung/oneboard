#!/usr/bin/env -S npx tsx
import { appendFileSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { formatCsv, readCsv, writeCsv, type Row } from "../../src/cjk/csv.ts";
import { sinograms } from "../../src/cjk/glyph.ts";
import { commonChars, isStrokes } from "../../src/cjk/sinograms.ts";
import { chars, cpLen, lines } from "../../src/cjk/text.ts";

const DATA = fileURLToPath(new URL("../../data/", import.meta.url));

const STROKE_TOKENS: Record<string, string> = { "-": "一", i: "丨", j: "丿", l: "丶", v: "乛" };

const EXTRA_IDS = new Map<string, string>([["衤", "⿰礻丶"]]);

function loadIds(path: string): Map<string, string[]> {
  const ids = new Map<string, string[]>();
  for (const line of lines(readFileSync(path, "utf-8"))) {
    const [code, char, ...variants] = line.split("\t");
    if (code.startsWith("U+")) ids.set(char, variants.map(v => v.replace(/\[.*\]$/, "")));
  }
  return ids;
}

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

const { values: args } = parseArgs({
  options: {
    ids: { type: "string" },
    strokes: { type: "string" },
    chars: { type: "string", default: "" },
  },
});
if (!args.ids || !args.strokes) throw new Error("--ids and --strokes are required");

const ids = loadIds(args.ids);
const strokeSource = loadStrokes(args.strokes);
const { header, rows } = readCsv(DATA + "char_db.csv");
const recorded = new Set(readCsv(DATA + "decomposition_db.csv").rows.map(d => d.component));
const tokens = new Set(readCsv(DATA + "token_db.csv").rows.filter(t => t.encoding).map(t => t.character));

const byChar = new Map(rows.map(r => [r.character, r]));
const required = new Set([...commonChars(rows), ...sinograms(...chars(args.chars))]);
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

const BAMBOO = new Set(["竹", "⺮", "𥫗"]);

function hasBamboo(char: string, parents = new Set<string>()): boolean | undefined {
  const variants = (ids.get(char) ?? []).filter(v => v !== char);
  if (!variants.length || parents.has(char)) return undefined;
  const inside = new Set([...parents, char]);
  return variants.some(v => chars(v).some(c => BAMBOO.has(c) || hasBamboo(c, inside) === true));
}

const falseBamboo = new Set(rows.filter(r => r.composition && r.composition.includes("竹")
  && !BAMBOO.has(r.character) && hasBamboo(r.character) === false).map(r => r.character));

function expand(char: string, parents: Set<string>): string | null {
  if (tokens.has(char)) return char;
  if (parents.has(char)) return null;

  const row = byChar.get(char);
  const own = falseBamboo.has(char) ? undefined : row?.composition;
  const candidates = [EXTRA_IDS.get(char), own, ...(ids.get(char) ?? [])];
  for (const candidate of candidates) {
    if (!candidate || candidate === char) continue;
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
  if (!row || tokens.has(char) || row.composition) continue;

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

const rebuilt: string[] = [], expanded: string[] = [], stillUntypeable: string[] = [];
for (const row of rows) {
  if (!row.composition) continue;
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
appendFileSync(DATA + "decomposition_db.csv", formatCsv(newDecompositions));

console.log(`char_db: ${rows.length} rows; filled ${strokesFilled} strokes, ${compositionsFilled} compositions`);
console.log(`No strokes (${noStrokes.length}): ${noStrokes.join("")}`);
console.log(`No composition (${unresolved.length}): ${unresolved.join("")}`);
console.log(`Atomic, spelled in strokes (${fullySpelled.length}): ${fullySpelled.join("")}`);
console.log(`Rebuilt false-bamboo compositions (${rebuilt.length}): ${rebuilt.join("")}`);
console.log(`Expanded parts with no token (${expanded.length}): ${expanded.join("")}`);
console.log(`Still untypeable (${stillUntypeable.length}): ${stillUntypeable.join("")}`);
console.log("Components spelled in strokes: "
  + [...spelledInStrokes].sort((a, b) => b[1] - a[1]).map(([c, n]) => `${c}×${n}`).join(" "));
