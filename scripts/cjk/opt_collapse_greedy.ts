#!/usr/bin/env -S npx tsx
import { parseArgs } from "node:util";
import { componentOf, leadingSequences, score, type Scored } from "./opt_collapse.ts";
import type { Plan } from "./simulate_keys.ts";

const { values } = parseArgs({
  options: {
    targets: { type: "string", default: "1,l,x,q,s,k,6,b,5" },
    merges: { type: "string", default: "" },
    steps: { type: "string", default: "8" },
    limit: { type: "string", default: "60" },
    "max-second": { type: "string", default: "0.0001" },
  },
});
const pairs = (text: string): [string, string][] => text
  ? text.split(",").map(pair => {
    const at = pair.lastIndexOf("=");
    return [pair.slice(0, at), pair.slice(at + 1)];
  })
  : [];
const plan: Plan = {
  merges: pairs(values.merges),
  collapses: [],
};
const free = new Set(values.targets.split(","));
const maxSecond = Number(values["max-second"]);
let current = score("start", plan);
if (current) console.log(`start mean ${current.mean.toFixed(4)} 2key ${(current.twoKeyShare * 100).toFixed(2)}%`);
for (let step = 0; step < Number(values.steps) && free.size && current; step++) {
  let best: Scored | undefined;
  for (const [sequence] of leadingSequences(Number(values.limit), plan)) {
    for (const target of free) {
      const trial: Plan = {
        merges: plan.merges,
        collapses: [...(plan.collapses ?? []), [sequence, target]],
      };
      const result = score(`${sequence}=${target}`, trial, componentOf(sequence));
      if (!result || result.secondShare > maxSecond) continue;
      if (!best || result.mean < best.mean) best = result;
    }
  }
  if (!best || best.mean >= current.mean) break;
  const chosen = best.plan.collapses?.at(-1);
  if (!chosen) break;
  plan.collapses = best.plan.collapses;
  free.delete(chosen[1]);
  current = best;
  const parts = [
    `step ${step + 1}: ${best.label} (${best.component})`,
    `mean ${best.mean.toFixed(4)}`,
    `eq ${best.equalMean.toFixed(4)}`,
    `2key ${(best.twoKeyShare * 100).toFixed(2)}%`,
    `clashes ${best.clashCount}`,
    `2nd ${(best.secondShare * 100).toFixed(4)}%`,
  ];
  console.log(parts.join(" | "));
}
console.log(JSON.stringify(plan));
