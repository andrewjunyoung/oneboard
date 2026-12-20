#!/usr/bin/env -S npx tsx
import { parseArgs } from "node:util";
import { loadCharDb } from "../../src/cjk/index.ts";
import { chars, isMain } from "../../src/cjk/text.ts";

export function decomposition(char: string): string[] {
  const row = loadCharDb().rows.find(({ character }) => character === char);
  if (row === undefined) return [`${char}: not in char_db.csv`];
  if (!row.decomposition || row.decomposition === "No steps") return [`${char}: no decomposition`];
  return row.decomposition.split(" | ");
}

if (isMain(import.meta)) {
  const { positionals } = parseArgs({ allowPositionals: true });
  const targets = positionals.flatMap(chars);
  if (!targets.length) throw new Error("usage: decomp.ts CHAR...");
  console.log(targets.map(target => decomposition(target).join("\n")).join("\n\n"));
}
