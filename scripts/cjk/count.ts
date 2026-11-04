#!/usr/bin/env -S npx tsx
import { readFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { isMain, mostCommon } from "../../src/cjk/src/text.ts";

function countChineseChars(filename: string): [string, number][] {
  const text = readFileSync(filename, "utf-8");

  // const chars = text.match(/[一-鿿㐀-䶿]/g) ?? [];
  const chars = text.match(/[a-z0-9/\\=-]/g) ?? [];
  return mostCommon(chars);
}

if (isMain(import.meta)) {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: { n: { type: "string" } },  // Show top n characters
  });
  if (positionals.length !== 1) throw new Error("usage: count.ts [-n N] filename");  // File to analyze

  let charCounts = countChineseChars(positionals[0]);
  const n = values.n === undefined ? 0 : parseInt(values.n, 10);
  if (n) charCounts = charCounts.slice(0, n);

  for (const [char, count] of charCounts) console.log(`${char}: ${count}`);
}
