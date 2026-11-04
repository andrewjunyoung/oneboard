/** Key usage charts for the graph page: how often each key is pressed, with every
char equal and weighted by char frequency, plus a heatmap on the odvorak keyboard. */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { chars, fixed, grouped, xmlEscape } from "../src/cjk/src/text.ts";
import type { Sinogram } from "../src/cjk/src/types/types.tsx";

// The layout the IME is typed on; key positions come from its unshifted and shifted maps.
const KEYLAYOUT = join(import.meta.dirname, "../src/cjk/iso_odvorak.keylayout");

// Mac key codes in physical order on an ANSI keyboard (` left of 1, \ ending the top
// letter row, no extra key by the left shift), with each row's indent in key widths.
const ROWS: [number, number[]][] = [
  [0, [50, 18, 19, 20, 21, 23, 22, 26, 28, 25, 29, 27, 24]],
  [1.5, [12, 13, 14, 15, 17, 16, 32, 34, 31, 35, 33, 30, 42]],
  [1.75, [0, 1, 2, 3, 5, 4, 38, 40, 37, 41, 39]],
  [2.25, [6, 7, 8, 9, 11, 45, 46, 43, 47, 44]],
];

// Sequential blue, light to dark (dataviz palette steps 100-700). Dark mode runs it the
// other way, so near-zero keys recede into the dark surface.
const RAMP = ["#cde2fb", "#9ec5f4", "#6da7ec", "#3987e5", "#256abf", "#184f95", "#0d366b"];

// Where the keyboard really differs from iso_odvorak.keylayout: the top letter row
// starts " , . p, and the bottom one ' q j k.
const CAP_OVERRIDES = new Map<number, [string, string]>([[12, ['"', ""]], [50, ["`", "~"]]]);

interface KeyCap { code: number; base: string; shift: string }
type Usage = Map<string, number>;

const decode = (s: string) => s.replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
  .replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&apos;/g, "'").replace(/&amp;/g, "&");

/** Each key code's unshifted and shifted output, from keyMaps 0 and 1 of the keylayout. */
function keyCaps(): Map<number, KeyCap> {
  const xml = readFileSync(KEYLAYOUT, "utf-8");
  const map = (index: number) => {
    const body = xml.match(new RegExp(`<keyMap index="${index}">([\\s\\S]*?)</keyMap>`))![1];
    return new Map([...body.matchAll(/<key code="(\d+)" (?:output|action)="([^"]*)"/g)].map(m => [Number(m[1]), decode(m[2])]));
  };
  const base = map(0), shift = map(1);
  return new Map(ROWS.flatMap(([, codes]) => codes).map(code => {
    const [b, s] = CAP_OVERRIDES.get(code) ?? [base.get(code) ?? "", shift.get(code) ?? ""];
    return [code, { code, base: b, shift: s }];
  }));
}

/** Keystrokes per typed char, over each char's key: every char counts once, or by its frequency. */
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
  for (const step of [0.5, 1, 2, 2.5, 5, 10, 20]) if (top / step <= 5) return step;
  return 25;
}

/** A bar per key, tallest first, as a share of all keystrokes. */
function barChart(u: Usage, title: string, subtitle: string): string {
  const sum = total(u);
  const rows = [...u].map(([k, n]) => [k, n / sum] as const).sort((a, b) => b[1] - a[1]);
  const width = 720, height = 300, left = 44, right = 8, top = 64, bottom = 36;
  const plotW = width - left - right, plotH = height - top - bottom;
  const maxPct = rows[0][1] * 100, step = niceStep(maxPct), yMax = Math.ceil(maxPct / step) * step;
  const band = plotW / rows.length, barW = Math.max(2, band - 2);
  const y = (p: number) => top + plotH - p / yMax * plotH;
  const out = [
    `<svg viewBox="0 0 ${width} ${height}" role="img" aria-label="${xmlEscape(title)}" font-family="system-ui, sans-serif">`,
    `<text class="t1" x="${left}" y="24" style="font-size:16px;font-weight:600">${xmlEscape(title)}</text>`,
    `<text class="t2" x="${left}" y="44">${xmlEscape(subtitle)}</text>`,
  ];
  for (let p = 0; p <= yMax + 1e-9; p += step) {
    out.push(`<line class="grid" x1="${left}" x2="${width - right}" y1="${fixed(y(p), 1)}" y2="${fixed(y(p), 1)}"/>`,
      `<text class="t2" x="${left - 6}" y="${fixed(y(p) + 4, 1)}" text-anchor="end">${fixed(p, step < 1 ? 1 : 0)}%</text>`);
  }
  rows.forEach(([k, share], i) => {
    const x = left + band * i + (band - barW) / 2, h = Math.max(1, plotH * share * 100 / yMax);
    const r = Math.min(4, barW / 2), yTop = top + plotH - h;
    // Rounded top, square base anchored to the axis.
    const path = `M${fixed(x, 1)},${fixed(top + plotH, 1)}V${fixed(yTop + r, 1)}q0,-${r} ${r},-${r}h${fixed(barW - 2 * r, 1)}` +
      `q${r},0 ${r},${r}V${fixed(top + plotH, 1)}Z`;
    out.push(`<g class="kb"><rect class="hit" x="${fixed(left + band * i, 1)}" y="${top}" width="${fixed(band, 1)}" height="${plotH + bottom}"/>` +
      `<path class="bar" d="${path}"/>` +
      `<text class="kl" x="${fixed(x + barW / 2, 1)}" y="${top + plotH + 16}" text-anchor="middle">${xmlEscape(label(k))}</text>` +
      `<title>${xmlEscape(label(k))}: ${pctText(share)} of keystrokes (${grouped(Math.round(u.get(k)!))})</title></g>`);
  });
  out.push("</svg>");
  return out.join("\n");
}

function hex(c: string): number[] { return [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16)); }
function mix(a: string, b: string, t: number): string {
  return "#" + hex(a).map((v, i) => Math.round(v + (hex(b)[i] - v) * t).toString(16).padStart(2, "0")).join("");
}
/** The ramp colour at t in [0, 1]. */
function rampAt(t: number, ramp = RAMP): string {
  const x = Math.min(1, Math.max(0, t)) * (ramp.length - 1), i = Math.min(ramp.length - 2, Math.floor(x));
  return mix(ramp[i], ramp[i + 1], x - i);
}
const isDark = (c: string) => {
  const [r, g, b] = hex(c).map(v => v / 255).map(v => v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b < 0.25;
};

/** The keyboard, each key filled by its share of keystrokes (base and shifted output together). */
function heatmap(u: Usage, caps: Map<number, KeyCap>, shapes: Map<string, string>, id: string, hidden: boolean): string {
  const sum = total(u);
  // Each output counts on one key: its own key if some key types it unshifted (" has its
  // own key, so it isn't also the shift of '), otherwise the key it's the shift of.
  const bases = new Set([...caps.values()].map(c => c.base));
  const shiftOf = (cap: KeyCap) => cap.shift && cap.shift !== cap.base && !bases.has(cap.shift) ? cap.shift : "";
  const share = (cap: KeyCap) => ((u.get(cap.base) ?? 0) + (shiftOf(cap) ? u.get(shiftOf(cap)) ?? 0 : 0)) / sum;
  const max = Math.max(...[...caps.values()].map(share));
  const unit = 50, gap = 4, width = 14.5 * unit, height = ROWS.length * unit + 40;
  const placed = new Set<string>();
  const out = [`<svg id="${id}" class="kbd"${hidden ? " hidden" : ""} viewBox="0 0 ${width} ${height}" role="img" ` +
    `aria-label="Keystroke heatmap on the odvorak keyboard" font-family="system-ui, sans-serif">`];
  ROWS.forEach(([indent, codes], row) => codes.forEach((code, i) => {
    const cap = caps.get(code)!, s = share(cap), t = max ? s / max : 0;
    const light = s ? rampAt(t) : "var(--empty)", dark = s ? rampAt(t, [...RAMP].reverse()) : "var(--empty)";
    const x = (indent + i) * unit, y = row * unit;
    // Ink follows the fill, not the theme: a light fill keeps dark text in dark mode too.
    const ink = (c: string) => !c.startsWith("#") ? "var(--text-1)" : isDark(c) ? "#ffffff" : "#0b0b0b";
    const used = (k: string) => (u.get(k) ?? 0) > 0;
    placed.add(cap.base);
    if (shiftOf(cap)) placed.add(shiftOf(cap));
    out.push(`<g class="key" style="--fl:${light};--fd:${dark};--il:${ink(light)};--id:${ink(dark)}">` +
      `<rect x="${x + gap / 2}" y="${y + gap / 2}" width="${unit - gap}" height="${unit - gap}" rx="6"/>` +
      // The letter top left (in capitals, as printed on keycaps), the shape it types top
      // right, a used shifted output bottom left.
      `<text class="kb1" x="${x + 8}" y="${y + 20}">${xmlEscape(label(cap.base).toUpperCase())}</text>` +
      (shapes.get(cap.base) ? `<text class="kbs${[...shapes.get(cap.base)!].length > 1 ? " kbs2" : ""}" x="${x + unit - 8}" y="${y + 22}" text-anchor="end">${xmlEscape(shapes.get(cap.base)!)}</text>` : "") +
      (shiftOf(cap) && shiftOf(cap) !== cap.base.toUpperCase() && used(shiftOf(cap))
        ? `<text class="kb2" x="${x + 8}" y="${y + unit - 8}">${xmlEscape(shiftOf(cap))}${shapes.get(shiftOf(cap)) ? " " + xmlEscape(shapes.get(shiftOf(cap))!) : ""}</text>` : "") +
      `<title>${xmlEscape(label(cap.base))}${shapes.get(cap.base) ? ` ${xmlEscape(shapes.get(cap.base)!)}` : ""}` +
      `${shiftOf(cap) && used(shiftOf(cap)) ? ` (shift: ${xmlEscape(shiftOf(cap))})` : ""}: ${pctText(s)} of keystrokes</title></g>`);
  }));
  // Legend: the ramp from 0 to the busiest key's share.
  const ly = ROWS.length * unit + 14, lw = 200;
  out.push(`<defs><linearGradient id="${id}-g">` +
    RAMP.map((c, i) => `<stop offset="${i / (RAMP.length - 1)}" style="stop-color:var(--s${i})"/>`).join("") + "</linearGradient></defs>",
    `<text class="t2" x="0" y="${ly + 11}">0%</text>`,
    `<rect x="24" y="${ly}" width="${lw}" height="14" rx="3" fill="url(#${id}-g)"/>`,
    `<text class="t2" x="${24 + lw + 6}" y="${ly + 11}">${pctText(max)} of keystrokes</text>`, "</svg>");
  // Keys typed with something other than shift (option, a dead key) have no place on the map.
  const missing = [...u].filter(([k]) => !placed.has(k)).sort((a, b) => b[1] - a[1]);
  if (missing.length) {
    out.push(`<p class="note" id="${id}-note"${hidden ? " hidden" : ""}>Not on the map (not a plain or shifted key): ` +
      missing.map(([k, n]) => `${xmlEscape(label(k))} ${pctText(n / sum)}`).join(", ") + "</p>");
  }
  return out.join("\n");
}

const STYLE = `<style>
.usage svg{display:block;width:100%;height:auto;margin:8px 0 16px} .usage svg[hidden]{display:none}
.usage .note{color:var(--text-2);font-size:12px;margin:-8px 0 16px}
.usage .t1{fill:var(--text-1)} .usage .t2{fill:var(--text-2);font-size:12px}
.usage .grid{stroke:var(--grid);stroke-width:1}
.usage .bar{fill:var(--series)} .usage .hit{fill:transparent}
.usage .kb:hover .hit{fill:var(--grid)}
.usage .kl{fill:var(--text-2);font:11px ui-monospace,monospace}
.usage .kbd{--empty:#f0efec;${RAMP.map((c, i) => `--s${i}:${c}`).join(";")}}
.usage .key rect{fill:var(--fl);stroke:var(--grid)} .usage .key text{fill:var(--il)}
.usage .key:hover rect{stroke:var(--text-1);stroke-width:2}
.usage .kb1{font:15px ui-monospace,monospace} .usage .kb2{font:11px ui-monospace,monospace;opacity:.8}
.usage .kbs{font:18px system-ui,sans-serif} .usage .kbs2{font-size:12px}
.usage .seg{display:inline-flex;border:1px solid var(--grid);border-radius:8px;overflow:hidden;margin:0 0 4px}
.usage .seg button{font:13px system-ui,sans-serif;padding:6px 12px;border:0;background:transparent;color:var(--text-2);cursor:pointer}
.usage .seg button[aria-pressed=true]{background:var(--grid);color:var(--text-1)}
@media (prefers-color-scheme: dark){
  .usage .kbd{--empty:#2a2a28;${[...RAMP].reverse().map((c, i) => `--s${i}:${c}`).join(";")}}
  .usage .key rect{fill:var(--fd)} .usage .key text{fill:var(--id)}
}
</style>`;

const SCRIPT = `<script>
for (const seg of document.querySelectorAll(".usage .seg")) seg.addEventListener("click", ev => {
  const b = ev.target.closest("button"); if (!b) return;
  for (const o of seg.querySelectorAll("button")) {
    o.setAttribute("aria-pressed", String(o === b));
    // toggleAttribute, not .hidden: the heatmaps are SVG elements, which have no hidden property.
    document.getElementById(o.dataset.show).toggleAttribute("hidden", o !== b);
    document.getElementById(o.dataset.show + "-note")?.toggleAttribute("hidden", o !== b);
  }
});
</script>`;

/** The key usage section: two bar charts and the keyboard heatmap. */
export function keyUsageSection(codes: Map<Sinogram, string>, freq: Map<Sinogram, number>, shapes = new Map<string, string>()): string {
  const equal = usage(codes, () => 1);
  const weighted = usage(codes, c => freq.get(c) ?? 0);
  const ranked = [...codes.keys()].filter(c => freq.get(c)).length;
  const caps = keyCaps();
  return [
    STYLE, `<section class="usage">`, `<h2>Key usage</h2>`,
    barChart(equal, "Share of keystrokes per key, every char equal",
      `${grouped(codes.size)} chars, each typed once with its shortest key`),
    barChart(weighted, "Share of keystrokes per key, weighted by char frequency",
      `${grouped(ranked)} chars with a corpus count, each typed as often as it's used`),
    `<h2>Keyboard heatmap <span>odvorak: each key's letter, and top right the shape it types</span></h2>`,
    `<div class="seg" role="group" aria-label="Heatmap measure">` +
    `<button type="button" aria-pressed="true" data-show="heat-w">Weighted by frequency</button>` +
    `<button type="button" aria-pressed="false" data-show="heat-e">Every char equal</button></div>`,
    heatmap(weighted, caps, shapes, "heat-w", false), heatmap(equal, caps, shapes, "heat-e", true),
    `</section>`, SCRIPT,
  ].join("\n");
}
