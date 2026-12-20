#!/usr/bin/env -S npx tsx
import { lookup } from "../../src/cjk/glyph.ts";
import type { Keystroke, Sinogram } from "../../src/cjk/types/types.tsx";
import { genDict, SINGLE_KEY_CHARS } from "../../src/cjk/index.ts";


const FIRST = 2, INSIDE = 1, KEEP = 0.01;

const fullKey = new Map<string, string>();
for (const { key, char } of genDict()) {
  if (!fullKey.has(char)) fullKey.set(char, key);
}

const keys = [...SINGLE_KEY_CHARS.keys()];
const chars = [...SINGLE_KEY_CHARS.values()];
const weight = (char: Sinogram, key: Keystroke): number => {
  const full = [...(fullKey.get(char) ?? "")];
  const base = full[0] === key ? FIRST : full.includes(key) ? INSIDE : 0;
  return base + (lookup(SINGLE_KEY_CHARS, key) === char ? KEEP : 0);
};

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
        if (cur < minv[j]) {
          minv[j] = cur;
          way[j] = j0;
        }
        if (minv[j] < delta) {
          delta = minv[j];
          j1 = j;
        }
      }
      for (let j = 0; j <= n; j++) {
        if (used[j]) {
          u[p[j]] += delta;
          v[j] -= delta;
        } else {
          minv[j] -= delta;
        }
      }
      j0 = j1;
    } while (p[j0] !== 0);
    do {
      const j1 = way[j0];
      p[j0] = p[j1];
      j0 = j1;
    } while (j0);
  }
  const rowToCol = new Array(n);
  for (let j = 1; j <= n; j++) rowToCol[p[j] - 1] = j - 1;
  return rowToCol;
}

const assignment = hungarian(chars.map(c => keys.map(k => -weight(c, k))));
const result = chars.map((char, i) => ({ char, key: keys[assignment[i]], old: keys[i], full: fullKey.get(char)! }));

const matchLabel = (full: string, key: string) => [...full][0] === key ? "first" : full.includes(key) ? "inside" : "-";
const label = (r: typeof result[number]) => matchLabel(r.full, r.key);
const count = (l: string) => result.filter(r => label(r) === l).length;
const oldLabel = (r: typeof result[number]) => matchLabel(r.full, r.old);
const oldCount = (l: string) => result.filter(r => oldLabel(r) === l).length;

console.log("char  full key   old  new  match");
for (const r of result) {
  const columns = [r.full.padEnd(9), r.old.padEnd(3), r.key.padEnd(3), label(r)];
  console.log(`${r.char}    ${columns.join("  ")}`);
}
console.log(`\nbefore: first ${oldCount("first")}, inside ${oldCount("inside")}`);
console.log(`after:  first ${count("first")}, inside ${count("inside")}, unmatched ${count("-")}\n`);

const sorted = [...result].sort((a, b) => label(a).localeCompare(label(b)) || a.key.localeCompare(b.key));
console.log(sorted.map(r => `["${r.key.replace(/\\/g, "\\\\")}", "${r.char}"]`).join(", "));
