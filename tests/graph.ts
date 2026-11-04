#!/usr/bin/env -S npx tsx
/** Graph how many keystrokes each char needs, as HTML pages where clicking a bar
lists every char at that length. Run with: npm run cjk:graph */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { basename, dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { readCsv } from "../src/cjk/src/csv.ts";
import { chars, cmp, cpLen, fixed, grouped, isMain, lines, pct, xmlEscape } from "../src/cjk/src/text.ts";
import type { Sinogram } from "../src/cjk/src/types/types.tsx";
import { keyUsageSection } from "./key_usage.ts";
import { cheatsheetPage } from "./learn.ts";
import { comparisonPage } from "./comparison.ts";
import { keyShapes } from "../src/cjk/index.ts";
import { isIdc } from "../src/cjk/src/sinograms.ts";
import { ALL, LookalikeObject } from "../src/cjk/src/components.ts";

export const ROOT = resolve(fileURLToPath(import.meta.url), "../..");
export const SMOL_DICT = join(ROOT, "outputs/dicts/smol_dict.txt");
const CHAR_DB = join(ROOT, "data/char_db.csv");
const GRAPH = join(ROOT, "src/web/public/oracle/keystrokes.html");
const GRAPH_BARE = join(ROOT, "src/web/public/oracle/keystrokes_no_XYST.html");
const CHEATSHEET = join(ROOT, "src/web/public/oracle/cheatsheet.html");
const COMPARISON = join(ROOT, "src/web/public/oracle/comparison.html");

// The pages, as nav tabs. They're static pages of the website, served from /oracle/ (src/web/public/oracle/),
// so paths are relative and the pages link to each other; the first tab goes back to the site.
const PAGES: [file: string, label: string][] = [["keystrokes.html", "Stats"], ["cheatsheet.html", "Cheatsheet"], ["comparison.html", "Comparison"]];

/** The nav bar shared by every page, with `active` (a file name) marked as current. */
export function nav(active: string): string {
  return `<style>
nav.tabs{display:flex;gap:4px;margin:0 0 20px;border-bottom:1px solid var(--grid)}
nav.tabs a{padding:8px 12px;color:var(--text-2);text-decoration:none;border-bottom:2px solid transparent;margin-bottom:-1px}
nav.tabs a:hover{color:var(--text-1)}
nav.tabs a[aria-current=page]{color:var(--text-1);border-bottom-color:var(--series);font-weight:600}
</style><nav class="tabs" aria-label="Pages"><a href="/">← Oneboard</a>` +
    PAGES.map(([file, label]) => `<a href="${file}"${file === active ? ' aria-current="page"' : ""}>${label}</a>`).join("") + "</nav>";
}
const MODIFIERS = "'YST";  // left out of the second graph
const GOAL = 5;  // README: each character takes at most 5 keystrokes
const KEYS = 46;  // input keys available
const CAPPED_LENGTHS = [1, 2, 3];  // key lengths marked with their physical maximum
const SAMPLES = 10;  // sample chars shown on every bar past the goal

/** Fewest keystrokes that could give every char its own key: first n with keys**n > nChars. */
export function logicalLimit(nChars: number, keys = KEYS): number {
  let n = 1;
  while (keys ** n <= nChars) n++;
  return n;
}

/** A key's length in keystrokes. A final T (traditional marker) isn't counted. */
export const keyLen = (key: string): number => cpLen(key.replace(/T$/, ""));

/** Map each char to its shortest key. */
export function shortestCodes(dictPath = SMOL_DICT): Map<Sinogram, string> {
  const codes = new Map<Sinogram, string>();
  for (const line of lines(readFileSync(dictPath, "utf-8"))) {
    const parts = line.split("\t");
    if (parts.length >= 2) {
      const [key, char] = parts;
      if (!codes.has(char) || keyLen(key) < keyLen(codes.get(char)!)) codes.set(char, key);
    }
  }
  return codes;
}

/** Map each char to the length of its shortest key. */
export function shortestKeys(dictPath = SMOL_DICT): Map<Sinogram, number> {
  return new Map([...shortestCodes(dictPath)].map(([c, k]) => [c, keyLen(k)]));
}

/**
 * Each encoded object's Latin lookalike (src/components.ts), by sinogram. Radicals have
 * none. A sinogram listed twice keeps its first lookalike.
 */
export function latinLookalikes(): Map<Sinogram, string> {
  const lookalikes = new Map<Sinogram, string>();
  for (const o of ALL) {
    if (o instanceof LookalikeObject && !lookalikes.has(o.sinogram)) lookalikes.set(o.sinogram, o.latinLookalike);
  }
  return lookalikes;
}

/**
 * Each char's decomposition (char_db's composition column), with every part written as
 * its Latin lookalike where it has one, without the layout chars: 擂 (⿰扌⿱⻗田) is J_ 4D| 6.
 */
export function decompositions(codes: Map<Sinogram, string>, charDb = CHAR_DB): Map<Sinogram, string> {
  const lookalikes = latinLookalikes();
  const out = new Map<Sinogram, string>();
  for (const row of readCsv(charDb).rows) {
    if (!codes.has(row.character)) continue;
    if (row.composition) out.set(row.character, chars(row.composition).filter(c => !isIdc(c)).map(c => lookalikes.get(c) ?? c).join(" "));
    else if (lookalikes.has(row.character)) out.set(row.character, lookalikes.get(row.character)!);  // A component itself (口 O)
  }
  return out;
}

/** Corpus count per char, used only to pick recognisable sample chars. */
function charCounts(charDb = CHAR_DB): Map<Sinogram, number> {
  return new Map(readCsv(charDb).rows.filter(r => r.count).map(r => [r.character, parseFloat(r.count)]));
}

/** If typing stopped after `cap` keys: every cap-key prefix with a longer key
under it, mapped to all its chars (the leaves you'd have to choose between). */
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

/** Map key length to its chars, most common first. */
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

function buildSvg(codes: Map<Sinogram, string>, freq?: Map<Sinogram, number>, title = "Keystrokes needed per character"): string {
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
  const yMax = Math.ceil(Math.trunc(maxCount * 1.1) / step) * step;  // headroom for the marker labels
  const band = plotW / lengths.length;
  const barW = Math.min(24, band - 2);

  const y = (v: number) => top + plotH - v / yMax * plotH;
  const f1 = (v: number) => fixed(v, 1);

  const out = [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" ` +
    `width="${width}" height="${height}" font-family="system-ui, sans-serif" role="img" ` +
    `aria-label="${xmlEscape(title)}">`,
    "<style>",
    "svg{--surface:#fcfcfb;--text-1:#0b0b0b;--text-2:#52514e;--grid:#e4e3df;--series:#2a78d6;}",
    "@media (prefers-color-scheme: dark){svg{--surface:#1a1a19;--text-1:#ffffff;" +
    "--text-2:#c3c2b7;--grid:#383835;--series:#3987e5;}}",
    ".bg{fill:var(--surface)} .t1{fill:var(--text-1)} .t2{fill:var(--text-2)}",
    ".grid{stroke:var(--grid);stroke-width:1} .bar{fill:var(--series);pointer-events:none}",
    ".col{fill:transparent;cursor:pointer} .col:hover,.col.on{fill:var(--grid)}",
    ".sample{fill:var(--text-1);font-variant-numeric:normal} .hit{fill:transparent}",
    ".cap{pointer-events:none;stroke:var(--text-1);stroke-width:1.5;stroke-dasharray:4 3} .capt{pointer-events:none}",
    ".tip{display:none;pointer-events:none} .s:hover .tip{display:inline} .s:hover .sample{fill:var(--series)}",
    ".tip rect{fill:var(--text-1)} .tip text{fill:var(--surface);font-family:ui-monospace,monospace}",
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
      // Clickable column behind everything; the page lists its chars.
      cols.push(`<rect class="col" data-len="${length}" x="${f1(left + band * i)}" y="${top - 8}" ` +
                `width="${f1(band)}" height="${plotH + 8}"><title>${length} keys: ${grouped(n)} chars ` +
                `- click to list them</title></rect>`);
      const h = base - y(n);
      const rr = Math.min(r, h, barW / 2);
      // Rounded data end, square at the baseline.
      const d = `M${f1(x0)},${base} V${f1(base - h + rr)} Q${f1(x0)},${f1(base - h)} ${f1(x0 + rr)},${f1(base - h)} ` +
                `H${f1(x0 + barW - rr)} Q${f1(x0 + barW)},${f1(base - h)} ${f1(x0 + barW)},${f1(base - h + rr)} ` +
                `V${base} Z`;
      const examples = byLength.get(length)!.slice(0, SAMPLES);
      out.push(`<path class="bar" d="${d}"/>`);
      // Sample chars stacked above the count on the longest-key bars;
      // hovering one shows its key in a box to the left.
      if (sampled.has(length)) {
        chars(examples.join("")).reverse().forEach((c, k) => {
          const ty = base - h - 24 - 14 * k;
          const label = xmlEscape(`${c} ${codes.get(c)}`);
          const tipW = 30 + 7 * cpLen(codes.get(c)!);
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

  // Only KEYS^n keys exist of length n. The limit soon leaves the y axis, so
  // those are labelled at the top of the plot rather than drawn to scale.
  for (const length of CAPPED_LENGTHS) {
    const cap = KEYS ** length, x0 = left + band * (length - 1), cx = x0 + band / 2;
    const n = counts.get(length) ?? 0;
    if (cap > yMax) {
      out.push(`<text class="t1 capt" x="${f1(x0 + band - 4)}" y="${top}" text-anchor="end">` +
               `max ${grouped(cap)} ↑</text>`);
      continue;
    }
    out.push(`<line class="cap" x1="${f1(cx - barW / 2 - 3)}" x2="${f1(cx + barW / 2 + 3)}" y1="${f1(y(cap))}" y2="${f1(y(cap))}"/>`);
    const clearOfCount = y(n) - 20;  // The bar's own count sits just above the bar
    out.push(`<text class="t1 capt" x="${f1(cx + barW / 2 + 3)}" y="${f1(Math.min(y(cap) - 5, clearOfCount))}" text-anchor="end">` +
             `max ${grouped(cap)}</text>`);
  }

  out.push(`<text class="t2" x="${f1(left + plotW / 2)}" y="${height - 8}" text-anchor="middle">` +
           "keystrokes</text>");
  out.push("</svg>");
  const bg = out.findIndex(line => line.startsWith('<rect class="bg"'));
  out.splice(bg + 1, 0, ...cols);
  return out.join("\n");
}

const PAGE = String.raw`<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Keystroke Distribution</title>
<style>
:root{color-scheme:light;--page:#fcfcfb;--text-1:#0b0b0b;--text-2:#52514e;--grid:#e4e3df;--series:#2a78d6}
@media (prefers-color-scheme: dark){:root{color-scheme:dark;--page:#1a1a19;--text-1:#ffffff;--text-2:#c3c2b7;--grid:#383835;--series:#3987e5}}
body{margin:0;padding:24px 16px;background:var(--page);color:var(--text-1);font:14px system-ui,sans-serif}
main{max-width:720px;margin:0 auto}
svg{display:block;width:100%;height:auto}
h2{font-size:15px;margin:16px 0 8px}
h2 span{color:var(--text-2);font-weight:400}
#list{max-height:360px;overflow-y:auto;border:1px solid var(--grid);border-radius:8px;padding:8px;
  display:grid;grid-template-columns:repeat(auto-fill,minmax(88px,1fr));gap:4px}
.cell{display:flex;align-items:baseline;gap:6px;padding:3px 6px;border-radius:4px}
.cell:hover{background:var(--grid)}
.cell b{font-size:18px;font-weight:400}
.cell code{color:var(--text-2);font:12px ui-monospace,monospace;overflow-wrap:anywhere}
.hint{color:var(--text-2);margin:0 0 8px}
#treewrap{position:relative;width:100%;aspect-ratio:1}
#tree{display:block;width:100%;height:100%;cursor:pointer}
#tip{position:absolute;pointer-events:none;display:none;max-width:280px;background:var(--text-1);color:var(--page);
  font:12px ui-monospace,monospace;padding:6px 8px;border-radius:6px;white-space:pre-wrap;z-index:1}
#q{box-sizing:border-box;width:100%;padding:8px 10px;margin-bottom:8px;font:18px system-ui,sans-serif;
  color:var(--text-1);background:transparent;border:1px solid var(--grid);border-radius:8px}
#result{min-height:20px;margin:0 0 8px;font:14px ui-monospace,monospace;overflow-wrap:anywhere}
#decomp{margin:0 0 16px;display:grid;gap:2px}
#decomp div{display:flex;gap:12px;align-items:baseline;font:14px ui-monospace,monospace;overflow-wrap:anywhere}
#decomp b{font:18px system-ui,sans-serif;font-weight:400}
#decomp code{color:var(--text-2);min-width:64px}
#stats{display:flex;flex-wrap:wrap;gap:8px 32px;margin:0 0 16px}
#stats div{display:flex;flex-direction:column}
#stats b{font-size:28px;font-weight:600;font-variant-numeric:tabular-nums}
#stats span{color:var(--text-2);font-size:12px}
</style></head><body><main>
__NAV__
__STATS__
<input id="q" type="text" placeholder="Type or paste chars to get their keys" aria-label="Chars to look up">
<p id="result"></p>
<div id="decomp" aria-label="Decompositions"></div>
__SVG__
<h2 id="head"></h2>
<div id="list"></div>
__USAGE__
<section id="treesec">
<h2>Key tree <span id="crumb"></span></h2>
<p class="hint" id="treehint"></p>
<div id="treewrap"><canvas id="tree"></canvas><div id="tip"></div></div>
</section>
</main>
<script>
const DATA = __DATA__;
const head = document.getElementById("head"), list = document.getElementById("list");
function show(len) {
  const rows = DATA[len] || [];
  head.textContent = len + " keys ";
  const sub = document.createElement("span");
  sub.textContent = "· " + rows.length.toLocaleString() + " chars, most common first";
  head.appendChild(sub);
  list.replaceChildren(...rows.map(([c, k]) => {
    const cell = document.createElement("div"); cell.className = "cell";
    const b = document.createElement("b"); b.textContent = c;
    const code = document.createElement("code"); code.textContent = k;
    cell.append(b, code); return cell;
  }));
  list.scrollTop = 0;
  document.querySelectorAll(".col").forEach(el => el.classList.toggle("on", el.dataset.len === String(len)));
}
document.querySelectorAll(".col").forEach(el => el.addEventListener("click", () => show(el.dataset.len)));
show(__START__);

// Key tree: ring d is the d-th keystroke below the current prefix. Every node
// splits into the same N sectors, one per key, in a fixed order.
function node() { return {kids: new Map(), chars: [], n: 0, sample: []}; }
const TRIE = node();
const RANK = c => /[a-z]/.test(c) ? 0 : /[0-9]/.test(c) ? 1 : /[A-Z]/.test(c) ? 3 : 2;
const entries = Object.keys(DATA).sort((a, b) => a - b).flatMap(n => DATA[n]);
const used = new Set();
for (const [c, k] of entries) {
  if (/[^ -~]/.test(k)) continue;  // keys with raw CJK can't be typed
  let nd = TRIE;
  for (const ch of [""].concat([...k])) {
    if (ch) {
      used.add(ch);
      if (!nd.kids.has(ch)) nd.kids.set(ch, node());
      nd = nd.kids.get(ch);
    }
    nd.n++;
    if (nd.sample.length < 12) nd.sample.push(c);
  }
  nd.chars.push(c);
}
const ALPHA = [...used].sort((a, b) => RANK(a) - RANK(b) || (a < b ? -1 : 1));
const N = ALPHA.length;
document.getElementById("treehint").textContent =
  N + " sectors per ring, one per key (" + ALPHA.join("") + "). Rings go outwards one keystroke at a time. " +
  "Solid = that prefix types the char; faded = most common char further down. Click a sector to zoom in, the centre to go back.";

const cv = document.getElementById("tree"), ctx = cv.getContext("2d"), tip = document.getElementById("tip");
const treeSection = document.getElementById("treesec");
const RINGS = [0.5, 0.3, 0.2];  // share of the radius for each visible ring
let path = [], geo = null;
const current = () => path.reduce((nd, k) => nd.kids.get(k), TRIE);

function resize() {
  if (treeSection.hidden) return;  // A hidden canvas has no size to draw into
  const r = cv.getBoundingClientRect(), d = window.devicePixelRatio || 1;
  cv.width = r.width * d; cv.height = r.height * d;
  ctx.setTransform(d, 0, 0, d, 0, 0);
  draw();
}

function draw() {
  const W = cv.getBoundingClientRect().width, css = getComputedStyle(document.documentElement);
  const col = name => css.getPropertyValue(name).trim();
  const R = W / 2 - 4, r0 = R * 0.14, radii = [r0];
  RINGS.forEach(f => radii.push(radii[radii.length - 1] + (R - r0) * f));
  geo = {cx: W / 2, cy: W / 2, radii, r0};
  ctx.clearRect(0, 0, W, W);
  const root = current(), maxLog = Math.log(1 + root.n);

  function sector(r1, r2, s, e) {
    ctx.beginPath(); ctx.arc(geo.cx, geo.cy, r2, s, e); ctx.arc(geo.cx, geo.cy, r1, e, s, true); ctx.closePath();
  }
  function label(nd, key, depth, s, e, strength) {
    const m = (s + e) / 2, flip = Math.cos(m) < 0, r1 = radii[depth], r2 = radii[depth + 1];
    ctx.save(); ctx.translate(geo.cx, geo.cy); ctx.rotate(flip ? m + Math.PI : m);
    ctx.textBaseline = "middle"; ctx.textAlign = flip ? "right" : "left";
    const dir = flip ? -1 : 1, ink = strength > 0.55 ? "#ffffff" : col("--text-1");
    ctx.fillStyle = ink; ctx.font = "11px ui-monospace, monospace";
    ctx.fillText(key, dir * (r1 + 6), 0);
    const out = nd.chars[0] || nd.sample[0];
    ctx.globalAlpha = nd.chars.length ? 1 : 0.45; ctx.font = "16px system-ui, sans-serif";
    ctx.fillText(out, dir * (r1 + (r2 - r1) * 0.45), 0);
    ctx.restore();
  }
  (function rec(nd, depth, a0, a1) {
    const span = (a1 - a0) / N;
    ALPHA.forEach((k, i) => {
      const child = nd.kids.get(k);
      if (!child) return;
      const s = a0 + i * span, e = s + span, strength = 0.15 + 0.85 * Math.log(1 + child.n) / maxLog;
      ctx.globalAlpha = strength; ctx.fillStyle = col("--series");
      sector(radii[depth], radii[depth + 1], s, e); ctx.fill();
      ctx.globalAlpha = 1; ctx.strokeStyle = col("--page"); ctx.lineWidth = depth ? 0.25 : 1; ctx.stroke();
      if (depth === 0) label(child, k, depth, s, e, strength);
      if (depth < RINGS.length - 1) rec(child, depth + 1, s, e);
    });
  })(root, 0, -Math.PI / 2, 1.5 * Math.PI);

  ctx.beginPath(); ctx.arc(geo.cx, geo.cy, r0 - 2, 0, 2 * Math.PI);
  ctx.fillStyle = col("--page"); ctx.fill(); ctx.strokeStyle = col("--grid"); ctx.stroke();
  ctx.fillStyle = col("--text-1"); ctx.textAlign = "center"; ctx.textBaseline = "middle";
  ctx.font = "15px ui-monospace, monospace"; ctx.fillText(path.join("") || "start", geo.cx, geo.cy - (root.chars.length ? 10 : 0));
  if (root.chars.length) { ctx.font = "20px system-ui, sans-serif"; ctx.fillText(root.chars[0], geo.cx, geo.cy + 14); }
  document.getElementById("crumb").textContent = path.length ? "· " + path.join("") + "…" : "";
}

function hit(ev) {
  const r = cv.getBoundingClientRect(), x = ev.clientX - r.left - geo.cx, y = ev.clientY - r.top - geo.cy;
  const rad = Math.hypot(x, y);
  if (rad < geo.r0) return {centre: true};
  const depth = geo.radii.findIndex((v, i) => i > 0 && rad < v) - 1;
  if (depth < 0) return null;
  let a = Math.atan2(y, x); if (a < -Math.PI / 2) a += 2 * Math.PI;
  let nd = current(), a0 = -Math.PI / 2, a1 = 1.5 * Math.PI;
  const keys = [];
  for (let d = 0; d <= depth; d++) {
    const span = (a1 - a0) / N, i = Math.min(N - 1, Math.floor((a - a0) / span)), k = ALPHA[i];
    nd = nd.kids.get(k);
    if (!nd) return null;
    keys.push(k); a0 += i * span; a1 = a0 + span;
  }
  return {keys, nd};
}

cv.addEventListener("mousemove", ev => {
  const h = hit(ev);
  if (!h || (h.centre && !path.length)) { tip.style.display = "none"; return; }
  tip.textContent = h.centre ? "back to " + (path.slice(0, -1).join("") || "start")
    : path.concat(h.keys).join("") + " -> " + (h.nd.chars.length ? h.nd.chars.join(" ") : "(intermediate)") +
      "\n" + h.nd.n.toLocaleString() + " chars from here: " + h.nd.sample.join("");
  const r = cv.getBoundingClientRect();
  tip.style.display = "block";
  tip.style.left = Math.min(ev.clientX - r.left + 12, r.width - 200) + "px";
  tip.style.top = (ev.clientY - r.top + 12) + "px";
});
cv.addEventListener("mouseleave", () => { tip.style.display = "none"; });
cv.addEventListener("click", ev => {
  const h = hit(ev);
  if (!h) return;
  if (h.centre) path.pop(); else if (h.nd.kids.size) path.push(...h.keys);
  tip.style.display = "none"; draw();
});
window.addEventListener("resize", resize);
resize();

// Lookup: one char opens the tree at its last key; several just list their keys.
const keyOf = new Map(entries), result = document.getElementById("result");
const DECOMP = __DECOMP__, decomp = document.getElementById("decomp");
const MAX_DECOMP = 20;  // chars shown with their decomposition; more just list their keys
const inTree = key => key && !/[^ -~]/.test(key);
document.getElementById("q").addEventListener("input", ev => {
  const typed = [...ev.target.value].filter(c => !/\s/.test(c));
  const keys = typed.map(c => keyOf.get(c) ?? "?");
  result.textContent = keys.join(" ");
  decomp.replaceChildren(...typed.slice(0, MAX_DECOMP).filter(c => DECOMP[c]).map(c => {
    const row = document.createElement("div");
    const b = document.createElement("b"); b.textContent = c;
    const code = document.createElement("code"); code.textContent = keyOf.get(c) ?? "?";
    const parts = document.createElement("span"); parts.textContent = DECOMP[c];
    row.append(b, code, parts); return row;
  }));
  treeSection.hidden = typed.length > 1;
  if (!treeSection.hidden) {
    path = inTree(keyOf.get(typed[0])) ? [...keyOf.get(typed[0])].slice(0, -1) : [];
    resize();
  }
});
</script></body></html>
`;

/** JSON of {length: [[char, key], ...]} in insertion order, spaced like Python's json.dumps. */
function dataJson(data: Map<number, string[][]>): string {
  const str = (s: string) => JSON.stringify(s);
  return "{" + [...data].map(([n, rows]) =>
    `"${n}": [` + rows.map(r => "[" + r.map(str).join(", ") + "]").join(", ") + "]").join(", ") + "}";
}

/** Average keys per char as you type: weighted by corpus count, and with every char equal. */
export function averageKeys(codes: Map<Sinogram, string>, freq: Map<Sinogram, number>) {
  let keys = 0, uses = 0;
  for (const [c, k] of codes) {
    const n = freq.get(c) ?? 0;
    keys += n * keyLen(k);
    uses += n;
  }
  const equal = [...codes.values()].reduce((s, k) => s + keyLen(k), 0) / codes.size;
  return { weighted: keys / uses, equal };
}

function statsHtml(codes: Map<Sinogram, string>, freq: Map<Sinogram, number>): string {
  const { weighted, equal } = averageKeys(codes, freq);
  return `<section id="stats" aria-label="Average keys per char">` +
    `<div><b>${fixed(weighted, 2)}</b><span>keys per char you type, weighted by how often each char is used</span></div>` +
    `<div><b>${fixed(equal, 2)}</b><span>keys per char, every char equal (${grouped(codes.size)} chars)</span></div></section>`;
}

function buildHtml(codes: Map<Sinogram, string>, freq: Map<Sinogram, number>, title: string, active = "keystrokes.html"): string {
  const byLength = charsByLength(codes, freq);
  const data = new Map([...byLength].map(([n, cs]) => [n, cs.map(c => [c, codes.get(c)!])]));
  const past = [...data.keys()].filter(n => n > GOAL);
  const start = past.length ? Math.min(...past) : Math.max(...data.keys());
  return PAGE.replace("__NAV__", () => nav(active))
    .replace("__STATS__", () => statsHtml(codes, freq))
    .replace("__SVG__", () => buildSvg(codes, freq, title))
    .replace("__USAGE__", () => keyUsageSection(codes, freq, keyShapes()))
    .replace("__DATA__", () => dataJson(data).replaceAll("</", "<\\/"))
    .replace("__DECOMP__", () => JSON.stringify(Object.fromEntries(decompositions(codes))).replaceAll("</", "<\\/"))
    .replace("__START__", String(start));
}

/** Write the graph page; keys are measured with the `ignore` chars removed. */
function buildGraph(dictPath = SMOL_DICT, outPath = GRAPH, ignore = ""): string {
  let codes = shortestCodes(dictPath);
  let title = "Keystrokes needed per character";
  if (ignore) {
    codes = new Map([...codes].map(([c, k]) => [c, chars(k).filter(ch => !ignore.includes(ch)).join("")]));
    title += ` (without ${[...ignore].join("/")})`;
  }
  mkdirSync(dirname(outPath), { recursive: true });
  writeFileSync(outPath, buildHtml(codes, charCounts(), title, basename(outPath)));
  return outPath;
}

/** Every page: both graphs (keys as typed, and without the X/Y/S/T modifiers), the cheatsheet and the comparison. */
export function buildGraphs(dictPath = SMOL_DICT): string[] {
  mkdirSync(dirname(CHEATSHEET), { recursive: true });
  writeFileSync(CHEATSHEET, cheatsheetPage(nav(basename(CHEATSHEET))));
  writeFileSync(COMPARISON, comparisonPage(nav(basename(COMPARISON))));
  return [buildGraph(dictPath, GRAPH), buildGraph(dictPath, GRAPH_BARE, MODIFIERS), CHEATSHEET, COMPARISON];
}

if (isMain(import.meta)) {
  console.log(buildGraphs(...(process.argv[2] ? [resolve(process.argv[2])] : [])).join("\n"));
}
