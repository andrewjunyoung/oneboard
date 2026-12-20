#!/usr/bin/env -S npx tsx
import { readFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { Converter } from "opencc-js";
import { chars, cpLen, fixed, isMain, lines, pct } from "../../src/cjk/text.ts";

const SQUIRREL_ESSAY = "/Library/Input Methods/Squirrel.app/Contents/SharedSupport/essay.txt";
const AUTO_COMMIT_LENGTH = 4;
const COMMIT_KEY = 1;
const SELECT_KEY = 1;

export interface Code {
  code: string;
  rank: number;
}

export interface Scheme {
  name: string;
  charCodes: Map<string, Code[]>;
  wordCodes: Map<string, Code[]>;
  autoCommit: boolean;
}

export interface TextCost {
  name: string;
  charsOnly: number;
  withWords: number;
  codeKeysOnly: number;
  wordShare: number;
}

interface RawEntry {
  text: string;
  code: string;
  weight: number;
}

function ranked(
  entries: RawEntry[],
  wordsRankedApart = false,
): [chars: Map<string, Code[]>, words: Map<string, Code[]>] {
  const byCode = new Map<string, RawEntry[]>();
  for (const entry of entries) {
    const group = wordsRankedApart && cpLen(entry.text) > 1 ? `${entry.code}\t` : entry.code;
    byCode.set(group, [...(byCode.get(group) ?? []), entry]);
  }
  const charCodes = new Map<string, Code[]>();
  const wordCodes = new Map<string, Code[]>();
  for (const group of byCode.values()) {
    group.sort((a, b) => b.weight - a.weight);
    group.forEach(({ text, code }, rank) => {
      const target = cpLen(text) === 1 ? charCodes : wordCodes;
      target.set(text, [...(target.get(text) ?? []), { code, rank }]);
    });
  }
  return [charCodes, wordCodes];
}

export function readRimeScheme(name: string, path: string): Scheme {
  const body = lines(readFileSync(path, "utf8"));
  const entries: RawEntry[] = [];
  for (const line of body.slice(body.indexOf("...") + 1)) {
    if (line === "" || line.startsWith("#")) continue;
    const [text, code, weight] = line.split("\t");
    if (code !== undefined && text) entries.push({ text, code, weight: Number(weight ?? 0) });
  }
  const [charCodes, wordCodes] = ranked(entries);
  return { name, charCodes, wordCodes, autoCommit: true };
}

export function readOneboardScheme(
  smolPath: string,
  compoundPath: string,
  charFreq: Map<string, number>,
  wordFreq: Map<string, number>,
): Scheme {
  const entries: RawEntry[] = [];
  for (const path of [smolPath, compoundPath]) {
    for (const line of lines(readFileSync(path, "utf8"))) {
      const [code, text] = line.split("\t");
      if (!code || !text) continue;
      const isWord = cpLen(text) > 1;
      const weight = isWord ? wordFreq.get(text) ?? 0 : charFreq.get(text) ?? 0;
      entries.push({ text, code, weight });
    }
  }
  const [charCodes, wordCodes] = ranked(entries, true);
  return { name: "Oneboard", charCodes, wordCodes, autoCommit: false };
}

export function readCorpus(path: string): Map<string, number> {
  const toSimplified = Converter({ from: "t", to: "cn" });
  const corpus = new Map<string, number>();
  for (const line of lines(readFileSync(path, "utf8"))) {
    const [text, count] = line.split("\t");
    if (!text || !count) continue;
    const simplified = toSimplified(text);
    corpus.set(simplified, (corpus.get(simplified) ?? 0) + Number(count));
  }
  return corpus;
}

const commitKeys = (scheme: Scheme, code: string): number =>
  scheme.autoCommit && cpLen(code) >= AUTO_COMMIT_LENGTH ? 0 : COMMIT_KEY;

const typingCost = (scheme: Scheme, { code, rank }: Code, withCommit: boolean): number =>
  cpLen(code) + (withCommit ? commitKeys(scheme, code) : 0) + (rank > 0 ? SELECT_KEY : 0);

function cheapest(scheme: Scheme, codes: Code[] | undefined, withCommit: boolean): number | undefined {
  if (!codes?.length) return undefined;
  return Math.min(...codes.map(code => typingCost(scheme, code, withCommit)));
}

function charsCost(scheme: Scheme, word: string, withCommit: boolean): number | undefined {
  let sum = 0;
  for (const char of chars(word)) {
    const cost = cheapest(scheme, scheme.charCodes.get(char), withCommit);
    if (cost === undefined) return undefined;
    sum += cost;
  }
  return sum;
}

export function textCost(scheme: Scheme, corpus: [string, number][]): TextCost {
  let charTotal = 0, charsOnly = 0, withWords = 0, codeKeysOnly = 0, wordTyped = 0;
  for (const [word, count] of corpus) {
    const byChars = charsCost(scheme, word, true)!;
    const byWord = cpLen(word) > 1 ? cheapest(scheme, scheme.wordCodes.get(word), true) : undefined;
    const best = byWord !== undefined && byWord < byChars ? byWord : byChars;
    const bareChars = charsCost(scheme, word, false)!;
    const bareWord = cpLen(word) > 1 ? cheapest(scheme, scheme.wordCodes.get(word), false) : undefined;
    charTotal += cpLen(word) * count;
    charsOnly += byChars * count;
    withWords += best * count;
    codeKeysOnly += Math.min(bareChars, bareWord ?? Infinity) * count;
    if (best !== byChars) wordTyped += cpLen(word) * count;
  }
  return {
    name: scheme.name,
    charsOnly: charsOnly / charTotal,
    withWords: withWords / charTotal,
    codeKeysOnly: codeKeysOnly / charTotal,
    wordShare: wordTyped / charTotal,
  };
}

function charFrequencies(corpus: Map<string, number>): Map<string, number> {
  const freq = new Map<string, number>();
  for (const [word, count] of corpus) {
    for (const char of chars(word)) freq.set(char, (freq.get(char) ?? 0) + count);
  }
  return freq;
}

if (isMain(import.meta)) {
  const { values } = parseArgs({
    options: {
      essay: { type: "string", default: SQUIRREL_ESSAY },
      oneboard: { type: "string", default: "outputs/dicts/smol_dict.txt" },
      compounds: { type: "string", default: "outputs/dicts/compound_dict.txt" },
      wubi: { type: "string", default: "data/wubi/wubi86.dict.yaml" },
    },
  });
  const corpus = readCorpus(values.essay!);
  const schemes = [
    readRimeScheme("Wubi 86", values.wubi!),
    readOneboardScheme(values.oneboard!, values.compounds!, charFrequencies(corpus), corpus),
  ];
  const all = [...corpus];
  const typeable = all.filter(([word]) =>
    schemes.every(scheme => chars(word).every(char => scheme.charCodes.has(char))));
  const textLength = (entries: [string, number][]): number =>
    entries.reduce((sum, [word, count]) => sum + cpLen(word) * count, 0);
  const coverage = textLength(typeable) / textLength(all);
  const typeableShare = `${typeable.length} of ${all.length} entries typeable in every scheme`;
  console.log(`corpus: ${typeableShare} (${pct(coverage, 1)} of text)`);
  console.log(["keys per char", "chars only", "with words", "code keys only", "typed as words"].join("\t"));
  for (const scheme of schemes) {
    const cost = textCost(scheme, typeable);
    console.log([
      cost.name,
      fixed(cost.charsOnly, 3),
      fixed(cost.withWords, 3),
      fixed(cost.codeKeysOnly, 3),
      pct(cost.wordShare, 1),
    ].join("\t"));
  }
}
