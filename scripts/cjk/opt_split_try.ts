import { readFileSync } from "node:fs";
import { type SplitPlan, describe, simulateSplit } from "./opt_split_lib.ts";

console.log(describe("baseline", simulateSplit({})));
for (const arg of process.argv.slice(2)) {
  const plan: SplitPlan = arg.endsWith(".json") ? JSON.parse(readFileSync(arg, "utf-8")) : JSON.parse(arg);
  console.log(describe(arg.length > 90 ? arg.slice(0, 90) : arg, simulateSplit(plan)));
}
