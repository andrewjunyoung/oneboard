#!/usr/bin/env -S npx tsx
import { writeFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { chars, isMain } from "../../src/cjk/text.ts";
import { TERMINATOR } from "../../src/cjk/index.ts";
import {
  baseFullEntries,
  counts,
  measure,
  type Plan,
  type Result,
  share,
  shortestByChar,
  simulate,
} from "./simulate_keys.ts";

export interface Scored {
  label: string;
  plan: Plan;
  mean: number;
  equalMean: number;
  twoKeyShare: number;
  clashCount: number;
  secondShare: number;
  component: string;
}

export function equalMean(result: Result): number {
  const best = shortestByChar(result.smol);
  let sum = 0, n = 0;
  for (const char of counts().keys()) {
    const key = best.get(char);
    if (key === undefined) continue;
    sum += chars(key).length;
    n += 1;
  }
  return sum / n;
}

export function score(label: string, plan: Plan, component = ""): Scored | undefined {
  try {
    const result = simulate(plan);
    const { mean, shareByLength } = measure(result.smol);
    return {
      label,
      plan,
      mean,
      equalMean: equalMean(result),
      twoKeyShare: shareByLength.get(2) ?? 0,
      clashCount: result.newClashes.length,
      secondShare: result.newClashes.reduce((sum, clash) => sum + clash.secondShare, 0),
      component,
    };
  } catch (error) {
    if (error instanceof Error) console.error(`${label}: ${error.message}`);
    return undefined;
  }
}

export function componentOf(sequence: string): string {
  const named = baseFullEntries()
    .filter(([key]) => key === sequence || key === sequence + TERMINATOR || key === sequence + TERMINATOR + "T")
    .map(([, char]) => char)
    .sort((a, b) => share(b) - share(a) || a.localeCompare(b));
  return named.slice(0, 3).join("");
}

export function leadingSequences(limit: number, plan: Plan = {}): [string, number][] {
  const base = simulate(plan);
  const best = shortestByChar(base.smol);
  const weight = new Map<string, number>();
  for (const [key, char] of base.full) {
    const typed = best.get(char);
    if (typed === undefined || chars(typed).length < 3) continue;
    const parts = chars(key);
    for (const n of [2, 3]) {
      if (parts.length <= n) continue;
      const sequence = parts.slice(0, n).join("");
      if (sequence.includes(TERMINATOR) || sequence.includes("T")) continue;
      weight.set(sequence, (weight.get(sequence) ?? 0) + share(char));
    }
  }
  return [...weight].sort((a, b) => b[1] - a[1]).slice(0, limit);
}

const row = (s: Scored): string => [
  s.label.padEnd(18),
  s.mean.toFixed(4),
  s.equalMean.toFixed(4),
  (s.twoKeyShare * 100).toFixed(2) + "%",
  String(s.clashCount).padStart(3),
  (s.secondShare * 100).toFixed(3) + "%",
  s.component,
].join("  ");

if (isMain(import.meta)) {
  const { values } = parseArgs({
    options: {
      targets: { type: "string", default: "1" },
      merges: { type: "string", default: "" },
      limit: { type: "string", default: "80" },
      out: { type: "string" },
    },
  });
  const merges: [string, string][] = values.merges
    ? values.merges.split(",").map(pair => {
      const at = pair.lastIndexOf("=");
      return [pair.slice(0, at), pair.slice(at + 1)];
    })
    : [];
  const baseline = score("baseline", { merges });
  if (baseline) console.log(row(baseline));
  const scored: Scored[] = [];
  for (const [sequence] of leadingSequences(Number(values.limit))) {
    for (const target of values.targets.split(",")) {
      const plan: Plan = {
        merges,
        collapses: [[sequence, target]],
      };
      const result = score(`${sequence}=${target}`, plan, componentOf(sequence));
      if (result) scored.push(result);
    }
  }
  scored.sort((a, b) => a.mean - b.mean);
  for (const s of scored.slice(0, 40)) console.log(row(s));
  if (values.out) writeFileSync(values.out, JSON.stringify(scored, null, 1));
}
