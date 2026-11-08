#!/usr/bin/env -S npx tsx
import { baseFullEntries } from "./simulate_keys.ts";
import { chars } from "../../src/cjk/text.ts";
import { score } from "./opt_collapse.ts";

const keys = new Set(baseFullEntries().flatMap(([key]) => chars(key)));
const sources = process.argv[2]?.split(",") ?? ["x", "s", "l", "q", "k", "b"];
for (const from of sources) {
  const rows = [...keys]
    .filter(to => to !== from)
    .map(to => score(`${from}=${to}`, { merges: [[from, to]] }))
    .filter(s => s !== undefined)
    .sort((a, b) => a.secondShare - b.secondShare || a.mean - b.mean)
    .slice(0, 5);
  for (const s of rows) {
    const line = [s.label, s.mean.toFixed(4), String(s.clashCount), (s.secondShare * 100).toFixed(3) + "%"];
    console.log(line.join("  "));
  }
}
