import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { chars, fixed, grouped, xmlEscape } from "../src/cjk/text.ts";
import type { Sinogram } from "../src/cjk/types/types.tsx";
import { LAYOUT_KEYS } from "../src/web/src/components/keyboard/layout.ts";
import type { KeyCap } from "../src/web/src/components/oracle/oracleData.ts";

const KEYLAYOUT = join(dirname(fileURLToPath(import.meta.url)), "../iso_odvorak.keylayout");

const BASE_MAP = 4;
const SHIFT_MAP = 1;

type Usage = Map<string, number>;

const decode = (s: string) => s.replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
  .replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&apos;/g, "'").replace(/&amp;/g, "&");

function actionOutputs(xml: string): Map<string, string> {
  const actions = [...xml.matchAll(/<action id="([^"]*)">([\s\S]*?)<\/action>/g)];
  return new Map(actions.flatMap(([, id, body]) => {
    const output = body.match(/<when state="none" output="([^"]*)"/)?.[1];
    return output === undefined ? [] : [[decode(id), decode(output)]];
  }));
}

export function keyCaps(): Record<string, KeyCap> {
  const xml = readFileSync(KEYLAYOUT, "utf-8");
  const outputs = actionOutputs(xml);
  const map = (index: number) => {
    const body = xml.match(new RegExp(`<keyMap index="${index}">([\\s\\S]*?)</keyMap>`))![1];
    const keys = [...body.matchAll(/<key code="(\d+)" (output|action)="([^"]*)"/g)];
    return new Map(keys.map(([, code, kind, value]) => {
      const text = decode(value);
      return [Number(code), kind === "action" ? outputs.get(text) ?? text : text];
    }));
  };
  const base = map(BASE_MAP), shift = map(SHIFT_MAP);
  return Object.fromEntries(LAYOUT_KEYS.map(code => [String(code), {
    base: base.get(code) ?? "",
    shift: shift.get(code) ?? "",
  }]));
}

function usage(codes: Map<Sinogram, string>, weight: (c: Sinogram) => number): Usage {
  const counts: Usage = new Map();
  for (const [c, key] of codes) {
    const w = weight(c);
    if (!w) continue;
    for (const k of chars(key)) counts.set(k, (counts.get(k) ?? 0) + w);
  }
  return counts;
}

const total = (u: Usage) => [...u.values()].reduce((s, n) => s + n, 0);
const pctText = (share: number) => `${fixed(share * 100, share < 0.01 ? 2 : 1)}%`;
const label = (k: string) => k === " " ? "space" : k;

function niceStep(top: number): number {
  for (const step of [0.5, 1, 2, 2.5, 5, 10, 20]) {
    if (top / step <= 5) return step;
  }
  return 25;
}

function barChart(u: Usage, title: string, subtitle: string): string {
  const sum = total(u);
  const rows = [...u].map(([k, n]) => [k, n / sum] as const).sort((a, b) => b[1] - a[1]);
  const width = 720, height = 300, left = 44, right = 8, top = 64, bottom = 36;
  const plotW = width - left - right, plotH = height - top - bottom;
  const maxPct = rows[0][1] * 100, step = niceStep(maxPct), yMax = Math.ceil(maxPct / step) * step;
  const band = plotW / rows.length, barW = Math.max(2, band - 2);
  const y = (p: number) => top + plotH - p / yMax * plotH;
  const out = [
    `<svg viewBox="0 0 ${width} ${height}" role="img" aria-label="${xmlEscape(title)}" ` +
    `font-family="system-ui, sans-serif">`,
    `<text class="t1" x="${left}" y="24" style="font-size:16px;font-weight:600">${xmlEscape(title)}</text>`,
    `<text class="t2" x="${left}" y="44">${xmlEscape(subtitle)}</text>`,
  ];
  for (let p = 0; p <= yMax + 1e-9; p += step) {
    out.push(`<line class="grid" x1="${left}" x2="${width - right}" y1="${fixed(y(p), 1)}" y2="${fixed(y(p), 1)}"/>`,
      `<text class="t2" x="${left - 6}" y="${fixed(y(p) + 4, 1)}" text-anchor="end">` +
      `${fixed(p, step < 1 ? 1 : 0)}%</text>`);
  }
  rows.forEach(([k, share], i) => {
    const x = left + band * i + (band - barW) / 2, h = Math.max(1, plotH * share * 100 / yMax);
    const r = Math.min(4, barW / 2), yTop = top + plotH - h;
    const path = `M${fixed(x, 1)},${fixed(top + plotH, 1)}V${fixed(yTop + r, 1)}` +
      `q0,-${r} ${r},-${r}h${fixed(barW - 2 * r, 1)}` +
      `q${r},0 ${r},${r}V${fixed(top + plotH, 1)}Z`;
    out.push(`<g class="kb"><rect class="hit" x="${fixed(left + band * i, 1)}" y="${top}" ` +
      `width="${fixed(band, 1)}" height="${plotH + bottom}"/>` +
      `<path class="bar" d="${path}"/>` +
      `<text class="kl" x="${fixed(x + barW / 2, 1)}" y="${top + plotH + 16}" text-anchor="middle">` +
      `${xmlEscape(label(k))}</text>` +
      `<title>${xmlEscape(label(k))}: ${pctText(share)} of keystrokes (${grouped(Math.round(u.get(k)!))})</title></g>`);
  });
  out.push("</svg>");
  return out.join("\n");
}

export function keyUsageCharts(codes: Map<Sinogram, string>, freq: Map<Sinogram, number>): string[] {
  const ranked = [...codes.keys()].filter(c => freq.get(c)).length;
  return [
    barChart(usage(codes, () => 1), "Share of keystrokes per key, every char equal",
      `${grouped(codes.size)} chars, each typed once with its shortest key`),
    barChart(usage(codes, c => freq.get(c) ?? 0), "Share of keystrokes per key, weighted by char frequency",
      `${grouped(ranked)} chars with a corpus count, each typed as often as it's used`),
  ];
}
