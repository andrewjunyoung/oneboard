#!/usr/bin/env -S npx tsx
import { parseArgs } from "node:util";
import { keyShapes, TERMINATOR } from "../../src/cjk/index.ts";
import { chars, fixed, isMain } from "../../src/cjk/text.ts";
import { equalMean } from "./opt_byheart.ts";
import { componentOf } from "./opt_collapse.ts";
import { counts, type Plan, type Result, share, shortestByChar, simulate } from "./simulate_keys.ts";

const SLOT = "d";
const EXCLUDED_FIRSTS = new Set(["T", TERMINATOR, SLOT]);

interface Rescue {
  char: string;
  typed: string;
  fullKey: string;
  weightedGain: number;
}

interface Scored {
  label: string;
  mean: number;
  equal: number;
}

const keyLength = (key: string): number => chars(key).length;

function alphabet(result: Result): string[] {
  const keys = new Set<string>();
  for (const [key] of result.smol) for (const k of chars(key)) keys.add(k);
  return [...keys].filter(k => !EXCLUDED_FIRSTS.has(k)).sort();
}

export function freeSlots(result: Result): string[] {
  const taken = new Set(result.smol.map(([key]) => key));
  return alphabet(result).map(first => first + SLOT).filter(code => !taken.has(code));
}

function rescues(result: Result): Rescue[] {
  const best = shortestByChar(result.smol);
  const fullByChar = new Map(result.full.map(([key, char]) => [char, key]));
  const list: Rescue[] = [];
  for (const char of counts().keys()) {
    const typed = best.get(char);
    const fullKey = fullByChar.get(char);
    if (typed === undefined || fullKey === undefined || keyLength(typed) < 3) continue;
    list.push({
      char,
      typed,
      fullKey,
      weightedGain: share(char) * (keyLength(typed) - 2),
    });
  }
  return list.sort((a, b) => b.weightedGain - a.weightedGain);
}

function placeRescues(list: Rescue[], slots: string[], limit: number): [string, string][] {
  const open = new Set(slots);
  const assigned: [string, string][] = [];
  for (const item of list) {
    if (assigned.length >= limit || !open.size) break;
    const mnemonic = chars(item.fullKey).map(k => k + SLOT).find(code => open.has(code));
    const code = mnemonic ?? [...open][0];
    open.delete(code);
    assigned.push([code, item.char]);
  }
  return assigned;
}

function interiorSequences(result: Result, limit: number): [string, number][] {
  const best = shortestByChar(result.smol);
  const weight = new Map<string, number>();
  for (const [key, char] of result.full) {
    const typed = best.get(char);
    if (typed === undefined || keyLength(typed) < 3) continue;
    const parts = chars(key);
    const seen = new Set<string>();
    for (let start = 0; start < parts.length; start++) {
      for (const n of [3, 4]) {
        const window = parts.slice(start, start + n);
        if (window.length < n || window.some(k => EXCLUDED_FIRSTS.has(k))) continue;
        seen.add(window.join(""));
      }
    }
    for (const sequence of seen) weight.set(sequence, (weight.get(sequence) ?? 0) + share(char) + 1 / counts().size);
  }
  return [...weight].sort((a, b) => b[1] - a[1]).slice(0, limit);
}

function score(label: string, plan: Plan): Scored | undefined {
  try {
    const result = simulate(plan);
    return {
      label,
      mean: result.mean,
      equal: equalMean(result),
    };
  } catch (error) {
    if (error instanceof Error) console.error(`${label}: ${error.message}`);
    return undefined;
  }
}

function row(baseline: Scored, scored: Scored, note = ""): string {
  return [
    scored.label.padEnd(24),
    `mean ${fixed(scored.mean, 4)} (${fixed(scored.mean - baseline.mean, 4)})`,
    `equal ${fixed(scored.equal, 4)} (${fixed(scored.equal - baseline.equal, 4)})`,
    note,
  ].join("  ");
}

if (isMain(import.meta)) {
  const { values } = parseArgs({
    options: {
      sizes: { type: "string", default: "5,10,all" },
      sequences: { type: "string", default: "40" },
      top: { type: "string", default: "15" },
      exclude: { type: "string", default: "" },
      first: { type: "string", default: "" },
      named: { type: "boolean", default: false },
      "slot-keys": { type: "string", default: "." },
    },
  });
  const base = simulate({});
  const baseline = score("baseline", {});
  if (!baseline) throw new Error("baseline failed");
  const shapes = keyShapes();
  const slotKey = new RegExp(`^(?:${values["slot-keys"]})$`, "u");
  const slots = freeSlots(base).filter(code => slotKey.test(chars(code)[0] ?? ""));
  console.log(row(baseline, baseline));
  const labelled = slots.map(code => `${code}(${shapes.get(chars(code)[0]) ?? "?"})`);
  console.log(`free ${SLOT}-slots ${slots.length}: ${labelled.join(" ")}`);

  console.log("\nrescue: worst frequent chars onto free slots");
  const list = rescues(base);
  for (const size of values.sizes.split(",")) {
    const limit = size === "all" ? slots.length : Number(size);
    const assigned = placeRescues(list, slots, limit);
    const scored = score(`rescue ${assigned.length}`, { byHeart: assigned });
    if (scored) console.log(row(baseline, scored, assigned.map(([code, char]) => `${code}=${char}`).join(" ")));
  }

  console.log("\nsequence: 3-4 key component sequences collapsed onto one free slot");
  const target = slots[0];
  if (target === undefined) throw new Error("no free slots");
  const excluded = new Set(values.exclude.split(",").filter(Boolean));
  const results: [Scored, string, string][] = [];
  for (const [sequence] of interiorSequences(base, Number(values.sequences))) {
    if (excluded.has(sequence)) continue;
    const component = componentOf(sequence);
    if (values.named && !component) continue;
    const scored = score(`${sequence}=${target}`, { collapses: [[sequence, target]] });
    if (scored) results.push([scored, sequence, component]);
  }
  results.sort((a, b) => a[0].equal - b[0].equal);
  for (const [scored, , component] of results.slice(0, Number(values.top))) {
    console.log(row(baseline, scored, component));
  }

  console.log("\nstacked: first picks, then by single gain, each on a mnemonic slot, keeping only improvements");
  const first = values.first.split(",").filter(Boolean);
  const order = [...first, ...results.map(([, sequence]) => sequence).filter(sequence => !first.includes(sequence))];
  const collapses: [string, string][] = [];
  const open = new Set(slots);
  let current = baseline;
  for (const sequence of order) {
    if (!open.size) break;
    const slot = chars(sequence).map(k => k + SLOT).find(code => open.has(code)) ?? [...open][0];
    const trial: [string, string][] = [...collapses, [sequence, slot]];
    const scored = score(`+${sequence}=${slot}`, { collapses: trial });
    if (!scored || scored.equal >= current.equal) continue;
    collapses.push([sequence, slot]);
    open.delete(slot);
    current = scored;
    console.log(row(baseline, scored, componentOf(sequence)));
  }
  console.log(`\nplan: ${collapses.map(([sequence, slot]) => `${sequence}=${slot}`).join(" ")}`);
}
