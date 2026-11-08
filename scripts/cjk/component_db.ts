#!/usr/bin/env -S npx tsx
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { readCsv, writeCsv, type Row } from "../../src/cjk/csv.ts";
import {
  dataPath,
  KEY_RULES,
  mergeKeys,
  normalizeKey,
  outputCodes,
  swapKeys,
} from "../../src/cjk/index.ts";
import { isIdc } from "../../src/cjk/sinograms.ts";
import { chars, isMain, lines } from "../../src/cjk/text.ts";
import type { Sinogram } from "../../src/cjk/types/types.tsx";

export interface TopChar {
  char: Sinogram;
  code: string;
}

export interface ComponentStat {
  component: Sinogram;
  perMillion: number;
  leadingPerMillion: number;
  charCount: number;
  leadingCharCount: number;
  code: string;
  alone: string;
  isToken: boolean;
  leadingPrefix: string;
  leadingPrefixShare: number;
  topChars: TopChar[];
}

export interface ComponentUse {
  component: Sinogram;
  char: Sinogram;
  times: number;
  charCount: number;
  perMillion: number;
  leading: boolean;
  charCode: string;
  charFullKey: string;
}

export interface ComponentKeys {
  fullKeys: Map<Sinogram, string>;
  typedKeys: Map<Sinogram, string>;
}

export interface ComponentDb {
  stats: ComponentStat[];
  uses: ComponentUse[];
}

type Steps = Map<Sinogram, Sinogram[]>;

const ROOT = fileURLToPath(new URL("../../", import.meta.url));
export const FULL_DICT = join(ROOT, "outputs/dicts/dict.txt");
export const TYPED_DICT = join(ROOT, "outputs/dicts/smol_dict.txt");
export const COMPONENT_DB = dataPath("component_db.csv");
export const COMPONENT_CHARS = dataPath("component_chars.csv");

const PER = 1_000_000;
const TOP_CHARS = 3;
const STEP_SEPARATOR = " | ";
const ARROW = " → ";
const DECIMALS = 3;
const PREFIX_AGREEMENT = 0.8;
const PREFIX_MIN_CHARS = 3;

function parseSteps(decomposition: string): Steps {
  const steps: Steps = new Map();
  for (const step of decomposition.split(STEP_SEPARATOR)) {
    const at = step.indexOf(ARROW);
    if (at < 0) continue;
    const parent = step.slice(0, at).trim();
    const parts = chars(step.slice(at + ARROW.length).trim()).filter(c => !isIdc(c) && c.trim() !== "");
    if (!steps.has(parent)) steps.set(parent, parts);
  }
  return steps;
}

function occurrences(root: Sinogram, steps: Steps): Map<Sinogram, number> {
  const counts = new Map<Sinogram, number>();
  const walk = (node: Sinogram, path: Set<Sinogram>): void => {
    for (const part of steps.get(node) ?? []) {
      if (part === root || path.has(part)) continue;
      counts.set(part, (counts.get(part) ?? 0) + 1);
      walk(part, new Set([...path, part]));
    }
  };
  walk(root, new Set([root]));
  return counts;
}

function leadingChain(root: Sinogram, steps: Steps): Set<Sinogram> {
  const chain = new Set<Sinogram>();
  let node = steps.get(root)?.[0];
  while (node !== undefined && node !== root && !chain.has(node)) {
    chain.add(node);
    node = steps.get(node)?.[0];
  }
  return chain;
}

function tokenCodes(): Map<Sinogram, string> {
  const codes = new Map<Sinogram, string>();
  for (const row of readCsv(dataPath("token_db.csv")).rows) {
    if (!row.encoding || !row.character || isIdc(row.character)) continue;
    const bare = outputCodes("." + row.encoding).replace(/[VABST.]/g, "");
    const key = mergeKeys([[swapKeys(KEY_RULES.compress(normalizeKey(bare)))]])[0][0];
    if (!codes.has(row.character)) codes.set(row.character, key);
  }
  return codes;
}

export function shortestKeys(dictPath: string): Map<Sinogram, string> {
  const best = new Map<Sinogram, string>();
  for (const line of lines(readFileSync(dictPath, "utf-8"))) {
    const [key, char] = line.split("\t");
    if (!key || !char) continue;
    const current = best.get(char);
    if (current === undefined || chars(key).length < chars(current).length) best.set(char, key);
  }
  return best;
}

export const dictKeys = (): ComponentKeys => ({
  fullKeys: shortestKeys(FULL_DICT),
  typedKeys: shortestKeys(TYPED_DICT),
});

const inKeySpelling = (fullKey: string): string => fullKey.replace(/=(T?)$/, "$1");

function observedPrefix(keys: string[]): [prefix: string, share: number] {
  if (keys.length < PREFIX_MIN_CHARS) return ["", 0];
  let best: [string, number] = ["", 0];
  const longest = Math.max(...keys.map(key => chars(key).length));
  for (let length = 1; length <= longest; length++) {
    const counts = new Map<string, number>();
    for (const key of keys) {
      const prefix = chars(key).slice(0, length).join("");
      if (chars(prefix).length === length) counts.set(prefix, (counts.get(prefix) ?? 0) + 1);
    }
    const [prefix, count] = [...counts].sort((a, b) => b[1] - a[1])[0] ?? ["", 0];
    const share = count / keys.length;
    if (share < PREFIX_AGREEMENT) break;
    best = [prefix, share];
  }
  return best;
}

export function buildComponentDb({ fullKeys, typedKeys }: ComponentKeys): ComponentDb {
  const rows = readCsv(dataPath("char_db.csv")).rows;
  const total = rows.reduce((sum, row) => sum + (Number(row.count) || 0), 0);
  const scale = (count: number): number => (count / total) * PER;
  const uses: ComponentUse[] = [];
  for (const row of rows) {
    const steps = parseSteps(row.decomposition ?? "");
    const leading = leadingChain(row.character, steps);
    const charCount = Number(row.count) || 0;
    for (const [component, times] of occurrences(row.character, steps)) {
      uses.push({
        component,
        char: row.character,
        times,
        charCount,
        perMillion: scale(times * charCount),
        leading: leading.has(component),
        charCode: typedKeys.get(row.character) ?? "",
        charFullKey: fullKeys.get(row.character) ?? "",
      });
    }
  }
  const byComponent = new Map<Sinogram, ComponentUse[]>();
  for (const use of uses) byComponent.set(use.component, [...(byComponent.get(use.component) ?? []), use]);
  const tokens = tokenCodes();
  const codeOf = (component: Sinogram): string => {
    const token = tokens.get(component);
    if (token !== undefined) return token;
    const full = fullKeys.get(component);
    return full !== undefined ? inKeySpelling(full) : "";
  };
  const stats = [...byComponent].map(([component, list]): ComponentStat => {
    const inCorpus = list.filter(use => use.charCount > 0);
    const leading = inCorpus.filter(use => use.leading);
    const [leadingPrefix, leadingPrefixShare] = observedPrefix(leading.map(use => use.charFullKey).filter(Boolean));
    return {
      component,
      perMillion: list.reduce((sum, use) => sum + use.perMillion, 0),
      leadingPerMillion: leading.reduce((sum, use) => sum + scale(use.charCount), 0),
      charCount: inCorpus.length,
      leadingCharCount: leading.length,
      code: codeOf(component),
      alone: typedKeys.get(component) ?? "",
      isToken: tokens.has(component),
      leadingPrefix,
      leadingPrefixShare,
      topChars: [...inCorpus].sort((a, b) => b.charCount - a.charCount).slice(0, TOP_CHARS)
        .map(use => ({
          char: use.char,
          code: use.charCode,
        })),
    };
  }).sort((a, b) => b.perMillion - a.perMillion || b.charCount - a.charCount);
  return {
    stats,
    uses,
  };
}

const fixed = (value: number): string => value.toFixed(DECIMALS);

function statRow(stat: ComponentStat, rank: number): Row {
  return {
    rank: String(rank),
    component: stat.component,
    per_million: fixed(stat.perMillion),
    leading_per_million: fixed(stat.leadingPerMillion),
    char_count: String(stat.charCount),
    leading_char_count: String(stat.leadingCharCount),
    code: stat.code,
    code_length: String(chars(stat.code).length),
    alone_key: stat.alone,
    is_token: String(stat.isToken),
    leading_prefix: stat.leadingPrefix,
    leading_prefix_share: stat.leadingPrefixShare ? stat.leadingPrefixShare.toFixed(2) : "",
    top_chars: stat.topChars.map(top => `${top.char}:${top.code}`).join(" "),
  };
}

function useRow(use: ComponentUse): Row {
  return {
    component: use.component,
    char: use.char,
    times: String(use.times),
    char_count: String(use.charCount),
    per_million: fixed(use.perMillion),
    leading: String(use.leading),
    char_code: use.charCode,
    char_full_key: use.charFullKey,
  };
}

export function writeComponentDb(db: ComponentDb, statsPath = COMPONENT_DB, usesPath = COMPONENT_CHARS): void {
  const statRows = db.stats.map((stat, i) => statRow(stat, i + 1));
  writeCsv(statsPath, Object.keys(statRows[0]), statRows);
  const rank = new Map(db.stats.map((stat, i) => [stat.component, i]));
  const useRows = [...db.uses]
    .sort((a, b) => (rank.get(a.component) ?? 0) - (rank.get(b.component) ?? 0) || b.perMillion - a.perMillion)
    .map(useRow);
  writeCsv(usesPath, Object.keys(useRows[0]), useRows);
}

if (isMain(import.meta)) {
  const { values } = parseArgs({
    options: {
      components: { type: "string", default: COMPONENT_DB },
      uses: { type: "string", default: COMPONENT_CHARS },
    },
  });
  const db = buildComponentDb(dictKeys());
  writeComponentDb(db, values.components, values.uses);
  console.log(`${values.components}: ${db.stats.length} components`);
  console.log(`${values.uses}: ${db.uses.length} component-char rows`);
}
