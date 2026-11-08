#!/usr/bin/env -S npx tsx
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { readCsv } from "../../src/cjk/csv.ts";
import { isStrokes } from "../../src/cjk/sinograms.ts";
import { lines } from "../../src/cjk/text.ts";

const ROOT = fileURLToPath(new URL("../../", import.meta.url));
const CHAR_DB = resolve(ROOT, "data/char_db.csv");
const SMOL_DICT = resolve(ROOT, "outputs/dicts/smol_dict.txt");
const DEFAULT_OUT = resolve(ROOT, "outputs/romaji_table.tsv");

const MAX_ENTRIES = 10000;
const MAX_IMPORT_BYTES = 100 * 1024;

type TableRow = [input: string, output: string];

function frequencyRanksOfFewStrokeChars(maxStrokes: number): Map<string, number> {
  const rankOf = (freqRank: string | undefined) => (freqRank ? parseFloat(freqRank) : Infinity);
  const fewStrokes = readCsv(CHAR_DB).rows
    .filter(row => isStrokes(row.strokes) && row.strokes.length <= maxStrokes)
    .map((row): [string, number] => [row.character, rankOf(row.freq_rank)]);
  return new Map(fewStrokes);
}

function charsByCode(): Map<string, string[]> {
  const byCode = new Map<string, string[]>();
  for (const line of lines(readFileSync(SMOL_DICT, "utf-8"))) {
    const [code, char] = line.split("\t");
    byCode.set(code, [...(byCode.get(code) ?? []), char]);
  }
  return byCode;
}

function baseTable(path: string | undefined): TableRow[] {
  if (!path) return [];
  return lines(readFileSync(path, "utf-8")).map(line => {
    const [input, output] = line.split("\t");
    return [input, output];
  });
}

function oracleRows(maxStrokes: number, takenInputs: Set<string>): { rows: TableRow[]; skipped: string[] } {
  const rankOf = frequencyRanksOfFewStrokeChars(maxStrokes);
  const rows: TableRow[] = [];
  const skipped: string[] = [];
  for (const [code, candidates] of charsByCode()) {
    const eligible = candidates.filter(char => rankOf.has(char));
    if (eligible.length === 0) continue;
    const commonest = eligible.reduce((best, char) => (rankOf.get(char)! < rankOf.get(best)! ? char : best));
    if (takenInputs.has(code)) skipped.push(`${code}: already in the base table`);
    else rows.push([code, commonest]);
    if (candidates.length > 1) skipped.push(`${code}: gave ${commonest}, dropping ${candidates.join(" ")}`);
  }
  return { rows, skipped };
}

function main(): void {
  const { values: args } = parseArgs({
    options: {
      "max-strokes": { type: "string", default: "3" },
      base: { type: "string" },
      out: { type: "string", default: DEFAULT_OUT },
    },
  });
  const base = baseTable(args.base);
  const { rows, skipped } = oracleRows(Number(args["max-strokes"]), new Set(base.map(([input]) => input)));
  const text = [...base, ...rows].map(row => `${row.join("\t")}\n`).join("");
  const bytes = Buffer.byteLength(text);

  mkdirSync(dirname(args.out!), { recursive: true });
  writeFileSync(args.out!, text);
  console.log(`Wrote ${args.out} with ${base.length} base rows and ${rows.length} Oracle rows (${bytes} bytes)`);
  for (const reason of skipped) console.log(`  skipped ${reason}`);
  if (base.length + rows.length > MAX_ENTRIES) console.log(`Warning: over GJI's ${MAX_ENTRIES}-entry limit`);
  if (bytes >= MAX_IMPORT_BYTES) console.log(`Warning: over GJI's ${MAX_IMPORT_BYTES}-byte import limit`);
}

main();
