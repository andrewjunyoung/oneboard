#!/usr/bin/env -S npx tsx
/**
 * Lists components worth a shortcut, and keyboard keys no dict key uses yet.
 *
 * A candidate is a run of 1-4 adjacent tokens in char_db (no layout marker between
 * them, like 𧾷 = o.ff), abbreviated the way MULTI_TOKEN_ABBREVIATIONS does it:
 * to a free `Xi` radical key, or to a free single key. Every char counts equally.
 * The top candidates by estimate are rebuilt with the real gen-dict + smol pass.
 *
 *   npx tsx scripts/cjk/find_radicals.ts                 Top 25, goal 5
 *   npx tsx scripts/cjk/find_radicals.ts --top 40 --goal 5 --eval 60
 *   npx tsx scripts/cjk/find_radicals.ts --target s --kangxi --min-keys 4   Only whole Kangxi radicals, onto s
 *   npx tsx scripts/cjk/find_radicals.ts --with "9\\'=qi,-/-=ei"   Score on top of these picks
 *
 * Writes outputs/analysis/radical_candidates.csv.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { formatCsv } from "../../src/cjk/src/csv.ts";
import {
  genDict, loadCharDb, MULTI_TOKEN_ABBREVIATIONS, normalizeKey, outputKey, outputCodes, RADICAL_ABBREVIATIONS, smolEntries as shortenKeys,
} from "../../src/cjk/index.ts";

const ROOT = fileURLToPath(new URL("../../", import.meta.url));
const OUT = join(ROOT, "outputs/analysis/radical_candidates.csv");

// Every key the layout can type (graph.ts counts 46). The left column of the keyboard
// is the shape keys; anything here that no dict key uses is free.
const KEYBOARD = [..."`1234567890-=qwertyuiop[]\\asdfghjkl;'zxcvbnm,./"];
const RESERVED = new Set(["T", "'", "\"", "2", "i", "_", "|", ")"]);
const LAYOUT = /^[_|)]$|^[⿰-⿿]$/;

const escape = (s: string) => s.replace(/[\\^$.*+?()[\]{}|/-]/g, "\\$&");
// A run is its tokens' base codes; each token may carry S/T/V/A/B markers, which are kept.
const MARKERS = /[VABST]+$/;
const baseOf = (token: string) => token.replace(MARKERS, "");
const runPattern = (run: string) =>
  new RegExp(`(^|\\.)${run.split(".").map(t => escape(t) + "([VABST]*)").join("\\.")}(?=\\.|$)`, "g");
const runReplacement = (run: string, target: string) =>
  "$1" + target + run.split(".").map((_, i) => `$${i + 2}`).join("");
const abbreviate = (run: string, target: string): [RegExp, string] => [runPattern(run), runReplacement(run, target)];

// Kangxi radicals as unified chars (⼀-⿕ fold to them under NFKC), plus the
// simplified forms of the radicals that have one.
const KANGXI = new Set([
  ...Array.from({ length: 0x2fd6 - 0x2f00 }, (_, i) => String.fromCodePoint(0x2f00 + i).normalize("NFKC")),
  ..."讠钅饣纟门车马贝页见风鱼鸟龙齿韦麦黾卤长",
]);
const len = (key: string) => [...key].length;

function quiet<T>(fn: () => T): T {
  const log = console.log;
  console.log = () => {};
  try { return fn(); } finally { console.log = log; }
}

/** Mean smol key length, and how many chars' shortest smol key is over the goal. */
function score(goal: number) {
  const smol = shortenKeys(quiet(() => genDict()));
  const best = new Map<string, number>();
  for (const [key, char] of smol) best.set(char, Math.min(best.get(char) ?? Infinity, len(key)));
  const lengths = [...best.values()];
  return { mean: lengths.reduce((s, n) => s + n, 0) / lengths.length, over: lengths.filter(n => n > goal).length };
}

function main(): void {
  const { values: args } = parseArgs({ options: {
    top: { type: "string", default: "25" }, goal: { type: "string", default: "5" }, eval: { type: "string", default: "50" },
    with: { type: "string", default: "" }, target: { type: "string", default: "both" },
    kangxi: { type: "boolean", default: false }, "min-keys": { type: "string", default: "2" },
  } });
  const top = parseInt(args.top!, 10), goal = parseInt(args.goal!, 10), evalN = parseInt(args.eval!, 10);
  const minKeys = parseInt(args["min-keys"]!, 10);

  // Picks to apply before ranking, as run=target pairs (run tokens joined by .).
  for (const pick of args.with!.split(",").filter(Boolean)) {
    const at = pick.lastIndexOf("=");
    MULTI_TOKEN_ABBREVIATIONS.push(abbreviate(pick.slice(0, at), pick.slice(at + 1)));
  }

  const rows = loadCharDb().rows.filter(r => r.encoding?.trim());
  const dict = quiet(() => genDict());
  const smol = shortenKeys(dict);
  const smolLen = new Map<string, number>();
  for (const [key, char] of smol) smolLen.set(char, Math.min(smolLen.get(char) ?? Infinity, len(key)));

  // Free keys: unused anywhere in dict keys. Free radical keys: Xi not yet taken.
  const used = new Set(dict.flatMap(([key]) => [...key]));
  // Letters first: punctuation like , . ` may be eaten by the IME.
  const letterFirst = (a: string, b: string) => Number(!/[a-z]/.test(a)) - Number(!/[a-z]/.test(b));
  const freeKeys = KEYBOARD.filter(k => !used.has(k) && !RESERVED.has(k)).sort(letterFirst);
  const takenXi = new Set([...RADICAL_ABBREVIATIONS.map(r => r.abbreviation), ...MULTI_TOKEN_ABBREVIATIONS.map(([, a]) => a.replace(/^\$1|\$\d+/g, ""))]);
  const freeXi = KEYBOARD.filter(k => k !== "i" && !RESERVED.has(k) && !takenXi.has(k + "i")).sort(letterFirst).map(k => k + "i");

  // Name a run by the chars whose whole encoding is exactly that run (门 and 門 share one).
  const namesOf = new Map<string, string[]>();
  for (const r of rows) {
    const toks = outputCodes(r.encoding.trim()).split(".").filter(Boolean).map(baseOf);
    while (toks.length && LAYOUT.test(toks[0])) toks.shift();
    while (toks.length && LAYOUT.test(toks[toks.length - 1])) toks.pop();
    const run = toks.join(".");
    if (!namesOf.has(run)) namesOf.set(run, []);
    namesOf.get(run)!.push(r.character);
  }
  const nameOf = (run: string) => {
    const names = namesOf.get(run) ?? [];
    return [...names.filter(c => KANGXI.has(c)), ...names.filter(c => !KANGXI.has(c))].slice(0, 2).join("");
  };
  const isKangxi = (run: string) => (namesOf.get(run) ?? []).some(c => KANGXI.has(c));

  // Count each run of 1-12 adjacent tokens. Layout markers may sit inside a run (頁 is
  // |.r'.|.e.8) but not at its ends; radical keys never join one.
  const runs = new Map<string, { chars: Set<string>; overChars: Set<string> }>();
  for (const r of rows) {
    const toks = outputCodes(r.encoding.trim()).split(".").filter(Boolean);
    const seen = new Set<string>();
    for (let i = 0; i < toks.length; i++) {
      if (LAYOUT.test(toks[i])) continue;
      for (let n = 1; n <= 12 && i + n <= toks.length; n++) {
        const slice = toks.slice(i, i + n).map(baseOf);
        if (slice.some(t => !t || t.includes("i"))) break;
        if (LAYOUT.test(slice[n - 1])) continue;
        const run = slice.join(".");
        if (seen.has(run)) continue;
        seen.add(run);
        if (!runs.has(run)) runs.set(run, { chars: new Set(), overChars: new Set() });
        runs.get(run)!.chars.add(r.character);
        if ((smolLen.get(r.character) ?? 0) > goal) runs.get(run)!.overChars.add(r.character);
      }
    }
  }

  // Estimate: keys saved per char from the run's typed length, for a 2-key and a 1-key target.
  const typed = (run: string) => len(normalizeKey("_" + run.replace(/\./g, ""))) - 1;
  const targets = ({ both: [[freeXi[0], 2], [freeKeys[0], 1]], xi: [[freeXi[0], 2]] } as Record<string, (string | number)[][]>)[args.target!]
    ?? [[args.target!, len(args.target!)]];
  const estimates = [...runs].filter(([run]) => typed(run) >= minKeys && (!args.kangxi || isKangxi(run))).flatMap(([run, { chars, overChars }]) => {
    const keys = typed(run);
    return targets.filter(([t, l]) => t && keys > (l as number)).map(([target, l]) => ({
      run, target: target as string, keys, chars: chars.size, overChars: overChars.size,
      estimate: chars.size * (keys - (l as number)) + 10 * overChars.size,
    }));
  }).sort((a, b) => b.estimate - a.estimate).slice(0, evalN);

  const base = score(goal);
  console.log(`smol mean ${base.mean.toFixed(3)}, ${base.over} chars over ${goal} keys`);
  console.log(`Unused keyboard keys: ${freeKeys.join(" ") || "none"}`);
  // Targets are written as index.ts writes codes (radical keys end in i); shown as typed.
  console.log(`Free radical keys: ${freeXi.map(outputKey).join(" ")}`);

  const results = estimates.map(e => {
    MULTI_TOKEN_ABBREVIATIONS.push(abbreviate(e.run, e.target));
    try {
      const s = score(goal);
      return { ...e, name: nameOf(e.run), mean: s.mean, over: s.over };
    } finally {
      MULTI_TOKEN_ABBREVIATIONS.pop();
    }
  }).sort((a, b) => a.over - b.over || a.mean - b.mean).slice(0, top);

  console.log(`run              name  keys→   chars  over>${goal}  smol    Δover`);
  for (const r of results) {
    console.log(`${r.run.padEnd(16)} ${r.name.padEnd(4)}  ${String(r.keys).padStart(2)}→${outputKey(r.target).padEnd(3)} `
      + `${String(r.chars).padStart(5)}  ${String(r.overChars).padStart(6)}  ${r.mean.toFixed(3)}  ${String(r.over - base.over).padStart(5)}`);
  }
  mkdirSync(dirname(OUT), { recursive: true });
  writeFileSync(OUT, formatCsv([["run", "name", "keys", "target", "chars", "over_chars", "smol_mean", "over_goal", "delta_over"],
    ...results.map(r => [r.run, r.name, r.keys, outputKey(r.target), r.chars, r.overChars, r.mean.toFixed(4), r.over, r.over - base.over])], "\n"));
  console.log(`Wrote ${OUT}`);
}

main();
