#!/usr/bin/env -S npx tsx
/**
 * Explores uses for the 1 and 2 keys, alone and in combination. Every option is
 * rebuilt with the real gen-dict + smol pass and scored with all chars equal.
 *
 *   npx tsx scripts/cjk/explore_keys.ts            Singles, then the full grid
 *   npx tsx scripts/cjk/explore_keys.ts --top 30
 *
 * Dimensions:
 *   repeat  what 2 does: text (today: a repeated 2+ key unit), tok (a token equal to
 *           the one before it), back (a token equal to any earlier one), with or
 *           without the text rule as well, or none (2 is free, triples keep ").
 *   one     what 1 does: stroke (today: ㇉), or free (㇉ types as v).
 *   k1, k2  a component abbreviated to the free 1 or 2 key.
 *   skip    1 as a skip key for chars over the goal: the first a keys, 1, the last b.
 *
 * Writes outputs/analysis/key_options.csv.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { formatCsv } from "../../src/cjk/src/csv.ts";
import { compressDuplications, genDict, KEY_RULES, MULTI_TOKEN_ABBREVIATIONS, normalizeKey, shortenKeys, SKIP_KEY } from "../../src/cjk/index.ts";

const ROOT = fileURLToPath(new URL("../../", import.meta.url));
const OUT = join(ROOT, "outputs/analysis/key_options.csv");

const GOAL = 5;
const LAYOUT = /^[_|)]$|^[⿰-⿿]$/;
const MARKERS = /[VABST]+$/;
const len = (s: string) => [...s].length;
const escape = (s: string) => s.replace(/[\\^$.*+?()[\]{}|/-]/g, "\\$&");
const typed = (code: string) => len(normalizeKey("_" + code)) - 1;

// Components worth a single key, from find_radicals.ts.
const COMPONENTS: Record<string, string> = {
  "=.o": "一口", "0.=": "士", "a.=": "亼", "h.=": "廿", "-/-": "疒", "9\\'": "夂", "nh": "罒皿", "//r": "斤",
};

const triplesOnly = (s: string) => s.replace(/(.{2,}|.)\1\1/gu, '$1"');

/** 2 for a token (2+ typed keys) that repeats the previous token, or any earlier one. */
function repeatTokens(back: boolean) {
  return (tokens: string[]) => {
    const seen: string[] = [];
    return tokens.map(t => {
      const base = t.replace(MARKERS, "");
      if (!base || LAYOUT.test(base)) return t;
      const hit = typed(base) >= 2 && (back ? seen.includes(base) : seen[seen.length - 1] === base);
      seen.push(base);
      return hit ? "2" + t.slice(base.length) : t;
    });
  };
}

/** ㇉ (1) types as v, freeing 1. */
const freeOne = (tokens: string[]) => tokens.map(t => t.replace(/1/g, "v"));

const abbreviation = (run: string, target: string): [RegExp, string] => [
  new RegExp(`(^|\\.)${run.split(".").map(t => escape(t) + "([VABST]*)").join("\\.")}(?=\\.|$)`, "g"),
  "$1" + target + run.split(".").map((_, i) => `$${i + 2}`).join(""),
];

interface Option { repeat: string; one: string; k1: string; k2: string; skip: string }

function quiet<T>(fn: () => T): T {
  const log = console.log;
  console.log = () => {};
  try { return fn(); } finally { console.log = log; }
}

function build(o: Option) {
  const steps: ((t: string[]) => string[])[] = [];
  if (o.one === "free") steps.push(freeOne);
  if (o.repeat.startsWith("tok")) steps.push(repeatTokens(false));
  if (o.repeat.startsWith("back")) steps.push(repeatTokens(true));
  KEY_RULES.tokens = steps.length ? (t => steps.reduce((acc, f) => f(acc), t)) : undefined;
  KEY_RULES.compress = o.repeat === "text" || o.repeat.endsWith("+text") ? compressDuplications : triplesOnly;
  const pushed = [o.k1 && abbreviation(o.k1, "1"), o.k2 && abbreviation(o.k2, "2")].filter(Boolean) as [RegExp, string][];
  MULTI_TOKEN_ABBREVIATIONS.push(...pushed);
  try {
    const dict = quiet(() => genDict());
    let smol = shortenKeys(dict);
    if (o.skip) smol = skipKeys(dict, smol, o.skip);
    return smol;
  } finally {
    MULTI_TOKEN_ABBREVIATIONS.splice(MULTI_TOKEN_ABBREVIATIONS.length - pushed.length, pushed.length);
    KEY_RULES.tokens = undefined;
    KEY_RULES.compress = compressDuplications;
  }
}

/**
 * Gives each char over the goal a skip key: its first a keys, 1, then its last b
 * (a trailing T stays). Shapes are tried in order; a skip key is only used if no
 * other char gets it or already has it.
 */
function skipKeys(dict: string[][], smol: string[][], shapes: string): string[][] {
  const full = new Map(dict.map(([key, char]) => [char, key]));
  const taken = new Set(smol.map(([key]) => key));
  let result = smol;
  for (const shape of shapes.split("|")) {
    const [a, b] = shape.split(",").map(Number);
    const proposals = new Map<string, string[]>();
    for (const [key, char] of result) {
      if (len(key) <= GOAL) continue;
      const body = full.get(char)!.replace(/T$/, ""), marker = full.get(char)!.endsWith("T") ? "T" : "";
      if (len(body) <= a + b + 1) continue;
      const skip = [...body].slice(0, a).join("") + SKIP_KEY + [...body].slice(-b).join("") + marker;
      if (len(skip) >= len(key)) continue;
      if (!proposals.has(skip)) proposals.set(skip, []);
      proposals.get(skip)!.push(char);
    }
    const assigned = new Map<string, string>();
    for (const [skip, cs] of proposals) if (cs.length === 1 && !taken.has(skip)) { assigned.set(cs[0], skip); taken.add(skip); }
    result = result.map(([key, char, tag]) => [assigned.get(char) ?? key, char, tag]);
  }
  return result;
}

function score(smol: string[][]) {
  const best = new Map<string, number>();
  const holders = new Map<string, Set<string>>();
  for (const [key, char] of smol) {
    best.set(char, Math.min(best.get(char) ?? Infinity, len(key)));
    if (!holders.has(key)) holders.set(key, new Set());
    holders.get(key)!.add(char);
  }
  const lengths = [...best.values()];
  return {
    mean: lengths.reduce((s, n) => s + n, 0) / lengths.length,
    over: lengths.filter(n => n > GOAL).length,
    shared: [...holders.values()].filter(cs => cs.size > 1).reduce((s, cs) => s + cs.size, 0),
  };
}

const label = (o: Option) => [
  `2=${o.repeat}`, `1=${o.one}`, o.k1 && `${COMPONENTS[o.k1]}→1`, o.k2 && `${COMPONENTS[o.k2]}→2`, o.skip && `skip(${o.skip})`,
].filter(Boolean).join("  ");

function main(): void {
  const { values: args } = parseArgs({ options: { top: { type: "string", default: "25" } } });
  const top = parseInt(args.top!, 10);
  const base: Option = { repeat: "text", one: "stroke", k1: "", k2: "", skip: "3,1|2,2" };  // As gen-dict does today
  const baseline = score(build(base));
  const fmt = (s: ReturnType<typeof score>) =>
    `${s.mean.toFixed(3)}  ${String(s.over).padStart(4)} (${String(s.over - baseline.over).padStart(4)})  ${String(s.shared - baseline.shared).padStart(4)}`;
  console.log(`baseline: mean ${baseline.mean.toFixed(3)}, ${baseline.over} over ${GOAL}, ${baseline.shared} chars on shared keys`);

  const repeats = ["text", "none", "tok", "back", "tok+text", "back+text"];
  const skips = ["", "3,1", "2,2", "3,1|2,2", "3,1|2,2|2,1|1,2"];
  const comps = ["", ...Object.keys(COMPONENTS)];

  const options: Option[] = [];
  for (const repeat of repeats) for (const one of ["stroke", "free"]) for (const skip of skips) {
    for (const k1 of one === "free" && !skip ? comps : [""]) {
      for (const k2 of repeat === "none" ? comps : [""]) {
        if (k1 && k1 === k2) continue;
        options.push({ repeat, one, k1, k2, skip });
      }
    }
  }
  console.log(`Scoring ${options.length} options...`);
  const results = options.map(o => ({ o, s: score(build(o)) }));

  const header = "option                                              mean   over (Δ)     Δshared";
  const show = (rows: typeof results) => rows.forEach(({ o, s }) => console.log(`${label(o).padEnd(50)}  ${fmt(s)}`));
  const isSingle = (o: Option) =>
    [o.repeat !== "text", o.one !== "stroke" || !!o.k1, !!o.k2, !!o.skip].filter(Boolean).length <= 1 && !(o.k2 && o.repeat !== "none");
  console.log("\nSingle changes:\n" + header);
  show(results.filter(r => isSingle(r.o) || (r.o.repeat === "none" && r.o.k2 && r.o.one === "stroke" && !r.o.skip))
    .sort((a, b) => a.s.over - b.s.over || a.s.mean - b.s.mean));
  console.log(`\nBest ${top} combinations (no new shared keys), by over ${GOAL}:\n` + header);
  show(results.filter(r => r.s.shared <= baseline.shared).sort((a, b) => a.s.over - b.s.over || a.s.mean - b.s.mean).slice(0, top));
  console.log(`\nBest ${top} by mean:\n` + header);
  show(results.filter(r => r.s.shared <= baseline.shared).sort((a, b) => a.s.mean - b.s.mean || a.s.over - b.s.over).slice(0, top));

  mkdirSync(dirname(OUT), { recursive: true });
  writeFileSync(OUT, formatCsv([["repeat", "one", "k1", "k2", "skip", "mean", "over", "shared"],
    ...results.map(({ o, s }) => [o.repeat, o.one, o.k1, o.k2, o.skip, s.mean.toFixed(4), s.over, s.shared])], "\n"));
  console.log(`Wrote ${OUT}`);
}

main();
