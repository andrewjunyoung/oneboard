#!/usr/bin/env -S npx tsx
import { readFileSync } from "node:fs";
import { isMain, lines, replaceAll } from "../../src/cjk/src/text.ts";

function checkDuplicates(filename: string, ...tokens: string[]): boolean {
  const rows = lines(readFileSync(filename, "utf-8")).map(line => line.trim()).filter(Boolean);

  const keys = rows.map(line => line.split("\t")[0]);
  const dict = new Map(rows.map(line => [line.split("\t")[0], line.split("\t")[1]]));
  let modifiedKeys = [...keys];

  const target = tokens[0];
  for (const n of tokens.slice(1)) {
    console.log(n, target);
    modifiedKeys = modifiedKeys.map(key => replaceAll(key, `.${n}.`, `.${target}.`));
  }

  const counts = new Map<string, number>();
  for (const k of modifiedKeys) counts.set(k, (counts.get(k) ?? 0) + 1);
  const duplicates = [...counts].filter(([, v]) => v > 1).map(([k]) => k);

  if (duplicates.length > 0) {
    console.log(`New duplicates created: ${duplicates.length}`);
    for (const dup of duplicates) {
      console.log(`  ${dup}`);
      console.log(dict.get(dup) ?? "None");
    }
    return true;
  }
  console.log("No new duplicates");
  return false;
}

if (isMain(import.meta)) {
  const args = process.argv.slice(2);
  if (args.length < 3) {
    console.log("Usage: check_merge.ts <filename> <n1> <n2> [n3] ...");
    process.exit(1);
  }

  const [filename, ...tokens] = args;
  checkDuplicates(filename, ...tokens);
}
