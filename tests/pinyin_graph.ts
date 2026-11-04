#!/usr/bin/env -S npx tsx
/** Table + isometric bar chart of how many chars have each pinyin reading.
Run with: npm run cjk:pinyin */
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { loadSinograms } from "../src/cjk/src/sinograms.ts";
import { cmp, fixed, grouped, htmlEscape, isMain } from "../src/cjk/src/text.ts";
import type { Pinyin, Sinogram } from "../src/cjk/src/types/types.tsx";
import { ROOT } from "./graph.ts";

const CHAR_DB = join(ROOT, "data/char_db.csv");
const GRAPH = join(ROOT, "src/web/public/oracle/pinyin.html");

const INITIALS = ["", "b", "p", "m", "f", "d", "t", "n", "l", "g", "k", "h",
                  "j", "q", "x", "zh", "ch", "sh", "r", "z", "c", "s"];
const FINALS = ["a", "o", "e", "er", "ai", "ei", "ao", "ou", "an", "en", "ang", "eng", "ong",
                "i", "ia", "io", "iao", "ie", "iou", "ian", "in", "iang", "ing", "iong",
                "u", "ua", "uo", "uai", "uei", "uan", "uen", "uang", "ueng",
                "ü", "üe", "üan", "ün"];
const TONES = [1, 2, 3, 4, 5];
const TONE_NAMES: Record<number, string> = { 1: "tone 1", 2: "tone 2", 3: "tone 3", 4: "tone 4", 5: "neutral" };

// y/w spellings for zero-initial syllables, mapped to their underlying final.
const ZERO_INITIAL = new Map([["yi", "i"], ["yin", "in"], ["ying", "ing"], ["wu", "u"], ["yu", "ü"], ["yue", "üe"],
  ["yuan", "üan"], ["yun", "ün"], ["you", "iou"], ["wei", "uei"], ["wen", "uen"], ["weng", "ueng"]]);
const CONTRACTED = new Map([["iu", "iou"], ["ui", "uei"], ["un", "uen"]]);
const BY_LENGTH = [...INITIALS].sort((a, b) => b.length - a.length);
const invert = (m: Map<string, string>) => new Map([...m].map(([k, v]) => [v, k]));

type Reading = [initial: string, final: string, tone: number];
type Tones = Map<number, Sinogram[]>;
type Cells = Map<string, Tones>;  // keyed by cellKey(initial, final)
const cellKey = (initial: string, final: string) => `${initial}|${final}`;

/** 'zhong4' -> ['zh', 'ong', 4]. No tone digit means neutral. null if unparseable. */
function parseReading(reading: Pinyin): Reading | null {
  const m = reading.toLowerCase().replaceAll("u:", "ü").replaceAll("v", "ü").match(/^([a-zü]+)([1-5]?)$/);
  if (!m) return null;
  const syllable = m[1], tone = parseInt(m[2] || "5", 10);
  const initial = BY_LENGTH.find(i => syllable.startsWith(i) && syllable.length > i.length)!;
  let final = syllable.slice(initial.length);
  if (!initial) {
    final = ZERO_INITIAL.get(final) || final.replace(/^w/, "u").replace(/^y/, "i");
  } else {
    if (["j", "q", "x"].includes(initial) || (["n", "l"].includes(initial) && final === "ue")) {
      final = final.replace(/^u/, "ü");
    }
    final = CONTRACTED.get(final) ?? final;
  }
  return FINALS.includes(final) ? [initial, final, tone] : null;
}

/** Return [cells, unparseable readings]. */
function countReadings(charDb = CHAR_DB): [Cells, Pinyin[]] {
  const cells: Cells = new Map();
  const bad: Pinyin[] = [];
  for (const sinogram of loadSinograms(charDb)) {
    const seen = new Set<string>();
    for (const reading of sinogram.pinyin) {
      const parsed = parseReading(reading);
      if (parsed === null) {
        bad.push(reading);
      } else if (!seen.has(parsed.join("|"))) {
        seen.add(parsed.join("|"));
        const [initial, final, tone] = parsed;
        const key = cellKey(initial, final);
        if (!cells.has(key)) cells.set(key, new Map());
        const tones = cells.get(key)!;
        if (!tones.has(tone)) tones.set(tone, []);
        tones.get(tone)!.push(sinogram.output);
      }
    }
  }
  return [cells, bad];
}

/** Spell an initial + final the way pinyin writes it, e.g. ('', 'iou') -> 'you'. */
function syllable(initial: string, final: string): string {
  if (!initial) {
    const spelled = invert(ZERO_INITIAL).get(final);
    return spelled || (final.startsWith("i") ? "y" + final.slice(1)
      : final.startsWith("u") ? "w" + final.slice(1) : final);
  }
  if (["j", "q", "x"].includes(initial)) final = final.replaceAll("ü", "u");
  return initial + (invert(CONTRACTED).get(final) ?? final);
}

const totalOf = (tones: Tones) => [...tones.values()].reduce((s, cs) => s + cs.length, 0);

function tooltip(initial: string, final: string, tones: Tones): string {
  const out = [`${syllable(initial, final)}: ${grouped(totalOf(tones))} chars`];
  for (const t of TONES) {
    const cs = tones.get(t);
    if (cs?.length) out.push(`${TONE_NAMES[t]}: ${grouped(cs.length)}  ${cs.slice(0, 12).join("")}`);
  }
  return htmlEscape(out.join("\n"));
}

function buildChart(cells: Cells): string {
  const s = 15;                      // cell edge
  const c = s * Math.cos(30 * (Math.PI / 180)), d = s / 2;
  const maxTotal = Math.max(...[...cells.values()].map(totalOf));
  const zScale = 240 / maxTotal;
  const ni = INITIALS.length, nj = FINALS.length;
  const ox = nj * c + 70;
  // Leave just enough headroom above the tallest bar's top (plus its label).
  let oy = -Infinity;
  for (let i = 0; i < ni; i++) {
    for (let j = 0; j < nj; j++) {
      const tones = cells.get(cellKey(INITIALS[i], FINALS[j]));
      if (tones) oy = Math.max(oy, 40 + totalOf(tones) * zScale - (i + j) * d);
    }
  }
  oy = Math.max(oy, 40);
  const width = ox + ni * c + 90;
  const height = oy + (ni + nj) * d + 50;

  const xy = (i: number, j: number, z = 0): [number, number] => [ox + (i - j) * c, oy + (i + j) * d - z];
  // Points are rounded to 0.1 first, as the label positions are read back from them.
  const at = (i: number, j: number, z = 0) => xy(i, j, z).map(v => parseFloat(fixed(v, 1)));
  const pt = (i: number, j: number, z = 0) => xy(i, j, z).map(v => fixed(v, 1)).join(",");
  const f1 = (v: number) => fixed(v, 1);

  const out = [`<svg viewBox="0 0 ${fixed(width, 0)} ${fixed(height, 0)}" role="img" ` +
               `aria-label="Isometric bar chart of chars per pinyin initial, final and tone">`];
  // Floor grid.
  for (let i = 0; i <= ni; i++) out.push(`<polyline class="grid" points="${pt(i, 0)} ${pt(i, nj)}"/>`);
  for (let j = 0; j <= nj; j++) out.push(`<polyline class="grid" points="${pt(0, j)} ${pt(ni, j)}"/>`);
  // Axis labels along the two front edges.
  INITIALS.forEach((initial, i) => {
    const [x, y] = at(i + 0.5, nj + 0.4);
    out.push(`<text class="lab" x="${f1(x - 2)}" y="${f1(y + 10)}" text-anchor="end">${initial || "Ø"}</text>`);
  });
  FINALS.forEach((final, j) => {
    const [x, y] = at(ni + 0.4, j + 0.5);
    out.push(`<text class="lab" x="${f1(x + 2)}" y="${f1(y + 10)}">${final}</text>`);
  });
  let [x, y] = at(ni / 2, nj + 2.2);
  out.push(`<text class="axis" x="${f1(x - 20)}" y="${f1(y + 18)}" text-anchor="end">initial</text>`);
  [x, y] = at(ni + 2.4, nj / 2);
  out.push(`<text class="axis" x="${f1(x + 20)}" y="${f1(y + 18)}">final</text>`);

  // Bars, back to front so nearer prisms paint over farther ones.
  const g = 0.14;
  const order: [number, number][] = [];
  for (let i = 0; i < ni; i++) for (let j = 0; j < nj; j++) order.push([i, j]);
  order.sort((a, b) => a[0] + a[1] - (b[0] + b[1]) || a[0] - b[0]);
  const tops: [number, number, number][] = [];
  for (const [i, j] of order) {
    const tones = cells.get(cellKey(INITIALS[i], FINALS[j]));
    if (!tones?.size) continue;
    const i0 = i + g, i1 = i + 1 - g, j0 = j + g, j1 = j + 1 - g;
    out.push(`<g class="bar"><title>${tooltip(INITIALS[i], FINALS[j], tones)}</title>`);
    let z = 0, last = "";
    for (const t of TONES) {
      const h = (tones.get(t)?.length ?? 0) * zScale;
      if (!h) continue;
      const z0 = z, z1 = z + h;
      const cls = `t${t}`;
      out.push(`<polygon class="${cls} l" points="${pt(i0, j1, z0)} ${pt(i1, j1, z0)} ${pt(i1, j1, z1)} ${pt(i0, j1, z1)}"/>`);
      out.push(`<polygon class="${cls} r" points="${pt(i1, j0, z0)} ${pt(i1, j1, z0)} ${pt(i1, j1, z1)} ${pt(i1, j0, z1)}"/>`);
      z = z1;
      last = cls;
    }
    out.push(`<polygon class="${last}" points="${pt(i0, j0, z)} ${pt(i1, j0, z)} ${pt(i1, j1, z)} ${pt(i0, j1, z)}"/>`);
    out.push("</g>");
    tops.push([z, i, j]);
  }

  // Direct-label the tallest few bars, skipping any that would collide.
  const placed: [number, number][] = [];
  tops.sort((a, b) => b[0] - a[0] || b[1] - a[1] || b[2] - a[2]);
  for (const [z, i, j] of tops.slice(0, 6)) {
    const [x, y] = at(i + 0.5, j + 0.5, z);
    if (placed.some(([px, py]) => Math.abs(x - px) < 60 && Math.abs(y - py) < 16)) continue;
    placed.push([x, y]);
    const total = totalOf(cells.get(cellKey(INITIALS[i], FINALS[j]))!);
    out.push(`<text class="peak" x="${f1(x)}" y="${f1(y - 8)}" text-anchor="middle">` +
             `${syllable(INITIALS[i], FINALS[j])} ${total}</text>`);
  }
  out.push("</svg>");
  return out.join("\n");
}

function buildTable(cells: Cells): string {
  const head = INITIALS.map(i => `<th>${i || "Ø"}</th>`).join("");
  const rows = FINALS.map(final => {
    const tds = INITIALS.map(initial => {
      const tones = cells.get(cellKey(initial, final));
      if (!tones?.size) return "<td></td>";
      return `<td title="${tooltip(initial, final, tones)}">` +
             `<span class="syl">${syllable(initial, final)}</span>${totalOf(tones)}</td>`;
    });
    return `<tr><th>${final}</th>${tds.join("")}</tr>`;
  });
  return `<table><thead><tr><th></th>${head}</tr></thead><tbody>${rows.join("")}</tbody></table>`;
}

const LIGHT = { "--surface": "#fcfcfb", "--text-1": "#0b0b0b", "--text-2": "#52514e", "--text-3": "#8a8984",
  "--grid": "#e4e3df", "--t1": "#2a78d6", "--t2": "#eb6834", "--t3": "#1baf7a",
  "--t4": "#eda100", "--t5": "#e87ba4" };
const DARK = { "--surface": "#1a1a19", "--text-1": "#ffffff", "--text-2": "#c3c2b7", "--text-3": "#8f8e86",
  "--grid": "#383835", "--t1": "#3987e5", "--t2": "#d95926", "--t3": "#199e70",
  "--t4": "#c98500", "--t5": "#d55181" };

function buildHtml(cells: Cells, bad: Pinyin[]): string {
  const toneTotals = new Map(TONES.map(t => [t, [...cells.values()].reduce((s, v) => s + (v.get(t)?.length ?? 0), 0)]));
  const readings = [...toneTotals.values()].reduce((s, n) => s + n, 0);
  const legend = TONES.map(t => `<span class="key"><i style="background:var(--t${t})"></i>${TONE_NAMES[t]} ` +
                                `<b>${grouped(toneTotals.get(t)!)}</b></span>`).join("");
  const cssVars = (v: Record<string, string>) => Object.entries(v).map(([k, val]) => `${k}:${val}`).join(";");
  const badList = [...new Set(bad)].sort(cmp).join(", ");
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Pinyin Distribution</title>
<style>
:root{color-scheme:light;${cssVars(LIGHT)}}
@media (prefers-color-scheme: dark){:root:not([data-theme="light"]){color-scheme:dark;${cssVars(DARK)}}}
:root[data-theme="dark"]{color-scheme:dark;${cssVars(DARK)}}
body{margin:0;padding:24px 16px;background:var(--surface);color:var(--text-1);font:14px system-ui,sans-serif}
main{max-width:1200px;margin:0 auto}
h1{font-size:20px;margin:0 0 4px} h2{font-size:16px;margin:32px 0 8px}
.sub{color:var(--text-2);margin:0 0 12px}
.legend{display:flex;flex-wrap:wrap;gap:6px 16px;color:var(--text-2);font-size:13px}
.key i{display:inline-block;width:10px;height:10px;border-radius:2px;margin-right:6px;vertical-align:-1px}
.key b{color:var(--text-1);font-weight:500;font-variant-numeric:tabular-nums}
.chart{overflow-x:auto} svg{display:block;width:100%;min-width:720px;height:auto}
svg .grid{fill:none;stroke:var(--grid);stroke-width:1}
svg .lab{fill:var(--text-2);font-size:10px} svg .axis{fill:var(--text-3);font-size:12px}
svg .peak{fill:var(--text-1);font-size:11px;font-weight:600;paint-order:stroke;stroke:var(--surface);stroke-width:3px}
svg polygon{stroke:var(--surface);stroke-width:.6;stroke-linejoin:round}
${TONES.map(t => `svg .t${t}{fill:var(--t${t})}`).join("")}
svg .l{filter:brightness(.85)} svg .r{filter:brightness(.7)}
svg .bar:hover polygon{filter:brightness(1.15)}
.table{overflow-x:auto}
table{border-collapse:collapse;font-size:11px;font-variant-numeric:tabular-nums}
th,td{border:1px solid var(--grid);padding:2px 4px;text-align:center;min-width:28px}
th{color:var(--text-2);font-weight:500;background:var(--surface);position:sticky;left:0}
thead th{top:0}
td{color:var(--text-1)} td .syl{display:block;color:var(--text-3);font-size:9px}
.bad{color:var(--text-3);font-size:12px}
</style></head><body><main>
<h1>Chars per pinyin reading</h1>
<p class="sub">${grouped(readings)} readings across ${cells.size} initial + final pairs, stacked by tone.
Hover a bar for its counts and example chars.</p>
<div class="legend">${legend}</div>
<div class="chart">${buildChart(cells)}</div>
<h2>Table: initials × finals</h2>
<p class="sub">Chars per syllable, all tones. Hover a cell for the per-tone breakdown.</p>
<div class="table">${buildTable(cells)}</div>
<p class="bad">${bad.length} unparseable readings skipped${bad.length ? ": " + htmlEscape(badList) : ""}</p>
</main></body></html>
`;
}

export function buildGraph(charDb = CHAR_DB, outPath = GRAPH): [string, Pinyin[]] {
  const [cells, bad] = countReadings(charDb);
  mkdirSync(dirname(outPath), { recursive: true });
  writeFileSync(outPath, buildHtml(cells, bad));
  return [outPath, bad];
}

if (isMain(import.meta)) {
  const [path] = buildGraph(...(process.argv.slice(2, 4).map(p => resolve(p)) as [string?, string?]));
  console.log(path);
}
