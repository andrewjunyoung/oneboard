import { smolEntries } from "../../src/cjk/index.ts";
import { chars } from "../../src/cjk/text.ts";
import {
  type Clash,
  type Entry,
  type Plan,
  baseFullEntries,
  counts,
  measure,
  quietly,
  share,
  shortestByChar,
  transformFull,
} from "./simulate_keys.ts";

export interface SplitPlan extends Plan {
  startCollapses?: [sequence: string, key: string][];
}

export interface SplitResult {
  mean: number;
  equalMean: number;
  twoKeyShare: number;
  shareByLength: Map<number, number>;
  clashes: Clash[];
  secondShare: number;
  smol: Entry[];
  full: Entry[];
}

export function startCollapse(entries: Entry[], rules: [string, string][]): Entry[] {
  return entries.map(([key, ...rest]) => {
    const rule = rules.find(([sequence]) => key.startsWith(sequence) && key !== sequence);
    return rule ? [rule[1] + key.slice(rule[0].length), ...rest] : [key, ...rest];
  });
}

function owners(entries: Entry[]): Map<string, Set<string>> {
  const byKey = new Map<string, Set<string>>();
  for (const [key, char] of entries) byKey.set(key, (byKey.get(key) ?? new Set<string>()).add(char));
  return byKey;
}

export function clashesBetween(before: Entry[], after: Entry[]): Clash[] {
  const beforeOwners = owners(before);
  const keyBefore = new Map(before.map(([key, char]) => [char, key]));
  const found: Clash[] = [];
  for (const [key, set] of owners(after)) {
    if (set.size < 2) continue;
    const sources = new Set([...set].map(char => keyBefore.get(char)));
    if (sources.size < 2 && (beforeOwners.get(key)?.size ?? 0) === set.size) continue;
    const ranked = [...set].sort((a, b) => share(b) - share(a));
    found.push({
      key,
      chars: ranked,
      secondShare: ranked.slice(1).reduce((sum, char) => sum + share(char), 0),
    });
  }
  return found.sort((a, b) => b.secondShare - a.secondShare);
}

export function equalMean(smol: Entry[]): number {
  const best = shortestByChar(smol);
  let sum = 0, n = 0;
  for (const char of counts().keys()) {
    const key = best.get(char);
    if (key === undefined) continue;
    sum += chars(key).length;
    n += 1;
  }
  return sum / n;
}

export function byHeartEntries(smol: Entry[], byHeart: [string, string][]): Entry[] {
  const taken = new Set(smol.map(([key]) => key));
  const extras: Entry[] = [];
  for (const [code, char] of byHeart) {
    if (taken.has(code)) throw new Error(`by-heart code ${code} for ${char} is already a key`);
    taken.add(code);
    extras.push([code, char, "名詞"]);
  }
  return [...smol, ...extras];
}

export function simulateSplit(plan: SplitPlan): SplitResult {
  const base = baseFullEntries();
  const full = startCollapse(transformFull(base, plan), plan.startCollapses ?? []);
  const smol = byHeartEntries(quietly(() => smolEntries(full)), plan.byHeart ?? []);
  const measured = measure(smol);
  const clashes = clashesBetween(base, full);
  return {
    ...measured,
    equalMean: equalMean(smol),
    twoKeyShare: measured.shareByLength.get(2) ?? 0,
    clashes,
    secondShare: clashes.reduce((sum, clash) => sum + clash.secondShare, 0),
    smol,
    full,
  };
}

export function describe(label: string, result: SplitResult): string {
  const lengths = [...result.shareByLength.keys()].sort((a, b) => a - b);
  const shares = lengths.map(length => `${length}:${(100 * (result.shareByLength.get(length) ?? 0)).toFixed(1)}`);
  const clashText = result.clashes.slice(0, 6).map(clash => `${clash.key}:${clash.chars.join("")}`).join(" ");
  const parts = [
    `${label}`,
    `mean ${result.mean.toFixed(4)}`,
    `eq ${result.equalMean.toFixed(4)}`,
    shares.join(" "),
    `clashes ${result.clashes.length} 2nd ${(100 * result.secondShare).toFixed(3)}% ${clashText}`,
  ];
  return parts.join(" | ");
}
