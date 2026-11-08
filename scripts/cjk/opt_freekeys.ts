#!/usr/bin/env -S npx tsx
import { writeFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { chars, fixed, isMain, pct } from "../../src/cjk/text.ts";
import { counts, type Plan, type Result, shortestByChar, simulate } from "./simulate_keys.ts";

export interface Score {
  label: string;
  plan: Plan;
  mean: number;
  equalMean: number;
  twoKeyShare: number;
  clashCount: number;
  secondShare: number;
  worstClash: string;
}

const NEVER_TARGET = new Set(["d", "s", "T", "'", "=", "_", "|", ")", "1"]);
const NEVER_SOURCE = new Set(["d", "T", "'", "=", "1"]);

export function equalWeightMean(result: Result): number {
  const best = shortestByChar(result.smol);
  let sum = 0, covered = 0;
  for (const char of counts().keys()) {
    const key = best.get(char);
    if (key === undefined) continue;
    sum += chars(key).length;
    covered += 1;
  }
  return sum / covered;
}

export function score(label: string, plan: Plan): Score | undefined {
  let result: Result;
  try {
    result = simulate(plan);
  } catch {
    return undefined;
  }
  const worst = result.newClashes[0];
  return {
    label,
    plan,
    mean: result.mean,
    equalMean: equalWeightMean(result),
    twoKeyShare: result.shareByLength.get(2) ?? 0,
    clashCount: result.newClashes.length,
    secondShare: result.newClashes.reduce((sum, clash) => sum + clash.secondShare, 0),
    worstClash: worst ? `${worst.key}:${worst.chars.join("")}(${pct(worst.secondShare, 3)})` : "",
  };
}

export function fullKeyAlphabet(full: string[][]): string[] {
  const seen = new Set<string>();
  for (const [key] of full) for (const k of chars(key)) seen.add(k);
  return [...seen].sort();
}

const costOf = (s: Score, baseMean: number): number => s.mean - baseMean + s.secondShare * 20;

function formatScore(s: Score, baseMean: number): string {
  const parts = [
    s.label.padEnd(18),
    `mean ${fixed(s.mean, 4)}`,
    `Δ ${fixed(s.mean - baseMean, 4)}`,
    `2key ${pct(s.twoKeyShare, 1)}`,
    `eq ${fixed(s.equalMean, 4)}`,
    `clashes ${s.clashCount}`,
    `2nd ${pct(s.secondShare, 3)}`,
    s.worstClash,
  ];
  return parts.join(" | ");
}

function singleMerges(sources: string[], targets: string[]): Score[] {
  const scores: Score[] = [];
  for (const from of sources) {
    for (const to of targets) {
      if (from === to) continue;
      const scored = score(`${from}=${to}`, { merges: [[from, to]] });
      if (scored) scores.push(scored);
    }
  }
  return scores;
}

function bestPerSource(scores: Score[], baseMean: number): Map<string, Score[]> {
  const bySource = new Map<string, Score[]>();
  for (const s of scores) {
    const from = s.plan.merges?.[0]?.[0] ?? "";
    bySource.set(from, [...(bySource.get(from) ?? []), s]);
  }
  for (const list of bySource.values()) list.sort((a, b) => costOf(a, baseMean) - costOf(b, baseMean));
  return bySource;
}

function combine(picks: Score[][], size: number, limit: number): Plan[] {
  const plans: Plan[] = [];
  const walk = (start: number, chosen: Score[]): void => {
    if (plans.length >= limit) return;
    if (chosen.length === size) {
      plans.push({ merges: chosen.flatMap(s => s.plan.merges ?? []) });
      return;
    }
    for (let i = start; i < picks.length; i++) {
      for (const option of picks[i]) {
        const from = option.plan.merges?.[0]?.[0];
        const to = option.plan.merges?.[0]?.[1];
        const clash = chosen.some(c => {
          const [cf, ct] = c.plan.merges?.[0] ?? ["", ""];
          return cf === to || ct === from;
        });
        if (!clash) walk(i + 1, [...chosen, option]);
      }
    }
  };
  walk(0, []);
  return plans;
}

const planLabel = (plan: Plan): string => (plan.merges ?? []).map(([a, b]) => `${a}=${b}`).join(",");

if (isMain(import.meta)) {
  const { values } = parseArgs({
    options: {
      sources: { type: "string" },
      top: { type: "string", default: "3" },
      combos: { type: "string", default: "8" },
      out: { type: "string" },
    },
  });
  const baseline = simulate({});
  const baseMean = baseline.mean;
  const alphabet = fullKeyAlphabet(baseline.full);
  const sources = values.sources ? chars(values.sources) : alphabet.filter(k => !NEVER_SOURCE.has(k));
  const targets = alphabet.filter(k => !NEVER_TARGET.has(k));
  console.log(`baseline mean ${fixed(baseMean, 4)} eq ${fixed(equalWeightMean(baseline), 4)}`);
  const scores = singleMerges(sources, targets);
  const bySource = bestPerSource(scores, baseMean);
  const ranked = [...bySource.entries()].sort((a, b) => costOf(a[1][0], baseMean) - costOf(b[1][0], baseMean));
  const top = Number(values.top);
  console.log("== cheapest merge per freeable key ==");
  for (const [, list] of ranked) for (const s of list.slice(0, top)) console.log(formatScore(s, baseMean));
  const cheap = ranked.slice(0, Number(values.combos)).map(([, list]) => list.slice(0, 2));
  const combos: Score[] = [];
  for (const size of [2, 3]) {
    for (const plan of combine(cheap, size, 400)) {
      const scored = score(planLabel(plan), plan);
      if (scored) combos.push(scored);
    }
  }
  combos.sort((a, b) => costOf(a, baseMean) - costOf(b, baseMean));
  console.log("== best 2- and 3-key freeing sets ==");
  for (const s of combos.slice(0, 30)) console.log(formatScore(s, baseMean));
  if (values.out) writeFileSync(values.out, JSON.stringify({ scores, combos }, null, 1));
}
