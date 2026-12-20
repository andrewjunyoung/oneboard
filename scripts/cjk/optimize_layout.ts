#!/usr/bin/env -S npx tsx
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { readCsv } from "../../src/cjk/csv.ts";
import type { DictEntry } from "../../src/cjk/dictEntry.ts";
import {
  canonicalCode,
  charUsage,
  keyPriority,
  dataPath,
  displacedKey,
  genDict,
  joinUnits,
  outputCodes,
  RADICAL_ABBREVIATIONS,
  shortenKeys,
  SINGLE_KEY_CHARS,
  SKIP_SHAPES,
  skipKeys,
  typedUnits,
} from "../../src/cjk/index.ts";
import type { TypedUnit } from "../../src/cjk/index.ts";
import { isIdc } from "../../src/cjk/sinograms.ts";
import { isSinogram, keystroke, lookup } from "../../src/cjk/glyph.ts";
import type { Sinogram } from "../../src/cjk/types/types.tsx";

const ROOT = fileURLToPath(new URL("../../", import.meta.url));
const OUT_DIR = join(ROOT, "outputs/analysis");

const KEYS = [..."abcdefghijklmnopqrstuvwxyz0123456789-=/\\'\"`"];
const KEY_SET = new Set(KEYS);
const FIXED_PREFIX = "fixed:";
const NAMES_PER_UNIT = 4;
const PROGRESS_EVERY = 2000;
const SWAP_SHARE = 0.35;
const TOP_CHANGES = 25;
const CUMULATIVE_STEPS = 15;
const LONG_KEY = 5;

type Layout = Map<string, string>;

interface Entry {
  char: Sinogram;
  units: string[];
}

interface Metrics {
  equal: number;
  weighted: number;
  sharedFullKeys: number;
  sharedFullChars: number;
  sharedTypedKeys: number;
  overLong: number;
}

interface Options {
  iterations: number;
  seed: number;
  clashWeight: number;
  startTemp: number;
  endTemp: number;
  tag: string;
}

function readOptions(): Options {
  const { values } = parseArgs({
    options: {
      iterations: { type: "string", default: "40000" },
      seed: { type: "string", default: "1" },
      "clash-weight": { type: "string", default: "2" },
      "start-temp": { type: "string", default: "1.5" },
      "end-temp": { type: "string", default: "0.02" },
      tag: { type: "string", default: "" },
    },
  });
  return {
    iterations: Number(values.iterations),
    seed: Number(values.seed),
    clashWeight: Number(values["clash-weight"]),
    startTemp: Number(values["start-temp"]),
    endTemp: Number(values["end-temp"]),
    tag: values.tag ? `_${values.tag}` : "",
  };
}

function seededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const fixedUnit = (key: string): TypedUnit => ({ unit: FIXED_PREFIX + key, key: keystroke(key) });

const SUFFIX = /^[_|]?=?T?$/;

function matchUnits(key: string, candidates: TypedUnit[][]): TypedUnit[] | undefined {
  for (const units of candidates) {
    const typed = joinUnits(units);
    const marker = units.at(-1)?.key === "T" ? units.slice(0, -1) : undefined;
    if (marker && key === joinUnits(marker) + "=T") return [...marker, fixedUnit("="), units.at(-1)!];
    if (key.startsWith(typed) && SUFFIX.test(key.slice(typed.length))) {
      return [...units, ...[...key.slice(typed.length)].map(fixedUnit)];
    }
  }
  return undefined;
}

function buildEntries(): { entries: Entry[]; current: Layout } {
  const typed = new Map<Sinogram, TypedUnit[][]>();
  const typer = (canonical: string, char?: Sinogram): string => {
    const units = typedUnits(canonical, char);
    if (char !== undefined) typed.set(char, [...(typed.get(char) ?? []), units]);
    return joinUnits(units);
  };
  const dict = genDict(false, false, undefined, typer);
  for (const { abbreviation, vertical } of RADICAL_ABBREVIATIONS) {
    for (const form of vertical ?? []) typed.set(form, [typedUnits(canonicalCode(abbreviation))]);
  }
  const current: Layout = new Map();
  const entries = dict.map(({ key, char }): Entry => {
    const units = matchUnits(key, typed.get(char) ?? []);
    if (!units) throw new Error(`could not split ${char} ${key} into units`);
    for (const { unit, key: unitKey } of units) current.set(unit, unitKey);
    return { char, units: units.map(({ unit }) => unit) };
  });
  return { entries, current };
}

function unitNames(): Map<string, string[]> {
  const exact = new Map<string, string[]>();
  const inside = new Map<string, string[]>();
  const tokens = readCsv(dataPath("token_db.csv")).rows
    .filter(row => row.encoding && row.character && !isIdc(row.character));
  for (const { character, encoding } of tokens) {
    const bare = outputCodes("." + encoding).replace(/[VABST.]/g, "");
    const units = typedUnits(canonicalCode(bare), isSinogram(character) ? character : undefined).map(({ unit }) => unit);
    const target = units.length === 1 ? exact : inside;
    for (const unit of new Set(units)) {
      const names = target.get(unit) ?? [];
      if (!names.includes(character)) target.set(unit, [...names, character]);
    }
  }
  const names = new Map<string, string[]>();
  for (const unit of new Set([...exact.keys(), ...inside.keys()])) {
    names.set(unit, [...(exact.get(unit) ?? []), ...(inside.get(unit) ?? []).map(name => `(${name})`)]);
  }
  return names;
}

class PrefixScore {
  private readonly full = new Map<string, number>();
  private readonly proper = new Map<string, number>();
  extraKeys = 0;
  clashes = 0;

  constructor(keys: string[]) {
    for (const key of keys) this.update(key, 1);
  }

  private term(prefix: string): number {
    const extending = this.proper.get(prefix) ?? 0;
    return extending && extending + (this.full.get(prefix) ?? 0) >= 2 ? extending : 0;
  }

  private bump(map: Map<string, number>, prefix: string, delta: number): void {
    const before = this.term(prefix);
    const count = (map.get(prefix) ?? 0) + delta;
    if (count) map.set(prefix, count);
    else map.delete(prefix);
    this.extraKeys += this.term(prefix) - before;
  }

  update(key: string, delta: number): void {
    const keys = [...key];
    for (let length = 1; length < keys.length; length++) this.bump(this.proper, keys.slice(0, length).join(""), delta);
    const sharedBefore = Math.max(0, (this.full.get(key) ?? 0) - 1);
    this.bump(this.full, key, delta);
    this.clashes += Math.max(0, (this.full.get(key) ?? 0) - 1) - sharedBefore;
  }

  score(entryCount: number, clashWeight: number): number {
    return entryCount + this.extraKeys + clashWeight * this.clashes;
  }
}

class Search {
  readonly layout: Layout;
  readonly keys: string[];
  readonly scorer: PrefixScore;
  private readonly entriesOf = new Map<string, number[]>();

  constructor(
    private readonly entries: Entry[],
    start: Layout,
    private readonly clashWeight: number,
  ) {
    this.layout = new Map(start);
    entries.forEach((entry, index) => {
      for (const unit of new Set(entry.units)) this.entriesOf.set(unit, [...(this.entriesOf.get(unit) ?? []), index]);
    });
    this.keys = entries.map(entry => this.keyOf(entry));
    this.scorer = new PrefixScore(this.keys);
  }

  keyOf(entry: Entry): string {
    return entry.units.map(unit => this.layout.get(unit)!).join("");
  }

  score(): number {
    return this.scorer.score(this.entries.length, this.clashWeight);
  }

  occurrences(unit: string): number {
    return this.entriesOf.get(unit)?.length ?? 0;
  }

  assign(changes: Map<string, string>): Map<string, string> {
    const previous = new Map([...changes.keys()].map(unit => [unit, this.layout.get(unit)!]));
    const touched = new Set([...changes.keys()].flatMap(unit => this.entriesOf.get(unit) ?? []));
    for (const [unit, key] of changes) this.layout.set(unit, key);
    for (const index of touched) {
      const key = this.keyOf(this.entries[index]);
      if (key === this.keys[index]) continue;
      this.scorer.update(this.keys[index], -1);
      this.scorer.update(key, 1);
      this.keys[index] = key;
    }
    return previous;
  }
}

function anneal(search: Search, movable: string[], options: Options, describe: (unit: string) => string): string[] {
  const random = seededRandom(options.seed);
  const pick = <T>(items: T[]): T => items[Math.floor(random() * items.length)];
  const log: string[] = [];
  let currentScore = search.score();
  let bestScore = currentScore;
  let best = new Map(search.layout);
  const ratio = options.endTemp / options.startTemp;
  for (let iteration = 1; iteration <= options.iterations; iteration++) {
    const temperature = options.startTemp * ratio ** (iteration / options.iterations);
    const first = pick(movable);
    const changes = new Map<string, string>();
    if (random() < SWAP_SHARE) {
      const second = pick(movable);
      if (search.layout.get(first) === search.layout.get(second)) continue;
      changes.set(first, search.layout.get(second)!);
      changes.set(second, search.layout.get(first)!);
    } else {
      const to = pick(KEYS);
      if (to === search.layout.get(first)) continue;
      changes.set(first, to);
    }
    const before = new Map([...changes.keys()].map(unit => [unit, search.layout.get(unit)!]));
    search.assign(changes);
    const delta = search.score() - currentScore;
    if (delta <= 0 || random() < Math.exp(-delta / temperature)) {
      currentScore += delta;
      if (currentScore < bestScore) {
        bestScore = currentScore;
        best = new Map(search.layout);
        const moves = [...changes].map(([unit, key]) => `${describe(unit)} ${before.get(unit)}→${key}`);
        const parts = [
          `iter ${iteration}`,
          `T ${temperature.toFixed(3)}`,
          `best ${bestScore}`,
          `extra keys ${search.scorer.extraKeys}`,
          `clashes ${search.scorer.clashes}`,
          moves.join(" & "),
        ];
        log.push(parts.join("\t"));
      }
    } else {
      search.assign(before);
    }
    if (iteration % PROGRESS_EVERY === 0) {
      console.log(`iter ${iteration}: T ${temperature.toFixed(3)} score ${currentScore} best ${bestScore}`);
    }
  }
  search.assign(new Map([...best].filter(([unit, key]) => search.layout.get(unit) !== key)));
  return log;
}

function typedEntries(dict: DictEntry[]): DictEntry[] {
  const smol = skipKeys(dict, shortenKeys(dict, keyPriority()), SKIP_SHAPES);
  const moved = smol.map(({ key, char }) => ({ key: lookup(SINGLE_KEY_CHARS, key) !== undefined ? displacedKey(key) : key, char }));
  return [...moved, ...[...SINGLE_KEY_CHARS].map(([key, char]) => ({ key, char }))];
}

const keyLength = (key: string): number => [...key.replace(/T$/, "")].length;

function sharedKeys(dict: DictEntry[]): { keys: number; chars: number } {
  const owners = new Map<string, Set<string>>();
  for (const { key, char } of dict) owners.set(key, (owners.get(key) ?? new Set()).add(char));
  const shared = [...owners.values()].filter(chars => chars.size > 1);
  return { keys: shared.length, chars: shared.reduce((sum, chars) => sum + chars.size, 0) };
}

function measure(entries: Entry[], layout: Layout): Metrics {
  const dict = entries.map(entry => ({ key: entry.units.map(unit => layout.get(unit)!).join(""), char: entry.char }));
  const typed = typedEntries(dict);
  const shortest = new Map<Sinogram, number>();
  for (const { key, char } of typed) shortest.set(char, Math.min(shortest.get(char) ?? Infinity, keyLength(key)));
  const usage = charUsage();
  let keys = 0;
  let uses = 0;
  for (const [char, length] of shortest) {
    const count = usage.get(char) ?? 0;
    keys += count * length;
    uses += count;
  }
  const full = sharedKeys(dict);
  return {
    equal: [...shortest.values()].reduce((sum, length) => sum + length, 0) / shortest.size,
    weighted: keys / uses,
    sharedFullKeys: full.keys,
    sharedFullChars: full.chars,
    sharedTypedKeys: sharedKeys(typed).keys,
    overLong: [...shortest.values()].filter(length => length > LONG_KEY).length,
  };
}

function metricLines(label: string, metrics: Metrics): string[] {
  return [
    `${label}:`,
    `  keys per char, every char equal: ${metrics.equal.toFixed(4)}`,
    `  keys per char, weighted by frequency: ${metrics.weighted.toFixed(4)}`,
    `  shared full keys: ${metrics.sharedFullKeys} keys, ${metrics.sharedFullChars} chars`,
    `  shared typed keys: ${metrics.sharedTypedKeys}`,
    `  chars over ${LONG_KEY} typed keys: ${metrics.overLong}`,
  ];
}

const TERMINATOR_KEY = "=";

function alignKeys(
  found: Layout,
  current: Layout,
  movable: string[],
  weight: (unit: string) => number,
): { aligned: Layout; renames: string[] } {
  const overlap = new Map<string, Map<string, number>>();
  for (const unit of movable) {
    const row = overlap.get(found.get(unit)!) ?? new Map<string, number>();
    row.set(current.get(unit)!, (row.get(current.get(unit)!) ?? 0) + weight(unit));
    overlap.set(found.get(unit)!, row);
  }
  const pairs = [...overlap]
    .flatMap(([from, row]) => [...row].map(([to, shared]) => ({ from, to, shared })))
    .sort((a, b) => b.shared - a.shared);
  const rename = new Map([[TERMINATOR_KEY, TERMINATOR_KEY]]);
  const used = new Set([TERMINATOR_KEY]);
  for (const { from, to } of pairs) {
    if (rename.has(from) || used.has(to)) continue;
    rename.set(from, to);
    used.add(to);
  }
  const unused = KEYS.filter(key => !used.has(key));
  for (const key of KEYS) if (!rename.has(key)) rename.set(key, unused.shift()!);
  const movableSet = new Set(movable);
  const aligned = new Map([...found].map(([unit, key]) => [unit, movableSet.has(unit) ? rename.get(key)! : key]));
  const renames = [...rename].filter(([from, to]) => from !== to).map(([from, to]) => `${from}→${to}`);
  return { aligned, renames };
}

function identicalGroups(entries: Entry[]): number {
  const owners = new Map<string, Set<string>>();
  for (const { char, units } of entries) {
    const spelling = units.join("\u0001");
    owners.set(spelling, (owners.get(spelling) ?? new Set()).add(char));
  }
  return [...owners.values()].filter(chars => chars.size > 1).length;
}

function keyTable(layout: Layout, movable: string[], describe: (unit: string) => string): string[] {
  return KEYS.map(key => {
    const units = movable.filter(unit => layout.get(unit) === key);
    return `${key.padEnd(2)} ${units.map(describe).join("  ") || "-"}`;
  });
}

function main(): void {
  const options = readOptions();
  const { entries, current } = buildEntries();
  const names = unitNames();
  const usage = charUsage();
  const examples = new Map<string, Sinogram[]>();
  for (const { char, units } of entries) {
    for (const unit of new Set(units)) examples.set(unit, [...(examples.get(unit) ?? []), char]);
  }
  const commonest = (unit: string): string => (examples.get(unit) ?? [])
    .sort((a, b) => (usage.get(b) ?? 0) - (usage.get(a) ?? 0))
    .slice(0, NAMES_PER_UNIT - 1)
    .join("");
  const describe = (unit: string): string => {
    const known = (names.get(unit) ?? []).slice(0, NAMES_PER_UNIT).join("");
    return `${known || `in ${commonest(unit)}`}[${unit}]`;
  };
  const movable = [...current.keys()]
    .filter(unit => !unit.startsWith(FIXED_PREFIX) && KEY_SET.has(current.get(unit)!))
    .sort();
  const search = new Search(entries, current, options.clashWeight);
  const startScore = search.score();
  const startExtra = search.scorer.extraKeys;
  const startClashes = search.scorer.clashes;
  console.log(`${entries.length} entries, ${movable.length} movable units over ${KEYS.length} keys`);
  console.log(`start: score ${startScore}, extra keys ${startExtra}, clashes ${startClashes}`);

  const log = anneal(search, movable, options, describe);
  const searchedScore = search.score();
  const { aligned, renames } = alignKeys(search.layout, current, movable, unit => search.occurrences(unit));
  search.assign(new Map([...aligned].filter(([unit, key]) => search.layout.get(unit) !== key)));
  const best = new Map(search.layout);
  const bestScore = search.score();
  if (bestScore !== searchedScore) console.log(`warning: renaming keys changed the score ${searchedScore} → ${bestScore}`);
  console.log(`best: score ${bestScore}, extra keys ${search.scorer.extraKeys}, clashes ${search.scorer.clashes}`);

  const changed = movable.filter(unit => best.get(unit) !== current.get(unit));
  const impact = changed.map(unit => {
    search.assign(new Map([[unit, current.get(unit)!]]));
    const withoutIt = search.score() - bestScore;
    search.assign(new Map([[unit, best.get(unit)!]]));
    return { unit, withoutIt };
  }).sort((a, b) => b.withoutIt - a.withoutIt);

  const currentMetrics = measure(entries, current);
  const bestMetrics = measure(entries, best);
  const cumulative: string[] = [];
  const stepLayout = new Map(current);
  for (const { unit } of impact.slice(0, CUMULATIVE_STEPS)) {
    stepLayout.set(unit, best.get(unit)!);
    const step = measure(entries, stepLayout);
    const parts = [
      `+ ${describe(unit)} ${current.get(unit)}→${best.get(unit)}`,
      `equal ${step.equal.toFixed(4)}`,
      `weighted ${step.weighted.toFixed(4)}`,
      `shared full keys ${step.sharedFullKeys}`,
    ];
    cumulative.push(parts.join("  "));
  }

  const report = [
    `Layout search: ${options.iterations} iterations, seed ${options.seed}, clash weight ${options.clashWeight}`,
    `${entries.length} dict entries, ${movable.length} movable units, ${KEYS.length} keys`,
    `shared keys no layout can split (same units in the same order): ${identicalGroups(entries)}`,
    `proxy score (entries + non-unique prefix keys + clash weight × clashing chars): ${startScore} → ${bestScore}`,
    `keys renamed to line up with the current layout (the search log uses the names before this): ${renames.join(" ")}`,
    "",
    ...metricLines("Current layout", currentMetrics),
    ...metricLines("Best layout found", bestMetrics),
    "",
    `${changed.length} units moved. Core changes, ranked by how much the best layout loses if the unit moves back:`,
    ...impact.slice(0, TOP_CHANGES).map(({ unit, withoutIt }) => {
      const move = `${current.get(unit)} → ${best.get(unit)}`;
      return `  ${String(withoutIt).padStart(5)}  ${describe(unit)}  ${move}  (${search.occurrences(unit)} entries)`;
    }),
    "",
    "Applying the top changes one at a time to the current layout:",
    ...cumulative.map(line => "  " + line),
    "",
    "Current layout by key:",
    ...keyTable(current, movable, describe).map(line => "  " + line),
    "",
    "Best layout by key:",
    ...keyTable(best, movable, describe).map(line => "  " + line),
  ];
  const logPath = join(OUT_DIR, `layout_search${options.tag}.log`);
  const reportPath = join(OUT_DIR, `layout_report${options.tag}.txt`);
  mkdirSync(OUT_DIR, { recursive: true });
  writeFileSync(logPath, log.join("\n") + "\n");
  writeFileSync(reportPath, report.join("\n") + "\n");
  console.log(report.slice(0, 4 + 2 * 6 + 3 + TOP_CHANGES + 3 + CUMULATIVE_STEPS).join("\n"));
  console.log(`Wrote ${reportPath} and ${logPath}`);
}

main();
