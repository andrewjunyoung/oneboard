#!/usr/bin/env -S npx tsx
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { readCsv, writeCsv, type Row } from "../../src/cjk/csv.ts";

const CHAR_DB = join(fileURLToPath(new URL("../../", import.meta.url)), "data/char_db.csv");

const blank = (v: string | undefined): boolean => !v || v === "NaN";

function parseList(path: string): Map<string, [number, number]> {
  const bytes = readFileSync(path);
  const utf8 = new TextDecoder("utf-8", { fatal: false }).decode(bytes);
  const text = /的/.test(utf8) ? utf8 : new TextDecoder("gb18030").decode(bytes);
  const list = new Map<string, [number, number]>();
  for (const m of text.matchAll(/(?:^|<br>|\n)(\d{1,5})\t(\p{Script=Han})\t(\d{1,9})\t/gu)) {
    if (!list.has(m[2])) list.set(m[2], [Number(m[1]), Number(m[3])]);
  }
  if (list.size < 1000) throw new Error(`only ${list.size} rows parsed from ${path}; is it the right file?`);
  return list;
}

function fillBlanks(rows: Row[], list: Map<string, [number, number]>): void {
  let filled = 0;
  const conflicts: string[] = [];
  for (const row of rows) {
    const hit = list.get(row.character);
    if (!hit) continue;
    const [rank, count] = hit;
    if (blank(row.freq_rank) && blank(row.count)) {
      row.freq_rank = `${rank}.0`;
      row.count = `${count}.0`;
      filled++;
    } else if (parseFloat(row.freq_rank) !== rank || parseFloat(row.count) !== count) {
      conflicts.push(`${row.character} has ${row.freq_rank}/${row.count}, list says ${rank}/${count}`);
    }
  }
  console.log(`${list.size} chars in the list; filled ${filled} blank rows; ${conflicts.length} disagree (kept as is)`);
  for (const c of conflicts.slice(0, 20)) console.log("  " + c);
}

function appendUnranked(rows: Row[], list: Map<string, [number, number]>): void {
  const byChar = new Map(rows.map(r => [r.character, r]));
  const ranks = rows.map(r => parseFloat(r.freq_rank)).filter(Number.isFinite);
  const lastRank = Math.max(0, ...ranks);
  const unranked = [...list.keys()].filter(char => blank(byChar.get(char)?.freq_rank));
  let added = 0;
  unranked.forEach((char, i) => {
    const existing = byChar.get(char);
    const row = existing ?? { character: char, strokes: "", decomposition: "" };
    row.freq_rank = `${lastRank + 1 + i}.0`;
    if (!existing) {
      rows.push(row);
      added++;
    }
  });
  const range = `${lastRank + 1}-${lastRank + unranked.length}`;
  console.log(`${list.size} chars in the list; ranked ${unranked.length} as ${range}; ${added} are new rows`);
}

function main(): void {
  const { values: args, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      "dry-run": { type: "boolean", default: false },
      append: { type: "boolean", default: false },
    },
  });
  if (positionals.length !== 1) throw new Error("usage: fill_freq.ts <list.html> [--append] [--dry-run]");
  const list = parseList(positionals[0]);
  const { header, rows } = readCsv(CHAR_DB);
  if (args.append) appendUnranked(rows, list);
  else fillBlanks(rows, list);
  if (!args["dry-run"]) writeCsv(CHAR_DB, header, rows);
}

main();
