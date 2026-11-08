#!/usr/bin/env -S npx tsx
import { createReadStream, writeFileSync } from "node:fs";
import { basename } from "node:path";
import { createInterface } from "node:readline";
import { parseArgs } from "node:util";
import { fixed, isMain } from "../../src/cjk/text.ts";

export type Category = "han" | "digit" | "latin" | "punct" | "kana" | "other";

export interface CharRow {
  char: string;
  category: Category;
  total: number;
  perSource: number[];
}

const CATEGORY_PATTERNS: [Category, RegExp][] = [
  ["han", /\p{Script=Han}/u],
  ["digit", /\p{Nd}/u],
  ["latin", /\p{Script=Latin}/u],
  ["kana", /[\p{Script=Hiragana}\p{Script=Katakana}]/u],
  ["punct", /[\p{P}\p{S}]/u],
];

const WHITESPACE = /\s/u;

export function categorize(char: string): Category {
  const match = CATEGORY_PATTERNS.find(([, pattern]) => pattern.test(char));
  return match ? match[0] : "other";
}

async function countSentenceFile(path: string): Promise<Map<string, number>> {
  const counts = new Map<string, number>();
  const reader = createInterface({ input: createReadStream(path, "utf-8"), crlfDelay: Infinity });
  for await (const line of reader) {
    const sentence = line.slice(line.indexOf("\t") + 1);
    for (const char of sentence) {
      if (WHITESPACE.test(char)) continue;
      counts.set(char, (counts.get(char) ?? 0) + 1);
    }
  }
  return counts;
}

export async function countSources(paths: string[]): Promise<CharRow[]> {
  const sourceCounts = await Promise.all(paths.map(countSentenceFile));
  const allChars = new Set(sourceCounts.flatMap(counts => [...counts.keys()]));
  const rows = [...allChars].map(char => {
    const perSource = sourceCounts.map(counts => counts.get(char) ?? 0);
    const total = perSource.reduce((sum, n) => sum + n, 0);
    return { char, category: categorize(char), total, perSource };
  });
  return rows.sort((a, b) => b.total - a.total);
}

function codepoint(char: string): string {
  const hex = (char.codePointAt(0) ?? 0).toString(16).toUpperCase();
  return "U+" + hex.padStart(4, "0");
}

function toTsv(rows: CharRow[], sourceNames: string[]): string {
  const grandTotal = rows.reduce((sum, row) => sum + row.total, 0);
  const header = ["rank", "char", "codepoint", "category", "count", "per_million", ...sourceNames];
  const body = rows.map((row, index) => [
    String(index + 1),
    row.char,
    codepoint(row.char),
    row.category,
    String(row.total),
    fixed((row.total / grandTotal) * 1e6, 2),
    ...row.perSource.map(String),
  ]);
  return [header, ...body].map(cells => cells.join("\t")).join("\n") + "\n";
}

function summarize(rows: CharRow[]): string[] {
  const grandTotal = rows.reduce((sum, row) => sum + row.total, 0);
  const byCategory = new Map<Category, { tokens: number; types: number }>();
  for (const row of rows) {
    const entry = byCategory.get(row.category) ?? { tokens: 0, types: 0 };
    entry.tokens += row.total;
    entry.types += 1;
    byCategory.set(row.category, entry);
  }
  return [...byCategory].map(([category, { tokens, types }]) => {
    const share = fixed((tokens / grandTotal) * 100, 2) + "%";
    return `${category}\t${types} types\t${tokens} tokens\t${share}`;
  });
}

if (isMain(import.meta)) {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: { out: { type: "string", default: "outputs/char_freq.tsv" } },
  });
  if (positionals.length === 0) throw new Error("usage: char_freq.ts [--out FILE] sentences.txt...");

  const sourceNames = positionals.map(path => basename(path).replace(/-sentences\.txt$/, ""));
  const rows = await countSources(positionals);
  writeFileSync(values.out, toTsv(rows, sourceNames));
  console.log(summarize(rows).join("\n"));
  console.log(`wrote ${rows.length} rows to ${values.out}`);
}
