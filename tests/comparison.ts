import { siteHead, siteHeader } from "./site.ts";

const ROWS: [label: string, pinyin: string, wubi: string, huma: string, oracle: string][] = [
  ["1 key", "0.2%", "19.4%", "19.4%", "27.6%"],
  ["2 keys", "34.4%", "38.1%", "50.0%", "50.6%"],
  ["3 keys", "39.6%", "33.1%", "29.0%", "18.9%"],
  ["4 keys", "19.4%", "9.4%", "1.6%", "2.6%"],
  ["5 keys", "6.3%", "—", "—", "0.2%"],
  ["6 keys", "0.2%", "—", "—", "0.0%"],
];
const PINYIN = "2.978", WUBI = "2.325";
const HUMA = "2.128", ORACLE = "1.971";

export function comparisonPage(active: string): string {
  return `<!doctype html>
<html lang="en"><head>
${siteHead("Oracle vs Huma vs Wubi vs Pinyin")}
<style>
main{max-width:720px}
h1{font-size:20px;margin:0 0 16px}
h2{font-size:15px;margin:24px 0 8px}
.big{display:flex;flex-wrap:wrap;gap:8px 40px;margin:0 0 8px}
.big div{display:flex;flex-direction:column}
.big b{font-size:28px;font-weight:600;font-variant-numeric:tabular-nums}
.big span{color:var(--text-2);font-size:12px}
table{border-collapse:collapse;width:100%;font-variant-numeric:tabular-nums}
th,td{text-align:right;padding:6px 8px;border-bottom:1px solid var(--grid)}
th:first-child,td:first-child{text-align:left}
th{color:var(--text-2);font-weight:500}
tfoot td{font-weight:600}
p,li{color:var(--text-2);line-height:1.5}
</style></head><body><main>
${siteHeader(active)}
<h1>Oracle vs Huma vs Wubi 86 vs pinyin</h1>
<section class="big" aria-label="Average keys per char">
<div><b>${ORACLE}</b><span>Oracle: keys per char, weighted by real text</span></div>
<div><b>${HUMA}</b><span>Huma: keys per char, weighted by real text</span></div>
<div><b>${WUBI}</b><span>Wubi 86: keys per char, weighted by real text</span></div>
<div><b>${PINYIN}</b><span>Pinyin: letters per syllable, weighted by real text</span></div>
</section>
<h2>Share of text by key length</h2>
<table>
<thead><tr><th>Key length</th><th>Pinyin</th><th>Wubi 86</th><th>Huma</th><th>Oracle</th></tr></thead>
<tbody>${ROWS.map(row => `<tr>${row.map(cell => `<td>${cell}</td>`).join("")}</tr>`).join("")}</tbody>
<tfoot><tr><td>Average keys per char</td>` +
    `<td>${PINYIN}</td><td>${WUBI}</td><td>${HUMA}</td><td>${ORACLE}</td></tr></tfoot>
</table>
<h2>Where the differences come from</h2>
<ul>
<li>Oracle's short keys go to the commonest chars first, so its two-key keys cover 51% of text, more than Huma's. ` +
    `Wubi's ~600 two-key short codes are fixed by the key pair a char starts with, and cover 38%.</li>
<li>Oracle is now shorter than Huma, by 0.157 keys per char (7%). ` +
    `Huma's 734 two-key codes cover half of all text, ` +
    `and only 1.6% of text needs a full four-key code.</li>
<li>Oracle has 46 single-key chars, against 26 for Huma and 25 for Wubi, ` +
    `so it types the most text in one key: 28% to their 19%.</li>
<li>Wubi and Huma never need more than 4 keys; 1,244 rare Oracle chars need 5 or 6, ` +
    `which together are 0.2% of text.</li>
</ul>
<h2>Method</h2>
<p>Measured on 2026-11-08 with scripts/cjk/compare_codes.ts. ` +
    `Each char counts as often as it appears in Jun Da's modern Chinese character frequency list, ` +
    `and is typed with its shortest code. ` +
    `Wubi codes are from Rime's wubi86.dict.yaml (rime/rime-wubi), including its short codes; ` +
    `Huma codes are from tiger.dict.yaml (humaIME/huma, version 2024.04.08), including its short codes; ` +
    `Oracle keys are smol_dict.txt as installed. ` +
    `Over the 9,900 chars all three tables share, which cover all of the measured text. ` +
    `For Wubi and Huma, 99.7% of text is the first candidate on its shortest code. ` +
    `None of the counts includes a key to commit the char.</p>
<p>Pinyin is the full syllable of each char's customary reading (Unihan's kMandarin), letters only: ` +
    `no tone, and ü is one key (v). ` +
    `It is a lower bound on typing pinyin, ` +
    `since it leaves out choosing between the chars that share a syllable.</p>
</main></body></html>
`;
}
