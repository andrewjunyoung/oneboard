#!/usr/bin/env -S npx tsx
import { readFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { readCsv } from "../../src/cjk/csv.ts";
import { dataPath } from "../../src/cjk/index.ts";
import { chars, cpLen, fixed, isMain, lines, pct } from "../../src/cjk/text.ts";

export interface CodeEntry {
  char: string;
  code: string;
  weight: number;
}

export interface CodeTable {
  name: string;
  entries: CodeEntry[];
  ranked: boolean;
}

export interface TableStats {
  name: string;
  meanKeys: number;
  shareByLength: Map<number, number>;
  charsByLength: Map<number, number>;
  shareNeedingSelection: number | undefined;
}

export interface Comparison {
  sharedChars: number;
  textCoverage: number;
  stats: TableStats[];
}

const isSingleChar = (s: string): boolean => cpLen(s) === 1;

export function readRimeDict(name: string, path: string): CodeTable {
  const body = lines(readFileSync(path, "utf8"));
  const start = body.indexOf("...") + 1;
  const entries: CodeEntry[] = [];
  for (const line of body.slice(start)) {
    if (line === "" || line.startsWith("#")) continue;
    const [char, code, weight] = line.split("\t");
    if (code === undefined || !isSingleChar(char)) continue;
    entries.push({
      char,
      code,
      weight: Number(weight ?? 0),
    });
  }
  return {
    name,
    entries,
    ranked: true,
  };
}

export function readOracleDict(name: string, path: string): CodeTable {
  const entries: CodeEntry[] = [];
  const body = lines(readFileSync(path, "utf8"));
  body.forEach(line => {
    const [code, char] = line.split("\t");
    if (char === undefined || !isSingleChar(char)) return;
    entries.push({
      char,
      code,
      weight: 0,
    });
  });
  return {
    name,
    entries,
    ranked: false,
  };
}

export function readCharCounts(): Map<string, number> {
  const counts = new Map<string, number>();
  for (const row of readCsv(dataPath("char_db.csv")).rows) {
    const count = Number(row.count);
    if (row.count !== "" && count > 0) counts.set(row.character, count);
  }
  return counts;
}

function shortestCodes(table: CodeTable): Map<string, CodeEntry> {
  const best = new Map<string, CodeEntry>();
  for (const entry of table.entries) {
    const current = best.get(entry.char);
    if (current === undefined || entry.code.length < current.code.length) best.set(entry.char, entry);
  }
  return best;
}

function isFirstCandidate(table: CodeTable, entry: CodeEntry): boolean {
  return !table.entries.some(other =>
    other.code === entry.code &&
    other.char !== entry.char &&
    other.weight > entry.weight
  );
}

function candidatesByCode(table: CodeTable): CodeTable[] {
  const groups = new Map<string, CodeEntry[]>();
  for (const entry of table.entries) {
    const group = groups.get(entry.code) ?? [];
    group.push(entry);
    groups.set(entry.code, group);
  }
  return [...groups.values()].map(entries => ({
    name: table.name,
    entries,
    ranked: table.ranked,
  }));
}

function tableStats(table: CodeTable, shared: string[], counts: Map<string, number>): TableStats {
  const best = shortestCodes(table);
  const groups = new Map<string, CodeTable>();
  for (const group of candidatesByCode(table)) groups.set(group.entries[0].code, group);
  const total = shared.reduce((sum, char) => sum + (counts.get(char) ?? 0), 0);
  const shareByLength = new Map<number, number>();
  const charsByLength = new Map<number, number>();
  let keySum = 0, needingSelection = 0;
  for (const char of shared) {
    const entry = best.get(char);
    const count = counts.get(char) ?? 0;
    if (entry === undefined) continue;
    const length = chars(entry.code).length;
    keySum += length * count;
    shareByLength.set(length, (shareByLength.get(length) ?? 0) + count / total);
    charsByLength.set(length, (charsByLength.get(length) ?? 0) + 1);
    const group = groups.get(entry.code);
    if (group !== undefined && !isFirstCandidate(group, entry)) needingSelection += count;
  }
  return {
    name: table.name,
    meanKeys: keySum / total,
    shareByLength,
    charsByLength,
    shareNeedingSelection: table.ranked ? needingSelection / total : undefined,
  };
}

export function compareTables(tables: CodeTable[], counts: Map<string, number>): Comparison {
  const charSets = tables.map(table => new Set(table.entries.map(entry => entry.char)));
  const shared = [...counts.keys()].filter(char => charSets.every(set => set.has(char)));
  const allText = [...counts.values()].reduce((sum, count) => sum + count, 0);
  const sharedText = shared.reduce((sum, char) => sum + (counts.get(char) ?? 0), 0);
  return {
    sharedChars: shared.length,
    textCoverage: sharedText / allText,
    stats: tables.map(table => tableStats(table, shared, counts)),
  };
}

function report(comparison: Comparison): void {
  const coverage = pct(comparison.textCoverage, 3);
  console.log(`shared chars: ${comparison.sharedChars}, text coverage: ${coverage}`);
  const maxLength = Math.max(...comparison.stats.flatMap(stats => [...stats.shareByLength.keys()]));
  console.log(["keys", ...comparison.stats.map(stats => stats.name)].join("\t"));
  for (let length = 1; length <= maxLength; length++) {
    const shares = comparison.stats.map(stats => {
      const share = pct(stats.shareByLength.get(length) ?? 0, 1);
      return `${share} (${stats.charsByLength.get(length) ?? 0})`;
    });
    console.log([String(length), ...shares].join("\t"));
  }
  console.log(["mean", ...comparison.stats.map(stats => fixed(stats.meanKeys, 3))].join("\t"));
  const selection = comparison.stats.map(stats =>
    stats.shareNeedingSelection === undefined ? "unranked" : pct(stats.shareNeedingSelection, 1)
  );
  console.log(["not 1st", ...selection].join("\t"));
}

if (isMain(import.meta)) {
  const { values } = parseArgs({
    options: {
      oracle: {
        type: "string",
        default: "outputs/dicts/smol_dict.txt",
      },
      wubi: {
        type: "string",
        default: "data/wubi/wubi86.dict.yaml",
      },
      huma: {
        type: "string",
        default: "data/huma/tiger.dict.yaml",
      },
    },
  });
  const tables = [
    readRimeDict("Wubi 86", values.wubi),
    readRimeDict("Huma", values.huma),
    readOracleDict("Oracle", values.oracle),
  ];
  report(compareTables(tables, readCharCounts()));
}
