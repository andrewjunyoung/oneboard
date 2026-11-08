#!/usr/bin/env -S npx tsx
import { parseArgs } from "node:util";
import { chars, fixed, isMain, pct } from "../../src/cjk/text.ts";
import { type Plan, share, simulate, transformFull, baseFullEntries } from "./simulate_keys.ts";
import { score } from "./opt_freekeys.ts";

function parseMerges(text: string): [string, string][] {
  if (!text) return [];
  return text.split(",").map(pair => [pair.slice(0, pair.lastIndexOf("=")), pair.slice(pair.lastIndexOf("=") + 1)]);
}

function leadingBigrams(plan: Plan, limit: number): string[] {
  const weight = new Map<string, number>();
  for (const [key, char] of transformFull(baseFullEntries(), plan)) {
    const head = chars(key).slice(0, 2);
    if (head.length < 2) continue;
    const bigram = head.join("");
    weight.set(bigram, (weight.get(bigram) ?? 0) + share(char));
  }
  return [...weight].sort((a, b) => b[1] - a[1]).slice(0, limit).map(([bigram]) => bigram);
}

function greedy(merges: [string, string][], freeKeys: string[], candidates: number, baseMean: number): void {
  const collapses: [string, string][] = [];
  const remaining = [...freeKeys];
  while (remaining.length) {
    let best: ReturnType<typeof score> = undefined;
    let bestKey = "";
    const current: Plan = {
      merges,
      collapses,
    };
    for (const sequence of leadingBigrams(current, candidates)) {
      if (chars(sequence).some(k => remaining.includes(k))) continue;
      for (const freeKey of remaining) {
        const plan: Plan = {
          merges,
          collapses: [...collapses, [sequence, freeKey]],
        };
        const scored = score(`${sequence}=>${freeKey}`, plan);
        if (!scored || scored.secondShare > 0.00005) continue;
        if (!best || scored.mean < best.mean) {
          best = scored;
          bestKey = freeKey;
        }
      }
    }
    if (!best) break;
    collapses.push(...(best.plan.collapses ?? []).slice(-1));
    remaining.splice(remaining.indexOf(bestKey), 1);
    const parts = [
      `+ ${best.label}`.padEnd(14),
      `mean ${fixed(best.mean, 4)}`,
      `Δ ${fixed(best.mean - baseMean, 4)}`,
      `2key ${pct(best.twoKeyShare, 1)}`,
      `eq ${fixed(best.equalMean, 4)}`,
      `clashes ${best.clashCount}`,
      `2nd ${pct(best.secondShare, 3)}`,
    ];
    console.log(parts.join(" | "));
  }
  console.log(JSON.stringify({ merges, collapses }));
}

if (isMain(import.meta)) {
  const { values } = parseArgs({
    options: {
      merges: { type: "string", default: "" },
      free: { type: "string", default: "1" },
      candidates: { type: "string", default: "60" },
      show: { type: "string", default: "15" },
      greedy: { type: "boolean", default: false },
    },
  });
  const merges = parseMerges(values.merges);
  const basePlan: Plan = { merges };
  const baseMean = simulate({}).mean;
  const freeKeys = chars(values.free);
  if (values.greedy) {
    greedy(merges, freeKeys, Number(values.candidates), baseMean);
    process.exit(0);
  }
  const results = [];
  for (const sequence of leadingBigrams(basePlan, Number(values.candidates))) {
    for (const freeKey of freeKeys) {
      const plan: Plan = {
        merges,
        collapses: [[sequence, freeKey]],
      };
      const scored = score(`${values.merges} ${sequence}=>${freeKey}`, plan);
      if (scored) results.push(scored);
    }
  }
  results.sort((a, b) => a.mean - b.mean);
  for (const s of results.slice(0, Number(values.show))) {
    const parts = [
      s.label.padEnd(22),
      `mean ${fixed(s.mean, 4)}`,
      `Δ ${fixed(s.mean - baseMean, 4)}`,
      `2key ${pct(s.twoKeyShare, 1)}`,
      `eq ${fixed(s.equalMean, 4)}`,
      `clashes ${s.clashCount}`,
      `2nd ${pct(s.secondShare, 3)}`,
      s.worstClash,
    ];
    console.log(parts.join(" | "));
  }
}
