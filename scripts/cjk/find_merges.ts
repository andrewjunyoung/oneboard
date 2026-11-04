#!/usr/bin/env -S npx tsx
/**
 * Lists safe merges: 2-3 key sequences that could become one existing key without
 * any two chars ending up on the same key. Run from the repo root after gen-dict:
 *
 *   npx tsx scripts/cjk/find_merges.ts            Top 25, scored on smol_dict
 *   npx tsx scripts/cjk/find_merges.ts --top 50
 *   npx tsx scripts/cjk/find_merges.ts --check nh=e   Clashes and effect of one merge
 *
 * It works on dict.txt as generated, so a merge's true effect can differ slightly
 * once gen-dict applies it (repeat compression runs after merges). Treat the list
 * as candidates, and confirm a pick with gen-dict. Writes outputs/analysis/merge_candidates.csv.
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { formatCsv } from "../../src/cjk/src/csv.ts";
import { lines } from "../../src/cjk/src/text.ts";
import { RADICAL_ABBREVIATIONS, smolEntries as shortenKeys } from "../../src/cjk/index.ts";

const ROOT = fileURLToPath(new URL("../../", import.meta.url));
const DICT = join(ROOT, "outputs/dicts/dict.txt");
const OUT = join(ROOT, "outputs/analysis/merge_candidates.csv");

// Keys that carry meaning beyond a component: markers, compression, layout and the
// radical delimiter. Never merged into, and never part of a merged sequence.
// d ends the radical abbreviations, and s is the skip key (see OUTPUT_KEY_SHIFTS in index.ts).
const RESERVED = new Set(["T", "'", "\"", "2", "d", "l", "_", "|", ")"]);
const FREE_KEYS = ["k", "p", "s", "z", "5", "6", "u"];  // Also offered as targets if unused

interface Merge {
  sequence: string;
  target: string;
  chars: number;    // Chars whose key contains the sequence
  saved: number;    // Keystrokes saved across dict.txt
}

const escape = (s: string) => s.replace(/[\\^$.*+?()[\]{}|/-]/g, "\\$&");

/** Replaces each sequence not followed by d (which would split a radical abbreviation). */
const merge = (key: string, sequence: string, target: string) =>
  key.replace(new RegExp(`${escape(sequence)}(?!d)`, "g"), target);

function main(): void {
  const { values: args } = parseArgs({ options: { top: { type: "string", default: "25" }, check: { type: "string" } } });
  const top = parseInt(args.top!, 10);

  const entries = lines(readFileSync(DICT, "utf-8")).map(line => line.split("\t"));
  const keyOf = new Map(entries.map(([key, char]) => [char, key]));
  const owners = new Map<string, Set<string>>();
  for (const [key, char] of entries) {
    if (!owners.has(key)) owners.set(key, new Set());
    owners.get(key)!.add(char);
  }

  if (args.check) return check(entries, keyOf, owners, args.check);

  const used = new Set(entries.flatMap(([key]) => [...key]));
  const targets = [...new Set([...used, ...FREE_KEYS])].filter(k => k.length === 1 && /[ -~]/.test(k) && !RESERVED.has(k));

  // Every 2-3 key run in a key, minus anything touching a reserved key.
  const occurrences = new Map<string, Set<string>>();
  for (const [key, char] of entries) {
    for (const n of [2, 3]) {
      for (let i = 0; i + n <= key.length; i++) {
        const sequence = key.slice(i, i + n);
        if (![...sequence].some(c => RESERVED.has(c)) && /^[ -~]+$/.test(sequence)) {
          if (!occurrences.has(sequence)) occurrences.set(sequence, new Set());
          occurrences.get(sequence)!.add(char);
        }
      }
    }
  }

  const safe: Merge[] = [];
  for (const [sequence, chars] of occurrences) {
    for (const target of targets) {
      // A merge is safe if every changed key lands on a key no other char has.
      const moved = new Map<string, Set<string>>();
      let saved = 0;
      for (const char of chars) {
        const before = keyOf.get(char)!, after = merge(before, sequence, target);
        if (after === before) continue;
        saved += before.length - after.length;
        if (!moved.has(after)) moved.set(after, new Set());
        moved.get(after)!.add(char);
      }
      if (!saved) continue;
      const clashes = [...moved].some(([after, movers]) => {
        const stay = [...(owners.get(after) ?? [])].filter(c => !chars.has(c) || keyOf.get(c) === after);
        const before = new Set([...movers].map(c => keyOf.get(c)!));
        return stay.length + movers.size > 1 && !(before.size === 1 && stay.length === 0);
      });
      if (!clashes) safe.push({ sequence, target, chars: chars.size, saved });
    }
  }

  // One best target per sequence, then score the leaders on the real smol_dict.
  const best = new Map<string, Merge>();
  for (const m of safe.sort((a, b) => b.saved - a.saved)) if (!best.has(m.sequence)) best.set(m.sequence, m);
  const leaders = [...best.values()].sort((a, b) => b.saved - a.saved).slice(0, top);

  const mean = (keys: string[][]) => keys.reduce((s, [key]) => s + [...key].length, 0) / keys.length;
  const base = mean(shortenKeys(entries));
  const rows = leaders.map(m => {
    const merged = shortenKeys(entries.map(([key, char, tag]) => [merge(key, m.sequence, m.target), char, tag]));
    return { ...m, smol: mean(merged), change: mean(merged) / base - 1 };
  }).sort((a, b) => a.smol - b.smol);

  console.log(`smol_dict mean ${base.toFixed(3)}; ${safe.length} safe merges across ${best.size} sequences`);
  console.log("sequence  target  chars  saved  smol   change");
  for (const r of rows) {
    console.log(`${r.sequence.padEnd(8)}  ${r.target.padEnd(6)}  ${String(r.chars).padStart(5)}  ${String(r.saved).padStart(5)}  `
      + `${r.smol.toFixed(3)}  ${(r.change * 100).toFixed(2)}%`);
  }
  mkdirSync(dirname(OUT), { recursive: true });
  writeFileSync(OUT, formatCsv([["sequence", "target", "chars", "saved", "smol_mean", "change"],
    ...rows.map(r => [r.sequence, r.target, r.chars, r.saved, r.smol.toFixed(4), (r.change * 100).toFixed(2) + "%"])], "\n"));
  console.log(`Wrote ${OUT}`);
}

/** Lists every clash one merge would cause, and its effect on smol_dict. */
function check(entries: string[][], keyOf: Map<string, string>, owners: Map<string, Set<string>>, pick: string): void {
  const at = pick.lastIndexOf("=");
  const sequence = pick.slice(0, at), target = pick.slice(at + 1);
  const moved = new Map<string, string[]>();
  for (const [char, before] of keyOf) {
    const after = merge(before, sequence, target);
    if (after === before) continue;
    if (!moved.has(after)) moved.set(after, []);
    moved.get(after)!.push(char);
  }
  // A clash: a moved key lands on a key that a char keeps, or two different keys merge.
  const clashes: string[] = [];
  for (const [after, movers] of moved) {
    const stay = [...(owners.get(after) ?? [])].filter(c => merge(keyOf.get(c)!, sequence, target) === after && keyOf.get(c) === after);
    const sources = new Set(movers.map(c => keyOf.get(c)!));
    if (stay.length || sources.size > 1) {
      clashes.push(`${after}: ` + [...stay.map(c => `${c}(${keyOf.get(c)})`), ...movers.map(c => `${c}(${keyOf.get(c)})`)].join(" "));
    }
  }
  const mean = (keys: string[][]) => keys.reduce((s, [key]) => s + [...key].length, 0) / keys.length;
  const over = (keys: string[][]) => {
    const best = new Map<string, number>();
    for (const [key, char] of keys) best.set(char, Math.min(best.get(char) ?? Infinity, [...key].length));
    return [...best.values()].filter(n => n > 5).length;
  };
  const base = shortenKeys(entries), after = shortenKeys(entries.map(([key, char, tag]) => [merge(key, sequence, target), char, tag]));
  const changed = [...moved.values()].reduce((s, cs) => s + cs.length, 0);
  console.log(`${sequence} → ${target}: ${changed} chars change, ${clashes.length} clashes`);
  for (const c of clashes) console.log("  " + c);
  console.log(`smol mean ${mean(base).toFixed(3)} → ${mean(after).toFixed(3)}; over 5 keys ${over(base)} → ${over(after)}`);
}

main();
