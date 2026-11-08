import { chars } from "../../src/cjk/text.ts";
import { baseFullEntries, share, shortestByChar } from "./simulate_keys.ts";
import { type SplitPlan, simulateSplit } from "./opt_split_lib.ts";

const basePlan: SplitPlan = JSON.parse(process.argv[2] ?? "{}");
const familyCount = Number(process.argv[3] ?? "20");
const targetsArg = process.argv[4];
const baseline = simulateSplit(basePlan);
const best = shortestByChar(baseline.smol);

const stuck = new Map<string, number>();
for (const [key, char] of baseline.full) {
  const typed = best.get(char);
  if (typed === undefined || chars(typed).length < 3) continue;
  const parts = chars(key);
  for (const length of [2, 3]) {
    if (parts.length <= length) continue;
    const prefix = parts.slice(0, length).join("");
    stuck.set(prefix, (stuck.get(prefix) ?? 0) + share(char));
  }
}
const families = [...stuck].sort((a, b) => b[1] - a[1]).slice(0, familyCount).map(([prefix]) => prefix);
const allKeys = new Set(baseFullEntries().flatMap(([key]) => chars(key)));
allKeys.add("1");
const targets = (targetsArg ? chars(targetsArg) : [...allKeys]).filter(key => key !== "d" && key !== "=");

const start = Date.now();
const rows: string[] = [];
for (const family of families) {
  for (const target of targets) {
    const plan: SplitPlan = {
      ...basePlan,
      startCollapses: [...(basePlan.startCollapses ?? []), [family, target]],
    };
    let result;
    try {
      result = simulateSplit(plan);
    } catch {
      continue;
    }
    const delta = result.mean - baseline.mean;
    if (delta > -0.002) continue;
    const clashText = result.clashes.slice(0, 3).map(clash => `${clash.key}:${clash.chars.join("")}`).join(" ");
    rows.push([
      delta.toFixed(4),
      family,
      target,
      result.clashes.length,
      (100 * result.secondShare).toFixed(3),
      clashText,
    ].join("\t"));
  }
}
rows.sort((a, b) => Number(a.split("\t")[0]) - Number(b.split("\t")[0]));
console.log(`baseline ${baseline.mean.toFixed(4)} families ${families.join(" ")} (${Date.now() - start}ms)`);
for (const row of rows.slice(0, 80)) console.log(row);
