/** The comparison page: Oracle against Wubi 86 and full pinyin, keys per char in real text. The numbers are
hardcoded from a one-off measurement on 2026-11-03 (see the method below); rerun it and
update them here if the keys change a lot. */

// Share of text typed with each key length, and the average, both weighted by Jun Da's
// corpus counts (char_db's count column), over the 9,900 chars both tables have.
// Pinyin is each char's kMandarin reading from Unihan, letters only (no tone, ü is one key).
const ROWS: [label: string, pinyin: string, wubi: string, oracle: string][] = [
  ["1 key", "0.2%", "19.4%", "25.3%"],
  ["2 keys", "34.4%", "38.1%", "43.2%"],
  ["3 keys", "39.6%", "33.1%", "23.7%"],
  ["4 keys", "19.4%", "9.4%", "7.1%"],
  ["5 keys", "6.3%", "—", "0.8%"],
  ["6 keys", "0.2%", "—", "0.0%"],
];
const PINYIN = "2.978", WUBI = "2.325", ORACLE = "2.147";

/** The comparison page, under the shared nav. */
export function comparisonPage(nav: string): string {
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Oracle vs Wubi vs Pinyin</title>
<style>
:root{color-scheme:light;--page:#fcfcfb;--text-1:#0b0b0b;--text-2:#52514e;--grid:#e4e3df;--series:#2a78d6}
@media (prefers-color-scheme: dark){:root{color-scheme:dark;--page:#1a1a19;--text-1:#ffffff;--text-2:#c3c2b7;--grid:#383835;--series:#3987e5}}
body{margin:0;padding:24px 16px;background:var(--page);color:var(--text-1);font:14px system-ui,sans-serif}
main{max-width:720px;margin:0 auto}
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
${nav}
<h1>Oracle vs Wubi 86 vs pinyin</h1>
<section class="big" aria-label="Average keys per char">
<div><b>${ORACLE}</b><span>Oracle: keys per char, weighted by real text</span></div>
<div><b>${WUBI}</b><span>Wubi 86: keys per char, weighted by real text</span></div>
<div><b>${PINYIN}</b><span>Pinyin: letters per syllable, weighted by real text</span></div>
</section>
<h2>Share of text by key length</h2>
<table>
<thead><tr><th>Key length</th><th>Pinyin</th><th>Wubi 86</th><th>Oracle</th></tr></thead>
<tbody>${ROWS.map(([l, p, w, o]) => `<tr><td>${l}</td><td>${p}</td><td>${w}</td><td>${o}</td></tr>`).join("")}</tbody>
<tfoot><tr><td>Average keys per char</td><td>${PINYIN}</td><td>${WUBI}</td><td>${ORACLE}</td></tr></tfoot>
</table>
<h2>Why Oracle is shorter</h2>
<ul>
<li>Oracle's short keys go to the commonest chars first, so its two-key keys cover 43% of text. Wubi's ~600 two-key short codes are fixed by the key pair a char starts with, and cover 38%.</li>
<li>Oracle has 34 single-key chars to Wubi's 25.</li>
<li>Wubi never needs more than 4 keys; a few rare Oracle chars need 5 or 6.</li>
</ul>
<h2>Method</h2>
<p>Measured on 2026-11-03. Each char counts as often as it appears in Jun Da's modern Chinese character frequency list, and is typed with its shortest code. Wubi codes are from Rime's wubi86.dict.yaml (rime/rime-wubi), including its short codes; Oracle keys are smol_dict.txt as installed. Over the 9,900 chars both tables share, which cover all of the measured text. None of the counts includes a key to commit the char.</p>
<p>Pinyin is the full syllable of each char's customary reading (Unihan's kMandarin), letters only: no tone, and ü is one key (v). It is a lower bound on typing pinyin, since it leaves out choosing between the chars that share a syllable.</p>
</main></body></html>
`;
}
