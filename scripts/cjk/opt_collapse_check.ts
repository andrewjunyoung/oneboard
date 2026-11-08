import { readFileSync } from "node:fs";
import { score } from "./opt_collapse.ts";
import type { Plan } from "./simulate_keys.ts";
const plan: Plan = JSON.parse(readFileSync(process.argv[2], "utf-8"));
const prefixes = (plan.collapses ?? []).map((_, i) => i + 1);
for (const n of prefixes) {
  const s = score(`first ${n}`, { merges: plan.merges, collapses: plan.collapses?.slice(0, n) });
  if (s) console.log(s.label, s.mean.toFixed(4), s.equalMean.toFixed(4), (s.twoKeyShare * 100).toFixed(2), s.clashCount);
}
