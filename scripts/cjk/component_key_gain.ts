#!/usr/bin/env -S npx tsx
import { readFileSync, writeFileSync } from "node:fs";
import { parseArgs } from "node:util";
import type { DictEntry } from "../../src/cjk/dictEntry.ts";
import {
  charUsage,
  keyPriority,
  dataPath,
  displacedKey,
  genDict,
  shortenKeys,
  SINGLE_KEY_CHARS,
  SKIP_SHAPES,
  skipKeys,
} from "../../src/cjk/index.ts";
import { readCsv, writeCsv } from "../../src/cjk/csv.ts";
import { isMain } from "../../src/cjk/text.ts";
import { lookup } from "../../src/cjk/glyph.ts";
import type { Sinogram } from "../../src/cjk/types/types.tsx";

export interface Component {
  name: string;
  spellings: string[][];
}

export interface Metrics {
  equal: number;
  weighted: number;
  shared: number;
}

const COMPONENTS: Component[] = [
  { name: "工", spellings: [["r="]] },
  { name: "止", spellings: [["ff"]] },
  { name: "夂", spellings: [["9\\'"]] },
  { name: "几", spellings: [["/=l="], ["/=l"], ["/1"]] },
  { name: "皿罒", spellings: [["nh"]] },
  { name: "了", spellings: [["vl'"]] },
  { name: "子", spellings: [[")", "vl'", "="]] },
  { name: "囗", spellings: [["o'"]] },
  { name: "广", spellings: [["|", "\\", "r"]] },
  { name: "士", spellings: [["|", "0", "="]] },
  { name: "止龰", spellings: [["ff"], ["fa"]] },
];

export const PLACEHOLDERS = [..."ЖЩЮЯБГДЛ"];
const KEYS = [..."abcdefghijklmnopqrstuvwxyz0123456789-=/\\'\"`"];
const TOP_KEYS = 12;
export const CANDIDATE_KEYS = KEYS.filter(key => key !== "=");
const SHOWN_CLASHES = 6;
const CHAR_DB = dataPath("char_db.csv");

const bare = (part: string): string => part.replace(/[VABST]/g, "");

function respell(encoding: string, spelling: string[], placeholder: string): string {
  const parts = encoding.split(".");
  const out: string[] = [];
  let at = 0;
  while (at < parts.length) {
    const matches = spelling.every((wanted, offset) => bare(parts[at + offset] ?? "") === wanted);
    if (matches) {
      const markers = parts.slice(at, at + spelling.length).join("").replace(/[^VABST]/g, "");
      out.push(placeholder + markers);
      at += spelling.length;
    } else {
      out.push(parts[at]);
      at += 1;
    }
  }
  return out.join(".");
}

export function measure(dict: DictEntry[] = genDict()): Metrics {
  const smol = skipKeys(dict, shortenKeys(dict, keyPriority()), SKIP_SHAPES);
  const moved = smol.map(({ key, char }) => ({ key: lookup(SINGLE_KEY_CHARS, key) !== undefined ? displacedKey(key) : key, char }));
  const typed = [...moved, ...[...SINGLE_KEY_CHARS].map(([key, char]) => ({ key, char }))];
  const shortest = new Map<Sinogram, number>();
  const length = (key: string): number => [...key.replace(/T$/, "")].length;
  for (const { key, char } of typed) shortest.set(char, Math.min(shortest.get(char) ?? Infinity, length(key)));
  const usage = charUsage();
  let keys = 0;
  let uses = 0;
  for (const [char, keyCount] of shortest) {
    keys += (usage.get(char) ?? 0) * keyCount;
    uses += usage.get(char) ?? 0;
  }
  const owners = new Map<string, Set<string>>();
  for (const { key, char } of dict) owners.set(key, (owners.get(key) ?? new Set()).add(char));
  return {
    equal: [...shortest.values()].reduce((sum, keyCount) => sum + keyCount, 0) / shortest.size,
    weighted: keys / uses,
    shared: [...owners.values()].filter(chars => chars.size > 1).length,
  };
}

export function withComponents(
  chosen: Component[],
  build: () => Metrics = measure,
): { metrics: Metrics; touched: number } {
  const original = readFileSync(CHAR_DB, "utf-8");
  const { header, rows } = readCsv(CHAR_DB);
  let touched = 0;
  for (const row of rows) {
    if (!row.encoding) continue;
    const before = row.encoding;
    chosen.forEach((component, index) => {
      for (const spelling of component.spellings) row.encoding = respell(row.encoding, spelling, PLACEHOLDERS[index]);
    });
    if (row.encoding !== before) touched++;
  }
  try {
    writeCsv(CHAR_DB, header, rows);
    return { metrics: build(), touched };
  } finally {
    writeFileSync(CHAR_DB, original);
  }
}

export const pairsOf = (dict: DictEntry[]): Set<string> => {
  const owners = new Map<string, string[]>();
  for (const { key, char } of dict) owners.set(key, [...(owners.get(key) ?? []), char]);
  return new Set([...owners.values()].flatMap(chars => chars.flatMap(a => chars.filter(b => a < b).map(b => a + b))));
};

export function newClashes(dict: DictEntry[], before: Set<string>): string[] {
  const owners = new Map<string, string[]>();
  for (const { key, char } of dict) owners.set(key, [...(owners.get(key) ?? []), char]);
  return [...owners]
    .filter(([, chars]) => chars.some(a => chars.some(b => a < b && !before.has(a + b))))
    .map(([key, chars]) => `${key} ${chars.join("")}`);
}

function candidates(component: Component): void {
  const placeholder = PLACEHOLDERS[0];
  let placed: DictEntry[] = [];
  const silent = console.log;
  console.log = () => undefined;
  const baseDict = genDict();
  const base = measure(baseDict);
  const before = pairsOf(baseDict);
  withComponents([component], () => {
    placed = genDict();
    return base;
  });
  const results = CANDIDATE_KEYS.map(key => {
    const dict = placed.map(entry => ({ ...entry, key: entry.key.replaceAll(placeholder, key) }));
    return { key, metrics: measure(dict), clashes: newClashes(dict, before) };
  }).sort((a, b) => a.clashes.length - b.clashes.length || a.metrics.weighted - b.metrics.weighted);
  console.log = silent;
  const header = `${component.name}: baseline weighted ${base.weighted.toFixed(4)} equal ${base.equal.toFixed(4)}`;
  console.log(header);
  for (const { key, metrics, clashes } of results.slice(0, TOP_KEYS)) {
    const parts = [
      `  ${key}`,
      `weighted ${(metrics.weighted - base.weighted).toFixed(4)}`,
      `equal ${(metrics.equal - base.equal).toFixed(4)}`,
      `new clashes ${clashes.length}${clashes.length ? ": " + clashes.slice(0, SHOWN_CLASHES).join(", ") : ""}`,
    ];
    console.log(parts.join("  "));
  }
}

function fromTokens(name: string): Component {
  const spellings = readCsv(dataPath("token_db.csv")).rows
    .filter(row => row.character === name && row.encoding)
    .map(row => [bare(row.encoding)]);
  if (!spellings.length) throw new Error(`no token for ${name}`);
  return { name, spellings };
}

function main(): void {
  const { values } = parseArgs({
    options: {
      candidates: { type: "string" },
      tokens: { type: "string" },
    },
  });
  const chosen = values.tokens ? values.tokens.split(",").map(fromTokens) : COMPONENTS;
  if (values.candidates) {
    for (const name of values.candidates.split(",")) {
      candidates(COMPONENTS.find(c => c.name === name) ?? fromTokens(name));
    }
    return;
  }
  const silent = console.log;
  console.log = () => undefined;
  const base = measure();
  const results = chosen.map(component => ({ component, ...withComponents([component]) }))
    .sort((a, b) => a.metrics.weighted - b.metrics.weighted);
  const all = withComponents(chosen.slice(0, PLACEHOLDERS.length));
  console.log = silent;
  const row = (label: string, metrics: Metrics, touched: number): string => [
    label.padEnd(8),
    String(touched).padStart(5),
    metrics.weighted.toFixed(4),
    (metrics.weighted - base.weighted).toFixed(4).padStart(8),
    metrics.equal.toFixed(4),
    (metrics.equal - base.equal).toFixed(4).padStart(8),
    String(metrics.shared - base.shared).padStart(4),
  ].join("  ");
  console.log(`baseline weighted ${base.weighted.toFixed(4)}, equal ${base.equal.toFixed(4)}, shared ${base.shared}`);
  console.log("component  chars  weighted  Δ         equal   Δ         Δshared");
  for (const { component, metrics, touched } of results) console.log(row(component.name, metrics, touched));
  console.log(row("all", all.metrics, all.touched));
}

if (isMain(import.meta)) main();
