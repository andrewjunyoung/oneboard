/** Everything there is to learn to type Oracle, as a hardcoded list for the top of the
graph page. Written by hand from the dictionaries as of 2026-11-03: when a key moves in
index.ts (OUTPUT_KEY_SWAPS, OUTPUT_KEY_SHIFTS, RADICAL_ABBREVIATIONS, ...), update it here. */

type Item = [keys: string, meaning: string, example?: string];
type Group = [title: string, note: string, items: Item[]];

const GROUPS: Group[] = [
  ["Strokes", "Anything without a key of its own is typed stroke by stroke.", [
    ["-", "一 horizontal"],
    ["i", "丨 vertical"],
    ["/", "丿 falling left"],
    ["\\", "丶 dot / falling right"],
    ["v", "乛 any bend"],
    ["s", "㇉ hooked bend, and ㇡ (乃's hook)", "乃 s/"],
  ]],
  ["Components on one key", "These are their keys inside a longer key. Typed alone, most now need d first (see Single-key chars); 人 is still a. Typed alone, a form adds how it sits (see Positional forms).", [
    ["a", "人 亻"], ["o", "口"], ["e", "日"], ["b", "目"], ["u", "凵 门"], ["n", "冂"],
    ["h", "艹 卄"], ["t", "土"], ["m", "木"], ["j", "扌 干"], ["k", "大"], ["q", "厶"],
    ["x", "乂"], ["y", "小 心 忄"], ["l", "儿"], ["z", "女"], ["c", "コ"], ["r", "厂"],
    ["f", "⺊"], ["g", "勹"], ["p", "刀"], ["0", "十"], ["1", "言 讠"], ["4", "又"],
    ["5", "示 礻"], ["6", "田"], ["7", "匕 七"], ["8", "八 丷"], ["9", "月"], ["3", "氵"],
  ]],
  ["Stroke pairs that collapse", "These merge wherever they appear inside a key.", [
    ["v v → w", "two bends", "成 rwa"],
    ["- v → 7", "a horizontal, then a bend", "七 7"],
    ["\\ n → u", "丶 over 冂: 门 and similar tops", "门 u"],
    ["v / → p", "刀", "力 p'"],
    ["4 o → 1", "言", "话 1/0o"],
  ]],
  ["Two of, three of", "2 means two of something, 3 means three of something.", [
    ["2", "two horizontals (二), two verticals, or the unit before it again", "元 2y, 川 /2"],
    ["3", "three of anything: 三, three strokes, three parts", "彡 /3, 品 o3, 森 m3"],
  ]],
  ["Positional forms", "Typed alone, a component's form is its plain form's key, then _ if it sits beside the rest or | if above or below, then T if traditional. Inside longer keys nothing changes.", [
    ["_", "beside: 亻 a_, 讠 d1_ (訁 d1_T), 扌 dj_, 氵 d3_, 忄 dy_, 冫 d2_, 礻 d5_, 犭 /p_, 钅 ad_ (釒 ad_T)"],
    ["|", "above or below: 𠆢 a|, 艹 dh|, 冖 dn|, 亠 d2|, 丷 d8|, 罒 nh|, ⺮ fd|, ⻗ 4d|, 朩 dm|"],
  ]],
  ["Radical shortcuts", "Two keys, always ending in d. Their forms follow Positional forms.", [
    ["ad", "金; ad_ 钅, ad_T 釒"], ["yd", "糸; yd_ 纟, yd_T 糹"], ["od", "虫"], ["fd", "竹; fd| ⺮ 𥫗"], ["gd", "魚 鱼"], ["/d", "鳥 鸟"],
    ["rd", "龍 龙 (not 戊, rva)"], ["7d", "鹿"], ["cd", "鼠"], ["jd", "隹"], ["4d", "雨; 4d| ⻗"],
    ["9d", "舟"], ["ld", "酉"], ["3d", "髟"], ["ud", "齒"], ["id", "食; id_ 饣, id_T 飠"], ["vd", "虍"],
    ["\\d", "豸"], ["hd", "革"], ["md", "麻"], ["nd", "骨"], ["xd", "臣"], ["ed", "是"],
    ["dd", "𧾷 (口 over 止)", "跑 ddgc"], ["yn", "𦥑 with 冖 or 冂 under it", "學 ynxx, 觉 ynnl"],
  ]],
  ["Components with their own spelling", "", [
    ["/s", "几, also the 几 in 风 and 朵", "凡 /s\\, 风 /sx"],
    ["/s4", "殳 (几 over 又)", "没 3/s4"],
    ["9'", "九", "仇 a9'"],
    ["5\\", "衤 (示 plus a dot)", "衤 5\\"],
    ["7", "𠤎 counts as 匕", "化 a7"],
  ]],
  ["Markers", "", [
    ["T", "traditional form, always last; simplified is unmarked", "貨 a7bT"],
    ["=", "ends a two-key key when a commoner char has taken those two keys", "夕 g\\=, 羊 hj="],
    ["'", "a variant of a component", "力 p', 九 9'"],
    ["_ | )", "a leading layout key, only when two chars would otherwise meet", "仑 |a vs 化 a7"],
  ]],
  ["Single-key chars", "34 common chars type with one key on its own: the first 10 on their full key's first key, the next 14 on a key inside it (shown on the right), the last 10 by heart. The component that had that key alone moves to d and the key (口 is do, 日 is de); inside longer keys it's unchanged (中 is still oi).", [
    ["1", "说", "18oy"], ["2", "就", "2owrv\\"], ["4", "对", "40\\"], ["e", "时", "e0\\"], ["o", "国", "o'j-\\"],
    ["r", "不", "ri\\"], ["t", "地", "tviv"], ["u", "出", "uiu"], ["v", "了", "vi="], ["y", "经", "ydv\\r-"],
    ["0", "过", "\\v0\\"], ["3", "所", "\\c/3r"], ["7", "能", "q977"], ["8", "来", "-8m"], ["9", "有", "r9="],
    ["b", "道", "\\v8-/b"], ["g", "你", "agy"], ["h", "要", "-nhz"], ["i", "他", "aviv"], ["j", "我", "/jva"],
    ["m", "和", "/mo"], ["p", "为", "\\p'\\"], ["q", "会", "a2q"], ["x", "这", "\\v2x"],
    ["5", "种"], ["6", "在"], ["c", "的"], ["f", "后"], ["k", "可"], ["l", "到"], ["n", "以"], ["s", "是"],
    ["w", "行"], ["z", "也"],
  ]],
  ["Typing a char", "", [
    ["prefix", "type only as much of the key as is unique; the candidate's comment shows the rest in [brackets]", "陆 wiju"],
    ["skip", "over 5 keys: the first 3 keys, s, the last key; if that's taken, the first 2, s, the last 2", "寒 u-hs\\"],
  ]],
];

// The page teaches how to learn the keyboard: BLURB says why, at the top, and each group
// has an annotation beside it, in the right-hand column. Placeholders for now.
const LOREM = "Lorem ipsum dolor sit amet, consectetur adipiscing elit. Sed do eiusmod tempor incididunt ut labore et dolore magna aliqua.";
const BLURB = `${LOREM} Ut enim ad minim veniam, quis nostrud exercitation ullamco laboris nisi ut aliquip ex ea commodo consequat.`;

/** Each group's annotation, by title. A group without one gets LOREM. */
const ANNOTATIONS: Record<string, string> = {};

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

const LIST = GROUPS.map(([title, note, items]) => `<div class="group"><div class="keys"><h3>${esc(title)}</h3>${note ? `<p class="note">${esc(note)}</p>` : ""}<ul>` +
  items.map(([keys, meaning, ex]) => `<li><kbd>${esc(keys)}</kbd><span>${esc(meaning)}</span>${ex ? `<span class="ex">${esc(ex)}</span>` : ""}</li>`).join("") +
  `</ul></div><aside class="annotation">${esc(ANNOTATIONS[title] ?? LOREM)}</aside></div>`).join("\n")
  .replace(/<ul>(?=(?:(?!<\/ul>).)*?<span>[^<]{26,}<\/span>)/g, '<ul class="wide">');

/** The cheatsheet page: everything to learn, under the shared nav. */
export function cheatsheetPage(nav: string): string {
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Oracle Cheatsheet</title>
<style>
:root{color-scheme:light;--page:#fcfcfb;--text-1:#0b0b0b;--text-2:#52514e;--grid:#e4e3df;--series:#2a78d6}
@media (prefers-color-scheme: dark){:root{color-scheme:dark;--page:#1a1a19;--text-1:#ffffff;--text-2:#c3c2b7;--grid:#383835;--series:#3987e5}}
body{margin:0;padding:24px 16px;background:var(--page);color:var(--text-1);font:14px system-ui,sans-serif}
main{max-width:1040px;margin:0 auto}
h1{font-size:20px;margin:0 0 4px}
#blurb{max-width:720px;font-size:15px;line-height:1.5;margin:8px 0 8px}
#learn .group{display:grid;grid-template-columns:minmax(0,1fr) 280px;gap:0 32px;align-items:start}
#learn .annotation{color:var(--text-2);font-size:13px;line-height:1.5;margin-top:20px;padding-left:12px;border-left:2px solid var(--grid)}
@media (max-width:760px){#learn .group{grid-template-columns:minmax(0,1fr)}#learn .annotation{margin-top:8px}#learn .ex{white-space:normal;text-align:right}}
#learn h3{font-size:13px;margin:20px 0 2px}
#learn .note{color:var(--text-2);font-size:12px;margin:0 0 6px}
#learn ul{list-style:none;margin:0;padding:0;display:grid;grid-template-columns:repeat(auto-fill,minmax(200px,1fr));gap:2px 16px}
#learn ul.wide{grid-template-columns:1fr}
#learn li{display:flex;gap:8px;align-items:baseline;padding:2px 0;border-bottom:1px solid var(--grid)}
#learn kbd{font:13px ui-monospace,monospace;min-width:48px;color:var(--text-1)}
#learn .ex{color:var(--text-2);font-size:12px;margin-left:auto;white-space:nowrap}
</style></head><body><main>
${nav}
<h1>Cheatsheet</h1>
<p id="blurb">${esc(BLURB)}</p>
<section id="learn">
${LIST}
</section>
</main></body></html>
`;
}
