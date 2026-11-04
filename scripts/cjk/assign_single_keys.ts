#!/usr/bin/env -S npx tsx
/**
 * Reassigns SINGLE_KEY_CHARS so each char sits, where possible, on a key from its own
 * full key: best the first key (typing it starts the char anyway), else any key in it.
 * The set of keys and chars stays the same, so the old owners moved to d, and every
 * keystroke count, are unchanged: only which char is on which key moves.
 *
 *   npx tsx scripts/cjk/assign_single_keys.ts
 *
 * Prints the new map as a TS literal for index.ts, and a before/after table.
 */
import { genDict, SINGLE_KEY_CHARS } from "../../src/cjk/index.ts";


const FIRST = 2, INSIDE = 1, KEEP = 0.01;  // KEEP: on ties, leave a char where it is

const fullKey = new Map<string, string>();
for (const [key, char] of genDict()) if (!fullKey.has(char)) fullKey.set(char, key);

const keys = [...SINGLE_KEY_CHARS.keys()];
const chars = [...SINGLE_KEY_CHARS.values()];
const weight = (char: string, key: string): number => {
  const full = [...(fullKey.get(char) ?? "")];
  const base = full[0] === key ? FIRST : full.includes(key) ? INSIDE : 0;
  return base + (SINGLE_KEY_CHARS.get(key) === char ? KEEP : 0);
};

/** Hungarian algorithm (min cost) on a square matrix; returns col assigned to each row. */
function hungarian(cost: number[][]): number[] {
  const n = cost.length, INF = Infinity;
  const u = new Array(n + 1).fill(0), v = new Array(n + 1).fill(0);
  const p = new Array(n + 1).fill(0), way = new Array(n + 1).fill(0);
  for (let i = 1; i <= n; i++) {
    p[0] = i;
    let j0 = 0;
    const minv = new Array(n + 1).fill(INF), used = new Array(n + 1).fill(false);
    do {
      used[j0] = true;
      const i0 = p[j0];
      let delta = INF, j1 = 0;
      for (let j = 1; j <= n; j++) {
        if (used[j]) continue;
        const cur = cost[i0 - 1][j - 1] - u[i0] - v[j];
        if (cur < minv[j]) { minv[j] = cur; way[j] = j0; }
        if (minv[j] < delta) { delta = minv[j]; j1 = j; }
      }
      for (let j = 0; j <= n; j++) {
        if (used[j]) { u[p[j]] += delta; v[j] -= delta; } else minv[j] -= delta;
      }
      j0 = j1;
    } while (p[j0] !== 0);
    do { const j1 = way[j0]; p[j0] = p[j1]; j0 = j1; } while (j0);
  }
  const rowToCol = new Array(n);
  for (let j = 1; j <= n; j++) rowToCol[p[j] - 1] = j - 1;
  return rowToCol;
}

const assignment = hungarian(chars.map(c => keys.map(k => -weight(c, k))));
const result = chars.map((char, i) => ({ char, key: keys[assignment[i]], old: keys[i], full: fullKey.get(char)! }));

const label = (r: typeof result[number]) => [...r.full][0] === r.key ? "first" : r.full.includes(r.key) ? "inside" : "-";
const count = (l: string) => result.filter(r => label(r) === l).length;
const oldLabel = (r: typeof result[number]) => [...r.full][0] === r.old ? "first" : r.full.includes(r.old) ? "inside" : "-";

console.log("char  full key   old  new  match");
for (const r of result) console.log(`${r.char}    ${r.full.padEnd(9)}  ${r.old.padEnd(3)}  ${r.key.padEnd(3)}  ${label(r)}`);
console.log(`\nbefore: first ${result.filter(r => oldLabel(r) === "first").length}, inside ${result.filter(r => oldLabel(r) === "inside").length}`);
console.log(`after:  first ${count("first")}, inside ${count("inside")}, unmatched ${count("-")}\n`);

const sorted = [...result].sort((a, b) => label(a).localeCompare(label(b)) || a.key.localeCompare(b.key));
console.log(sorted.map(r => `["${r.key.replace(/\\/g, "\\\\")}", "${r.char}"]`).join(", "));
