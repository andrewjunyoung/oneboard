#!/usr/bin/env -S npx tsx
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { readCsv } from "../src/cjk/csv.ts";
import { chars, cmp, cpLen, fixed, grouped, isMain, lines, pct, xmlEscape } from "../src/cjk/text.ts";
import type { Sinogram } from "../src/cjk/types/types.tsx";
import { lookup, sinogram } from "../src/cjk/glyph.ts";
import { keyCaps, keyUsageCharts } from "./key_usage.ts";
import { cheatsheetData } from "./learn.ts";
import { componentCards } from "./component_freq.ts";
import {
  buildComponentDb,
  COMPONENT_CHARS,
  COMPONENT_DB,
  writeComponentDb,
  type ComponentDb,
} from "../scripts/cjk/component_db.ts";
import type { CheatsheetData, KeyEntry, OracleData } from "../src/web/src/components/oracle/oracleData.ts";
import type { ComponentsData } from "../src/web/src/components/oracle/componentData.ts";
import { keyShapes } from "../src/cjk/index.ts";
import { isIdc } from "../src/cjk/sinograms.ts";
import { ALL, LookalikeObject } from "../src/cjk/components.ts";

export const ROOT = resolve(fileURLToPath(import.meta.url), "../..");
export const SMOL_DICT = join(ROOT, "outputs/dicts/smol_dict.txt");
const FULL_DICT = join(ROOT, "outputs/dicts/dict.txt");
const CHAR_DB = join(ROOT, "data/char_db.csv");
const GENERATED = join(ROOT, "src/web/src/generated");
const GRAPH = join(GENERATED, "keystrokes.json");
const GRAPH_BARE = join(GENERATED, "keystrokes_no_XYST.json");
const CHEATSHEET = join(GENERATED, "cheatsheet.json");
const COMPONENTS = join(GENERATED, "components.json");

const MODIFIERS = "'YST";
const GOAL = 5;
const KEYS = 46;
const CAPPED_LENGTHS = [1, 2, 3];
const SAMPLES = 10;

export function logicalLimit(nChars: number, keys = KEYS): number {
  let n = 1;
  while (keys ** n <= nChars) n++;
  return n;
}

export const keyLen = (key: string): number => cpLen(key.replace(/T$/, ""));

export function shortestCodes(dictPath = SMOL_DICT): Map<Sinogram, string> {
  const codes = new Map<Sinogram, string>();
  for (const line of lines(readFileSync(dictPath, "utf-8"))) {
    const parts = line.split("\t");
    if (parts.length >= 2) {
      const [key, rawChar] = parts;
      const char = sinogram(rawChar);
      if (!codes.has(char) || keyLen(key) < keyLen(codes.get(char)!)) codes.set(char, key);
    }
  }
  return codes;
}

export function shortestKeys(dictPath = SMOL_DICT): Map<Sinogram, number> {
  return new Map([...shortestCodes(dictPath)].map(([c, k]) => [c, keyLen(k)]));
}

export function latinLookalikes(): Map<Sinogram, string> {
  const lookalikes = new Map<Sinogram, string>();
  for (const o of ALL) {
    if (o instanceof LookalikeObject && !lookalikes.has(o.sinogram)) lookalikes.set(o.sinogram, o.latinLookalike);
  }
  return lookalikes;
}

export function decompositions(codes: Map<Sinogram, string>, charDb = CHAR_DB): Map<Sinogram, string> {
  const lookalikes = latinLookalikes();
  const out = new Map<Sinogram, string>();
  for (const row of readCsv(charDb).rows) {
    const char = sinogram(row.character);
    if (!codes.has(char)) continue;
    if (row.composition) {
      const parts = chars(row.composition).filter(c => !isIdc(c)).map(c => lookup(lookalikes, c) ?? c);
      out.set(char, parts.join(" "));
    } else if (lookalikes.has(char)) {
      out.set(char, lookalikes.get(char)!);
    }
  }
  return out;
}

function charCounts(charDb = CHAR_DB): Map<Sinogram, number> {
  return new Map(readCsv(charDb).rows.filter(r => r.count).map(r => [sinogram(r.character), parseFloat(r.count)]));
}

export function branchesPast(codes: Map<Sinogram, string>, cap = GOAL): Map<string, Sinogram[]> {
  const branches = new Map<string, Sinogram[]>();
  for (const [c, k] of codes) {
    if (keyLen(k) >= cap) {
      const p = chars(k).slice(0, cap).join("");
      if (!branches.has(p)) branches.set(p, []);
      branches.get(p)!.push(c);
    }
  }
  return new Map([...branches].filter(([, cs]) => cs.some(c => keyLen(codes.get(c)!) > cap)));
}

function niceStep(top: number): number {
  for (const step of [1, 2, 5, 10, 20, 25, 50, 100, 200, 250, 500, 1000, 2000, 5000]) {
    if (top / step <= 5) return step;
  }
  return 10000;
}

function charsByLength(codes: Map<Sinogram, string>, freq = new Map<Sinogram, number>()): Map<number, Sinogram[]> {
  const byLength = new Map<number, Sinogram[]>();
  const sorted = [...codes.keys()].sort((a, b) => (freq.get(b) ?? 0) - (freq.get(a) ?? 0) || cmp(a, b));
  for (const c of sorted) {
    const n = keyLen(codes.get(c)!);
    if (!byLength.has(n)) byLength.set(n, []);
    byLength.get(n)!.push(c);
  }
  return byLength;
}

function buildSvg(
  codes: Map<Sinogram, string>,
  freq?: Map<Sinogram, number>,
  title = "Keystrokes needed per character",
): string {
  const counts = new Map<number, number>();
  for (const k of codes.values()) counts.set(keyLen(k), (counts.get(keyLen(k)) ?? 0) + 1);
  const maxLength = Math.max(...counts.keys());
  const lengths = Array.from({ length: maxLength }, (_, i) => i + 1);
  const total = codes.size;
  const withinGoal = [...counts].filter(([k]) => k <= GOAL).reduce((s, [, n]) => s + n, 0);
  const limit = logicalLimit(total);
  const byLength = charsByLength(codes, freq);
  const sampled = new Set([...counts.keys()].filter(k => k > GOAL));

  const width = 720, height = 400;
  const left = 56, right = 16, top = 72, bottom = 48;
  const plotW = width - left - right, plotH = height - top - bottom;
  const maxCount = Math.max(...counts.values());
  const step = niceStep(maxCount);
  const yMax = Math.ceil(Math.trunc(maxCount * 1.1) / step) * step;
  const band = plotW / lengths.length;
  const barW = Math.min(24, band - 2);

  const y = (v: number) => top + plotH - v / yMax * plotH;
  const f1 = (v: number) => fixed(v, 1);

  const out = [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" ` +
    `width="${width}" height="${height}" font-family="system-ui, sans-serif" role="img" ` +
    `aria-label="${xmlEscape(title)}">`,
    "<style>",
    ".bg{fill:var(--page)} .t1{fill:var(--text-1)} .t2{fill:var(--text-2)}",
    ".grid{stroke:var(--grid);stroke-width:1} .bar{fill:var(--series);pointer-events:none}",
    ".col{fill:transparent;cursor:pointer} .col:hover,.col.on{fill:var(--grid)}",
    ".sample{fill:var(--text-1);font-variant-numeric:normal} .hit{fill:transparent}",
    ".cap{pointer-events:none;stroke:var(--text-1);stroke-width:1.5;stroke-dasharray:4 3} .capt{pointer-events:none}",
    ".tip{display:none;pointer-events:none} .s:hover .tip{display:inline} .s:hover .sample{fill:var(--series)}",
    ".tip rect{fill:var(--text-1)} .tip text{fill:var(--page);font-family:ui-monospace,monospace}",
    "text{font-size:12px;font-variant-numeric:tabular-nums}",
    "</style>",
    `<rect class="bg" width="${width}" height="${height}"/>`,
    `<text class="t1" x="${left}" y="28" style="font-size:16px;font-weight:600">` +
    `${xmlEscape(title)}</text>`,
    `<text class="t2" x="${left}" y="50">${grouped(total)} chars · longest ${maxLength} keys · ` +
    `${pct(withinGoal / total, 0)} within the ${GOAL}-key goal · ` +
    `logical limit ${limit} (${KEYS}^${limit} &gt; ${grouped(total)})</text>`,
  ];

  for (let v = 0; v <= yMax; v += step) {
    out.push(`<line class="grid" x1="${left}" x2="${width - right}" y1="${f1(y(v))}" y2="${f1(y(v))}"/>`);
    out.push(`<text class="t2" x="${left - 8}" y="${f1(y(v) + 4)}" text-anchor="end">${grouped(v)}</text>`);
  }

  for (const [at, label] of [[limit, `${KEYS}-key limit ≤ ${limit}`], [GOAL, `goal ≤ ${GOAL}`]] as const) {
    const x = left + at * band;
    out.push(`<line class="grid" x1="${f1(x)}" x2="${f1(x)}" y1="${top - 8}" y2="${top + plotH}" ` +
             `style="stroke:var(--text-2)"/>`);
    out.push(`<text class="t2" x="${f1(x + 6)}" y="${top}">${label}</text>`);
  }

  const base = top + plotH;
  const r = 4;
  const cols: string[] = [];
  lengths.forEach((length, i) => {
    const n = counts.get(length) ?? 0;
    const cx = left + band * i + band / 2;
    const x0 = cx - barW / 2;
    if (n) {
      cols.push(`<rect class="col" data-len="${length}" x="${f1(left + band * i)}" y="${top - 8}" ` +
                `width="${f1(band)}" height="${plotH + 8}"><title>${length} keys: ${grouped(n)} chars ` +
                `- click to list them</title></rect>`);
      const h = base - y(n);
      const rr = Math.min(r, h, barW / 2);
      const d = `M${f1(x0)},${base} V${f1(base - h + rr)} Q${f1(x0)},${f1(base - h)} ${f1(x0 + rr)},${f1(base - h)} ` +
                `H${f1(x0 + barW - rr)} Q${f1(x0 + barW)},${f1(base - h)} ${f1(x0 + barW)},${f1(base - h + rr)} ` +
                `V${base} Z`;
      const examples = byLength.get(length)!.slice(0, SAMPLES);
      out.push(`<path class="bar" d="${d}"/>`);
      if (sampled.has(length)) {
        chars(examples.join("")).reverse().forEach((c, k) => {
          const ty = base - h - 24 - 14 * k;
          const code = lookup(codes, c) ?? "";
          const label = xmlEscape(`${c} ${code}`);
          const tipW = 30 + 7 * cpLen(code);
          const tipX = cx - 14 - tipW;
          out.push(`<g class="s"><title>${label}</title>` +
                   `<rect class="hit" x="${f1(cx - 10)}" y="${f1(ty - 12)}" width="20" height="14"/>` +
                   `<text class="sample" x="${f1(cx)}" y="${f1(ty)}" text-anchor="middle">${xmlEscape(c)}</text>` +
                   `<g class="tip"><rect x="${f1(tipX)}" y="${f1(ty - 14)}" width="${tipW}" height="18" rx="4"/>` +
                   `<text x="${f1(tipX + 7)}" y="${f1(ty)}">${label}</text></g></g>`);
        });
      }
      out.push(`<text class="t1" x="${f1(cx)}" y="${f1(base - h - 6)}" text-anchor="middle">${grouped(n)}</text>`);
    }
    out.push(`<text class="t2" x="${f1(cx)}" y="${base + 18}" text-anchor="middle">${length}</text>`);
  });

  for (const length of CAPPED_LENGTHS) {
    const cap = KEYS ** length, x0 = left + band * (length - 1), cx = x0 + band / 2;
    const n = counts.get(length) ?? 0;
    if (cap > yMax) {
      out.push(`<text class="t1 capt" x="${f1(x0 + band - 4)}" y="${top}" text-anchor="end">` +
               `max ${grouped(cap)} ↑</text>`);
      continue;
    }
    out.push(`<line class="cap" x1="${f1(cx - barW / 2 - 3)}" x2="${f1(cx + barW / 2 + 3)}" ` +
             `y1="${f1(y(cap))}" y2="${f1(y(cap))}"/>`);
    const clearOfCount = y(n) - 20;
    const capY = f1(Math.min(y(cap) - 5, clearOfCount));
    out.push(`<text class="t1 capt" x="${f1(cx + barW / 2 + 3)}" y="${capY}" text-anchor="end">` +
             `max ${grouped(cap)}</text>`);
  }

  out.push(`<text class="t2" x="${f1(left + plotW / 2)}" y="${height - 8}" text-anchor="middle">` +
           "keystrokes</text>");
  out.push("</svg>");
  const bg = out.findIndex(line => line.startsWith('<rect class="bg"'));
  out.splice(bg + 1, 0, ...cols);
  return out.join("\n");
}

export function averageKeys(
  codes: Map<Sinogram, string>,
  freq: Map<Sinogram, number>,
): { weighted: number; equal: number } {
  let keys = 0, uses = 0;
  for (const [c, k] of codes) {
    const n = freq.get(c) ?? 0;
    keys += n * keyLen(k);
    uses += n;
  }
  const equal = [...codes.values()].reduce((s, k) => s + keyLen(k), 0) / codes.size;
  return { weighted: keys / uses, equal };
}

export function oracleData(
  codes: Map<Sinogram, string>,
  freq: Map<Sinogram, number>,
  title: string,
): OracleData {
  const byLength = charsByLength(codes, freq);
  const lengths = [...byLength.keys()];
  const past = lengths.filter(n => n > GOAL);
  const { weighted, equal } = averageKeys(codes, freq);
  const rows = (cs: Sinogram[]): KeyEntry[] => cs.map(c => [c, codes.get(c)!]);
  return {
    title,
    stats: {
      weighted,
      equal,
      chars: codes.size,
    },
    chart: buildSvg(codes, freq, title),
    usageCharts: keyUsageCharts(codes, freq),
    byLength: Object.fromEntries([...byLength].map(([n, cs]) => [String(n), rows(cs)])),
    start: past.length ? Math.min(...past) : Math.max(...lengths),
    decompositions: Object.fromEntries(decompositions(codes)),
    shapes: Object.fromEntries(keyShapes()),
    caps: keyCaps(),
    frequencies: Object.fromEntries([...codes.keys()].filter(c => freq.get(c)).map(c => [c, freq.get(c)!])),
  };
}

function buildGraph(dictPath = SMOL_DICT, outPath = GRAPH, ignore = ""): string {
  let codes = shortestCodes(dictPath);
  let title = "Keystrokes needed per character";
  if (ignore) {
    codes = new Map([...codes].map(([c, k]) => [c, chars(k).filter(ch => !ignore.includes(ch)).join("")]));
    title += ` (without ${[...ignore].join("/")})`;
  }
  mkdirSync(dirname(outPath), { recursive: true });
  writeFileSync(outPath, JSON.stringify(oracleData(codes, charCounts(), title)));
  return outPath;
}

function buildCheatsheet(): string {
  const data: CheatsheetData = cheatsheetData(
    keyCaps(),
    shortestCodes(FULL_DICT),
    Object.fromEntries(keyShapes()),
  );
  writeFileSync(CHEATSHEET, JSON.stringify(data));
  return CHEATSHEET;
}

function buildComponents(componentDb: ComponentDb): string {
  writeComponentDb(componentDb);
  const data: ComponentsData = { cards: componentCards(componentDb.stats) };
  writeFileSync(COMPONENTS, JSON.stringify(data));
  return COMPONENTS;
}

export function buildGraphs(dictPath = SMOL_DICT): string[] {
  mkdirSync(dirname(CHEATSHEET), { recursive: true });
  const componentDb = buildComponentDb({
    fullKeys: shortestCodes(FULL_DICT),
    typedKeys: shortestCodes(SMOL_DICT),
  });
  return [
    buildGraph(dictPath, GRAPH),
    buildGraph(dictPath, GRAPH_BARE, MODIFIERS),
    buildCheatsheet(),
    buildComponents(componentDb),
    COMPONENT_DB,
    COMPONENT_CHARS,
  ];
}

if (isMain(import.meta)) {
  console.log(buildGraphs(...(process.argv[2] ? [resolve(process.argv[2])] : [])).join("\n"));
}
