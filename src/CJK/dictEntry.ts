import { readFileSync } from "node:fs";
import { sinogram } from "./glyph.ts";
import { lines } from "./text.ts";
import type { Sinogram } from "./types/types.tsx";

export const NOUN = "名詞";

export interface DictEntry {
  key: string;
  char: Sinogram;
}

export function readDict(path: string): DictEntry[] {
  return lines(readFileSync(path, "utf-8"))
    .map(line => line.trim().split("\t"))
    .filter(fields => fields.length >= 2)
    .map(([key, char]) => ({ key, char: sinogram(char) }));
}

export const keyOfChar = (entries: DictEntry[]): Map<Sinogram, string> =>
  new Map(entries.map(({ key, char }) => [char, key]));
