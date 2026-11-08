import type { ComponentStat, TopChar } from "../scripts/cjk/component_db.ts";
import { grouped, htmlEscape } from "../src/cjk/text.ts";
import { siteHead, siteHeader } from "./site.ts";

function formatPerMillion(value: number): string {
  if (value >= 100) return grouped(Math.round(value));
  if (value >= 1) return value.toFixed(1);
  if (value > 0) return value.toPrecision(1);
  return "0";
}

function cardHtml(stat: ComponentStat, rank: number): string {
  const code = stat.code ? htmlEscape(stat.code) : "—";
  const glyph = htmlEscape(stat.component);
  const frequency = formatPerMillion(stat.perMillion);
  const charsLabel = `in ${grouped(stat.charCount)} char${stat.charCount === 1 ? "" : "s"}`;
  const alone = stat.alone && stat.alone !== stat.code
    ? `<span class="alone">alone <code>${htmlEscape(stat.alone)}</code></span>`
    : "";
  const exampleRow = (top: TopChar): string =>
    `<li><b>${htmlEscape(top.char)}</b><code>${htmlEscape(top.code) || "—"}</code></li>`;
  return `<article class="card" data-search="${glyph} ${code}">` +
    `<span class="rank">${rank}</span>` +
    `<div class="head"><span class="glyph">${glyph}</span>` +
    `<span class="codes"><code class="code">${code}</code>${alone}</span></div>` +
    `<span class="freq"><b>${frequency}<small> /M</small></b><span>${charsLabel}</span></span>` +
    `<ul class="examples">${stat.topChars.map(exampleRow).join("")}</ul></article>`;
}

const SCRIPT = `
const cards = [...document.querySelectorAll(".card")];
const shown = document.getElementById("shown");
document.getElementById("filter").addEventListener("input", event => {
  const query = event.target.value.trim();
  let count = 0;
  for (const card of cards) {
    const match = !query || card.dataset.search.split(" ").some(part => part === query || part.startsWith(query));
    card.hidden = !match;
    if (match) count++;
  }
  shown.textContent = count.toLocaleString();
});
`;

const STYLE = `
main{max-width:1040px}
h1{font-size:20px;margin:0 0 4px}
.intro{color:var(--text-2);max-width:720px;line-height:1.5;margin:4px 0 16px}
.controls{display:flex;flex-wrap:wrap;align-items:center;gap:8px 16px;margin:0 0 16px}
.controls input{font:15px 'Inter',system-ui,sans-serif;padding:8px 12px;border:1px solid var(--grid);` +
  `border-radius:8px;background:var(--surface);color:var(--text-1);width:220px;max-width:100%}
.controls span{color:var(--text-2);font-size:13px}
#grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:8px}
.card{position:relative;display:flex;flex-direction:column;gap:6px;padding:10px 12px;` +
  `border:1px solid var(--grid);border-radius:10px;background:var(--surface)}
.card[hidden]{display:none}
.rank{position:absolute;top:6px;right:9px;font-size:10px;color:var(--text-3)}
.head{display:flex;align-items:center;gap:10px}
.glyph{font:34px/1 system-ui,sans-serif}
.codes{display:flex;flex-direction:column;gap:2px;min-width:0}
.code{font:17px ui-monospace,monospace;color:var(--accent);overflow-wrap:anywhere}
.alone{font-size:10px;color:var(--text-3)}
.alone code{font:10px ui-monospace,monospace;color:var(--text-2)}
.freq{display:flex;flex-direction:column;font-size:11px;color:var(--text-3);font-variant-numeric:tabular-nums}
.freq b{font-size:13px;font-weight:500;color:var(--text-2)}
.freq small{font-size:10px;font-weight:400}
.examples{list-style:none;margin:0;padding:6px 0 0;border-top:1px solid var(--grid);` +
  `display:flex;flex-direction:column;gap:1px}
.examples li{display:flex;justify-content:space-between;align-items:baseline;gap:6px}
.examples b{font:400 15px system-ui,sans-serif}
.examples code{font:12px ui-monospace,monospace;color:var(--text-2);overflow:hidden;text-overflow:ellipsis}
`;

export function componentsPage(active: string, stats: ComponentStat[]): string {
  const used = stats.filter(stat => stat.perMillion > 0).length;
  const intro = `Every component that appears at any step of any char's decomposition, ` +
    `counted as often as it appears in the char, times how often the char appears in our corpus, ` +
    `scaled to a text of 1,000,000 chars. Each card shows its code as it's spelt inside a longer key ` +
    `(and the key that types it on its own when that differs), and the three commonest chars that contain it, ` +
    `with their codes. ${grouped(stats.length)} components, ` +
    `${grouped(used)} of them in the corpus.`;
  return `<!doctype html>
<html lang="en"><head>
${siteHead("Oracle Components")}
<style>${STYLE}</style></head><body><main>
${siteHeader(active)}
<h1>Components</h1>
<p class="intro">${htmlEscape(intro)}</p>
<div class="controls">
<input id="filter" type="search" placeholder="Find a component or code" aria-label="Find a component or code">
<span><span id="shown">${grouped(stats.length)}</span> shown</span>
</div>
<section id="grid" aria-label="Components by frequency">
${stats.map((stat, i) => cardHtml(stat, i + 1)).join("\n")}
</section>
<script>${SCRIPT}</script>
</main></body></html>
`;
}
