#!/usr/bin/env -S npx tsx
import { readFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { type DictEntry, keyOfChar } from "../../src/cjk/dictEntry.ts";
import { genDict, smolEntries } from "../../src/cjk/index.ts";
import { chars, fixed, isMain, pct } from "../../src/cjk/text.ts";
import { readCharCounts } from "./compare_codes.ts";
import { sinogram } from "../../src/cjk/glyph.ts";
import type { Sinogram } from "../../src/cjk/types/types.tsx";

export interface Plan {
  merges?: [from: string, to: string][];
  collapses?: [sequence: string, key: string][];
  byHeart?: [code: string, char: Sinogram][];
}

export interface Clash {
  key: string;
  chars: Sinogram[];
  secondShare: number;
}

export interface Result {
  mean: number;
  shareByLength: Map<number, number>;
  newClashes: Clash[];
  smol: DictEntry[];
  full: DictEntry[];
}

export interface KeyRow {
  key: string;
  firstShare: number;
  firstChars: number;
  twoKeySlotsUsed: number;
  twoKeyShare: number;
  stuckShare: number;
}

const RADICAL_END = "d";

const escapeRegex = (s: string): string => s.replace(/[\\^$.*+?()[\]{}|/-]/g, "\\$&");

const keyLength = (key: string): number => chars(key).length;

export function quietly<T>(run: () => T): T {
  const log = console.log;
  console.log = () => {};
  try {
    return run();
  } finally {
    console.log = log;
  }
}

let baseCache: DictEntry[] | undefined;
export function baseFullEntries(): DictEntry[] {
  baseCache ??= quietly(() => genDict());
  return baseCache;
}

let countsCache: Map<string, number> | undefined;
export function counts(): Map<string, number> {
  countsCache ??= readCharCounts();
  return countsCache;
}

const totalCount = (): number => [...counts().values()].reduce((sum, count) => sum + count, 0);

export function share(char: string): number {
  return (counts().get(char) ?? 0) / totalCount();
}

function applyCollapse(key: string, sequence: string, target: string): string {
  return key.replace(new RegExp(`${escapeRegex(sequence)}(?!${RADICAL_END})`, "g"), target);
}

function applyMerge(key: string, from: string, to: string): string {
  return chars(key).map(k => (k === from ? to : k)).join("");
}

export function transformFull(entries: DictEntry[], plan: Plan): DictEntry[] {
  return entries.map(({ key, char }) => {
    let next = key;
    for (const [from, to] of plan.merges ?? []) next = applyMerge(next, from, to);
    for (const [sequence, target] of plan.collapses ?? []) next = applyCollapse(next, sequence, target);
    return { key: next, char };
  });
}

function owners(entries: DictEntry[]): Map<string, Set<Sinogram>> {
  const byKey = new Map<string, Set<Sinogram>>();
  for (const { key, char } of entries) {
    const set = byKey.get(key) ?? new Set<Sinogram>();
    set.add(char);
    byKey.set(key, set);
  }
  return byKey;
}

function newClashes(before: DictEntry[], after: DictEntry[]): Clash[] {
  const beforeOwners = owners(before);
  const keyBefore = keyOfChar(before);
  const clashes: Clash[] = [];
  for (const [key, set] of owners(after)) {
    if (set.size < 2) continue;
    const sources = new Set([...set].map(char => keyBefore.get(char)));
    if (sources.size < 2 && (beforeOwners.get(key)?.size ?? 0) === set.size) continue;
    const ranked = [...set].sort((a, b) => share(b) - share(a));
    clashes.push({
      key,
      chars: ranked,
      secondShare: ranked.slice(1).reduce((sum, char) => sum + share(char), 0),
    });
  }
  return clashes.sort((a, b) => b.secondShare - a.secondShare);
}

function applyByHeart(smol: DictEntry[], byHeart: [string, Sinogram][]): DictEntry[] {
  const taken = new Set(smol.map(({ key }) => key));
  const extras: DictEntry[] = [];
  for (const [code, char] of byHeart) {
    if (taken.has(code)) throw new Error(`by-heart code ${code} for ${char} is already a key`);
    taken.add(code);
    extras.push({ key: code, char });
  }
  return [...smol, ...extras];
}

export function shortestByChar(smol: DictEntry[]): Map<string, string> {
  const best = new Map<string, string>();
  for (const { key, char } of smol) {
    const current = best.get(char);
    if (current === undefined || keyLength(key) < keyLength(current)) best.set(char, key);
  }
  return best;
}

export function measure(smol: DictEntry[]): { mean: number; shareByLength: Map<number, number> } {
  const best = shortestByChar(smol);
  const shareByLength = new Map<number, number>();
  let keySum = 0, covered = 0;
  for (const [char, count] of counts()) {
    const key = best.get(char);
    if (key === undefined) continue;
    const length = keyLength(key);
    keySum += length * count;
    covered += count;
    shareByLength.set(length, (shareByLength.get(length) ?? 0) + count);
  }
  for (const [length, count] of shareByLength) shareByLength.set(length, count / covered);
  return {
    mean: keySum / covered,
    shareByLength,
  };
}

export function simulate(plan: Plan): Result {
  const base = baseFullEntries();
  const full = transformFull(base, plan);
  const smol = applyByHeart(quietly(() => smolEntries(full)), plan.byHeart ?? []);
  return {
    ...measure(smol),
    newClashes: newClashes(base, full),
    smol,
    full,
  };
}

export function keyReport(result: Result): KeyRow[] {
  const best = shortestByChar(result.smol);
  const fullByChar = keyOfChar(result.full);
  const rows = new Map<string, KeyRow>();
  const row = (key: string): KeyRow => {
    const existing = rows.get(key);
    if (existing) return existing;
    const fresh: KeyRow = {
      key,
      firstShare: 0,
      firstChars: 0,
      twoKeySlotsUsed: 0,
      twoKeyShare: 0,
      stuckShare: 0,
    };
    rows.set(key, fresh);
    return fresh;
  };
  for (const [char, fullKey] of fullByChar) {
    const first = chars(fullKey)[0];
    if (first === undefined || !counts().has(char)) continue;
    const target = row(first);
    target.firstShare += share(char);
    target.firstChars += 1;
    const typed = best.get(char);
    if (typed !== undefined && keyLength(typed) >= 3) target.stuckShare += share(char);
  }
  for (const { key, char } of result.smol) {
    if (keyLength(key) !== 2 || best.get(char) !== key) continue;
    const target = row(chars(key)[0]);
    target.twoKeySlotsUsed += 1;
    target.twoKeyShare += share(char);
  }
  return [...rows.values()].sort((a, b) => a.firstShare - b.firstShare);
}

function parsePairs(text: string | undefined): [string, string][] {
  if (!text) return [];
  return text.split(",").map(pair => {
    const at = pair.lastIndexOf("=");
    if (at <= 0) throw new Error(`expected a=b pairs, got ${pair}`);
    return [pair.slice(0, at), pair.slice(at + 1)];
  });
}

interface PlanFlags {
  merge?: string;
  collapse?: string;
  "by-heart"?: string;
}

function readPlan(path: string | undefined, values: PlanFlags): Plan {
  const fromFile: Plan = path ? JSON.parse(readFileSync(path, "utf-8")) : {};
  return {
    merges: [...(fromFile.merges ?? []), ...parsePairs(values.merge)],
    collapses: [...(fromFile.collapses ?? []), ...parsePairs(values.collapse)],
    byHeart: [...(fromFile.byHeart ?? []), ...parsePairs(values["by-heart"])]
      .map(([code, char]): [string, Sinogram] => [code, sinogram(char)]),
  };
}

function printResult(label: string, result: Result, baseline: Result, clashLimit: number): void {
  const lengths = [...result.shareByLength.keys()].sort((a, b) => a - b);
  const shares = lengths.map(length => `${length}:${pct(result.shareByLength.get(length) ?? 0, 1)}`).join(" ");
  const delta = fixed(result.mean - baseline.mean, 4);
  console.log(`${label}: mean ${fixed(result.mean, 4)} (Δ ${delta}) | ${shares}`);
  const clashText = result.newClashes.slice(0, clashLimit)
    .map(clash => `${clash.key}:${clash.chars.join("")}(${pct(clash.secondShare, 3)})`).join(" ");
  const clashShare = result.newClashes.reduce((sum, clash) => sum + clash.secondShare, 0);
  console.log(`  new clashes ${result.newClashes.length}, 2nd-candidate text ${pct(clashShare, 3)}: ${clashText}`);
}

function printKeys(result: Result): void {
  console.log("key\tfirst%\tchars\t2key slots\t2key%\tstuck(3+)%");
  for (const row of keyReport(result)) {
    const columns = [
      row.key,
      pct(row.firstShare, 2),
      String(row.firstChars),
      String(row.twoKeySlotsUsed),
      pct(row.twoKeyShare, 2),
      pct(row.stuckShare, 2),
    ];
    console.log(columns.join("\t"));
  }
}

if (isMain(import.meta)) {
  const { values } = parseArgs({
    options: {
      plan: { type: "string" },
      merge: { type: "string" },
      collapse: { type: "string" },
      "by-heart": { type: "string" },
      keys: { type: "boolean", default: false },
      clashes: { type: "string", default: "12" },
    },
  });
  const baseline = simulate({});
  const plan = readPlan(values.plan, values);
  const result = simulate(plan);
  printResult("baseline", baseline, baseline, 0);
  printResult("plan", result, baseline, Number(values.clashes));
  if (values.keys) printKeys(result);
}
