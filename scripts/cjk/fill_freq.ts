#!/usr/bin/env -S npx tsx
/**
 * Fills blank freq_rank and count cells in char_db.csv from Jun Da's modern Chinese
 * character frequency list, the source the existing values came from. Cells that
 * already have a value are kept; any that disagree with the list are reported.
 *
 *   npx tsx scripts/cjk/fill_freq.ts <list.html> [--dry-run]
 *
 * <list.html> is https://lingua.mtsu.edu/chinese-computing/statistics/char/list.php?Which=MO
 * saved as is (GB2312) or converted to UTF-8. It's treated as data only: rows of
 * rank, char and count are taken with a strict pattern and everything else is ignored.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { readCsv, writeCsv } from "../../src/cjk/src/csv.ts";

const CHAR_DB = join(fileURLToPath(new URL("../../", import.meta.url)), "data/char_db.csv");

/** rank and count per char, from rows like "1\t的\t7922684\t...". */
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

function main(): void {
  const { values: args, positionals } = parseArgs({ allowPositionals: true, options: { "dry-run": { type: "boolean", default: false } } });
  if (positionals.length !== 1) throw new Error("usage: fill_freq.ts <list.html> [--dry-run]");
  const list = parseList(positionals[0]);
  const { header, rows } = readCsv(CHAR_DB);
  const blank = (v: string | undefined) => !v || v === "NaN";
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
  if (!args["dry-run"]) writeCsv(CHAR_DB, header, rows);
}

main();
