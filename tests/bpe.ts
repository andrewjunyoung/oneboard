#!/usr/bin/env -S npx tsx
/**
Rank BPE candidates: key sequences that would save the most keystrokes if they
became a single key, alone and as the best *pair* of new keys.
Run with: npm run cjk:bpe

E[L] = sum p(c) * len(key(c)), with every char weighted equally (p = 1/N).
A new key replaces a multi-key sequence; each char's key is re-split optimally
(fewest keystrokes) with the new keys, so overlapping candidates are scored
jointly. First-order only: ignores collisions and smol_dict reshuffling.
*/
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { formatCsv } from "../src/cjk/src/csv.ts";
import { chars, cmp, fixed, isMain, padEnd, padStart, pct, signed } from "../src/cjk/src/text.ts";
import type { keystroke, Sinogram } from "../src/cjk/src/types/types.tsx";
import { ROOT, SMOL_DICT, shortestCodes } from "./graph.ts";

export const SINGLES_OUT = join(ROOT, "outputs/analysis/bpe_candidates.csv");
export const PAIRS_OUT = join(ROOT, "outputs/analysis/bpe_pairs.csv");
const LENGTHS = [2, 3];
export const POOL = 60;  // pairs are searched among the top POOL singles

type Codes = Map<Sinogram, keystroke[]>;  // char -> its key
type Weights = Map<Sinogram, number>;
type Index = Map<string, Set<Sinogram>>;
type Single = [seq: string, weighted: number, raw: number];
type Pair = [a: string, b: string, weighted: number, raw: number, lost: number];

/** Every char counts the same, regardless of how common it is. */
function charWeights(cs: Sinogram[]): Weights {
  return new Map(cs.map(c => [c, 1 / cs.length]));
}

function expectedLength(codes: Codes, p: Weights): number {
  let e = 0;
  for (const [c, k] of codes) e += (p.get(c) ?? 0) * k.length;
  return e;
}

/** Fewest keystrokes to type `key` when each of `newKeys` is one keystroke. */
function minKeystrokes(key: keystroke[], newKeys: keystroke[][]): number {
  const best = [0, ...key.map(() => key.length)];
  for (let i = 1; i <= key.length; i++) {
    best[i] = best[i - 1] + 1;
    for (const seq of newKeys) {
      if (i >= seq.length && seq.every((k, j) => key[i - seq.length + j] === k)) {
        best[i] = Math.min(best[i], best[i - seq.length] + 1);
      }
    }
  }
  return best[best.length - 1];
}

/** Map each candidate sequence to the chars whose key contains it. */
function indexSequences(codes: Codes): Index {
  const index: Index = new Map();
  for (const [char, key] of codes) {
    for (const n of LENGTHS) {
      for (let i = 0; i < key.length - n + 1; i++) {
        const seq = key.slice(i, i + n).join("");
        if (!index.has(seq)) index.set(seq, new Set());
        index.get(seq)!.add(char);
      }
    }
  }
  return index;
}

const hitsOf = (newKeys: string[], index: Index) => new Set(newKeys.flatMap(seq => [...index.get(seq)!]));

/** Weighted keystrokes saved per char (= -ΔE) and unweighted keystrokes saved. */
function gain(newKeys: string[], codes: Codes, p: Weights, index: Index): [number, number] {
  const split = newKeys.map(chars);
  let weighted = 0, raw = 0;
  for (const char of hitsOf(newKeys, index)) {
    const key = codes.get(char)!;
    const saved = key.length - minKeystrokes(key, split);
    if (saved) {
      weighted += (p.get(char) ?? 0) * saved;
      raw += saved;
    }
  }
  return [weighted, raw];
}

function examples(newKeys: string[], p: Weights, index: Index, n = 8): string {
  return [...hitsOf(newKeys, index)]
    .sort((a, b) => (p.get(b) ?? 0) - (p.get(a) ?? 0) || cmp(a, b))
    .slice(0, n).join("");
}

function rankSingles(codes: Codes, p: Weights, index: Index): Single[] {
  const ranked: Single[] = [...index.keys()].map(seq => [seq, ...gain([seq], codes, p, index)]);
  ranked.sort((a, b) => b[1] - a[1] || b[2] - a[2] || cmp(a[0], b[0]));
  return ranked;
}

/** Score every pair from the top `pool` singles jointly.
gain(A, B) <= gain(A) + gain(B), so if the best pair beats the top single plus
the best single outside the pool, no pair outside the pool can beat it. */
function rankPairs(singles: Single[], codes: Codes, p: Weights, index: Index, pool = POOL): [Pair[], boolean] {
  const top = singles.slice(0, pool);
  const pairs: Pair[] = [];
  for (let i = 0; i < top.length; i++) {
    for (let j = i + 1; j < top.length; j++) {
      const [a, ga] = top[i], [b, gb] = top[j];
      const [w, raw] = gain([a, b], codes, p, index);
      pairs.push([a, b, w, raw, Math.max(0, ga + gb - w)]);
    }
  }
  pairs.sort((x, y) => y[2] - x[2] || y[3] - x[3] || cmp(x[0], y[0]) || cmp(x[1], y[1]));
  const outside = singles.length > pool ? singles[pool][1] : 0;
  const proven = !pairs.length || pairs[0][2] >= singles[0][1] + outside;
  return [pairs, proven];
}

/** Plain BPE: take the best single, then the best second key given the first. */
function greedyPair(singles: Single[], codes: Codes, p: Weights, index: Index): [string, string, number] {
  const first = singles[0][0];
  let second = "", best = -Infinity;
  for (const [s] of singles.slice(1, POOL)) {
    const g = gain([first, s], codes, p, index)[0];
    if (g > best) { best = g; second = s; }
  }
  return [first, second, gain([first, second], codes, p, index)[0]];
}

export interface Candidates {
  base: number;
  singles: Single[];
  pairs: Pair[];
  proven: boolean;
  greedy: [string, string, number];
}

export function buildCandidates(dictPath = SMOL_DICT): Candidates {
  const codes: Codes = new Map([...shortestCodes(dictPath)].map(([c, k]) => [c, chars(k)]));
  const p = charWeights([...codes.keys()]);
  const base = expectedLength(codes, p);
  const index = indexSequences(codes);
  const singles = rankSingles(codes, p, index);
  const [pairs, proven] = rankPairs(singles, codes, p, index);
  const greedy = greedyPair(singles, codes, p, index);

  mkdirSync(dirname(SINGLES_OUT), { recursive: true });
  writeFileSync(SINGLES_OUT, formatCsv([
    ["rank", "sequence", "est_delta_E", "pct_of_E", "keystrokes_saved", "examples"],
    ...singles.map(([seq, g, raw], i) =>
      [i + 1, seq, fixed(-g, 4), pct(-g / base, 2), raw, examples([seq], p, index)]),
  ]));
  writeFileSync(PAIRS_OUT, formatCsv([
    ["rank", "first", "second", "est_delta_E", "pct_of_E", "keystrokes_saved", "overlap_lost", "examples"],
    ...pairs.map(([a, b, g, raw, lost], i) =>
      [i + 1, a, b, fixed(-g, 4), pct(-g / base, 2), raw, fixed(lost, 4), examples([a, b], p, index)]),
  ]));
  return { base, singles, pairs, proven, greedy };
}

export function report(r: Candidates, n = 10): string {
  const base = r.base;
  const out = [`E[L] = ${fixed(base, 3)} keys/char (all chars weighted equally)`, "best single keys:"];
  for (const [seq, g, raw] of r.singles.slice(0, n)) {
    out.push(`  ${padStart(seq, 4)}  ΔE ${signed(-g, 4)} (${signed(-g / base * 100, 2)}%)  ${raw} keystrokes`);
  }
  out.push("best pairs of keys (scored jointly):");
  for (const [a, b, g, , lost] of r.pairs.slice(0, n)) {
    out.push(`  ${padStart(a, 4)} + ${padEnd(b, 4)}  ΔE ${signed(-g, 4)} (${signed(-g / base * 100, 2)}%)  overlap lost ${fixed(lost, 4)}`);
  }
  const [a, b, g] = r.greedy;
  const best = r.pairs[0];
  const agrees = new Set([a, b]).size === new Set([best[0], best[1]]).size && [a, b].every(k => k === best[0] || k === best[1]);
  out.push(`greedy BPE picks ${a} then ${b}: ΔE ${signed(-g, 4)}; ` +
           `lookahead ${agrees ? "agrees" : `beats it by ${fixed(best[2] - g, 4)}`}`);
  out.push(r.proven ? "best pair is provably optimal" : `best pair not proven optimal; raise POOL above ${POOL}`);
  return out.join("\n");
}

if (isMain(import.meta)) {
  console.log(report(buildCandidates(), process.argv[2] ? parseInt(process.argv[2], 10) : 10));
  console.log([SINGLES_OUT, PAIRS_OUT].join("\n"));
}
