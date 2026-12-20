#!/usr/bin/env -S npx tsx
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { Converter } from "opencc-js";
import { NOUN, readDict } from "../../src/cjk/dictEntry.ts";
import { SINGLE_KEY_CHARS } from "../../src/cjk/index.ts";
import { chars, cmp, grouped, isMain, lines } from "../../src/cjk/text.ts";

const ROOT = fileURLToPath(new URL("../../", import.meta.url));
const DICTS = resolve(ROOT, "outputs/dicts");
const SQUIRREL_ESSAY = "/Library/Input Methods/Squirrel.app/Contents/SharedSupport/essay.txt";
const ESSAY_CACHE = resolve(ROOT, "outputs/essay.txt");
const ESSAY_URL = "https://raw.githubusercontent.com/rime/rime-essay/master/essay.txt";
const DEFAULT_MIN_FREQ = 100;
const CODE_SUFFIXES = /[=T]+$/;

export interface Word {
  text: string;
  freq: number;
}

export interface Compound {
  code: string;
  text: string;
  freq: number;
}

export function parseEssay(text: string): Word[] {
  return lines(text)
    .map(line => line.split("\t"))
    .filter(([word, freq]) => word && freq && chars(word).length > 1)
    .map(([word, freq]) => ({ text: word, freq: Number(freq) }));
}

export function withSimplified(words: Word[], toSimplified: (s: string) => string): Word[] {
  const freqs = new Map<string, number>();
  for (const { text, freq } of words) {
    for (const variant of new Set([text, toSimplified(text)])) {
      freqs.set(variant, (freqs.get(variant) ?? 0) + freq);
    }
  }
  return [...freqs].map(([text, freq]) => ({ text, freq }));
}

export function shortestCodes(entries: { key: string; char: string }[]): Map<string, string> {
  const codes = new Map<string, string>();
  for (const { key, char } of entries) {
    const known = codes.get(char);
    if (known === undefined || key.length < known.length) codes.set(char, key);
  }
  return codes;
}

export function compounds(words: Word[], codeOf: Map<string, string>): Compound[] {
  const out: Compound[] = [];
  for (const { text, freq } of words) {
    const codes = chars(text).map(char => codeOf.get(char));
    if (codes.every((code): code is string => code !== undefined)) {
      out.push({ code: codes.join(""), text, freq });
    }
  }
  return out.sort((a, b) => cmp(a.code, b.code) || b.freq - a.freq || cmp(a.text, b.text));
}

export function wordModeCode(charCodes: string[]): string {
  const keys = charCodes.map(code => chars(code.replace(CODE_SUFFIXES, "") || code));
  const take = (index: number, count: number): string => keys[index].slice(0, count).join("");
  if (keys.length === 2) return take(0, 2) + take(1, 2);
  if (keys.length === 3) return take(0, 1) + take(1, 1) + take(2, 2);
  return take(0, 1) + take(1, 1) + take(2, 1) + take(keys.length - 1, 1);
}

export function wordModeCompounds(words: Word[], fullCodeOf: Map<string, string>): Compound[] {
  const singleKeyOf = new Map<string, string>([...SINGLE_KEY_CHARS].map(([key, char]) => [char, key]));
  const out: Compound[] = [];
  for (const { text, freq } of words) {
    const codes = chars(text).map(char => singleKeyOf.get(char) ?? fullCodeOf.get(char));
    if (codes.every((code): code is string => code !== undefined)) {
      out.push({ code: wordModeCode(codes), text, freq });
    }
  }
  return out;
}

async function loadEssay(path: string | undefined): Promise<[path: string, text: string]> {
  const local = path ?? [SQUIRREL_ESSAY, ESSAY_CACHE].find(existsSync);
  if (local) return [local, readFileSync(local, "utf-8")];
  console.log(`Downloading ${ESSAY_URL}`);
  const response = await fetch(ESSAY_URL);
  if (!response.ok) throw new Error(`couldn't download ${ESSAY_URL}: ${response.status}`);
  const text = await response.text();
  mkdirSync(dirname(ESSAY_CACHE), { recursive: true });
  writeFileSync(ESSAY_CACHE, text);
  return [ESSAY_CACHE, text];
}

async function main(): Promise<void> {
  const { values: args } = parseArgs({
    options: {
      essay: { type: "string" },
      dict: { type: "string", default: resolve(DICTS, "smol_dict.txt") },
      "full-dict": { type: "string", default: resolve(DICTS, "dict.txt") },
      out: { type: "string", default: resolve(DICTS, "compound_dict.txt") },
      "min-freq": { type: "string", default: String(DEFAULT_MIN_FREQ) },
    },
  });
  const minFreq = Number(args["min-freq"]);
  if (!Number.isFinite(minFreq)) throw new Error(`--min-freq must be a number, got: ${args["min-freq"]}`);

  const [essayPath, essay] = await loadEssay(args.essay);
  const common = parseEssay(essay).filter(({ freq }) => freq >= minFreq);
  const toSimplified = Converter({ from: "t", to: "cn" });
  const words = withSimplified(common, toSimplified);
  const codeOf = shortestCodes(readDict(resolve(args.dict!)));
  const fullCodeOf = shortestCodes(readDict(resolve(args["full-dict"]!)));
  const wordMode = wordModeCompounds(words, fullCodeOf);
  const traditional = ({ text }: Compound): number => (toSimplified(text) === text ? 0 : 1);
  const result = [...compounds(words, codeOf), ...wordMode]
    .sort((a, b) =>
      cmp(a.code, b.code) || traditional(a) - traditional(b) || b.freq - a.freq || cmp(a.text, b.text));

  const out = resolve(args.out!);
  writeFileSync(out, result.map(({ code, text }) => `${code}\t${text}\t${NOUN}\n`).join(""));
  const codes = new Set(result.map(({ code }) => code)).size;
  const counts = `${grouped(result.length)} entries for ${grouped(words.length)} words`;
  const summary = `${counts}, ${grouped(codes)} distinct codes`;
  console.log(`Wrote ${out} from ${essayPath}: ${summary}`);
}

if (isMain(import.meta)) await main();
