import { chars } from "../../src/cjk/text.ts";
import { share, shortestByChar } from "./simulate_keys.ts";
import { type SplitPlan, type SplitResult, describe, simulateSplit } from "./opt_split_lib.ts";

const rounds = Number(process.argv[2] ?? "6");
const targets = chars(process.argv[3] ?? "1'Tlsxqk6p)|b5_cnw40zvg");
const familyCount = Number(process.argv[4] ?? "25");
const maxSecond = Number(process.argv[5] ?? "0.00002");
let plan: SplitPlan = JSON.parse(process.argv[6] ?? "{}");

function stuckFamilies(result: SplitResult): string[] {
  const best = shortestByChar(result.smol);
  const stuck = new Map<string, number>();
  for (const [key, char] of result.full) {
    const typed = best.get(char);
    if (typed === undefined || chars(typed).length < 3) continue;
    const parts = chars(key);
    for (const length of [2, 3]) {
      if (parts.length <= length) continue;
      const prefix = parts.slice(0, length).join("");
      stuck.set(prefix, (stuck.get(prefix) ?? 0) + share(char));
    }
  }
  return [...stuck].sort((a, b) => b[1] - a[1]).slice(0, familyCount).map(([prefix]) => prefix);
}

let current = simulateSplit(plan);
console.log(describe("start", current));
for (let round = 0; round < rounds; round++) {
  let bestPlan: SplitPlan | undefined;
  let bestResult: SplitResult | undefined;
  for (const family of stuckFamilies(current)) {
    for (const target of targets) {
      if (family.startsWith(target)) continue;
      const candidate: SplitPlan = {
        ...plan,
        startCollapses: [...(plan.startCollapses ?? []), [family, target]],
      };
      let result: SplitResult;
      try {
        result = simulateSplit(candidate);
      } catch {
        continue;
      }
      if (result.secondShare > maxSecond) continue;
      if (!bestResult || result.mean < bestResult.mean) {
        bestResult = result;
        bestPlan = candidate;
      }
    }
  }
  if (!bestPlan || !bestResult || bestResult.mean >= current.mean) break;
  plan = bestPlan;
  current = bestResult;
  const last = plan.startCollapses?.at(-1) ?? ["", ""];
  console.log(describe(`round ${round + 1} ${last[0]}->${last[1]}`, current));
  console.log(JSON.stringify(plan));
}
