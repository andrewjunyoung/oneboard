import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { ABBREVIATIONS, SINGLE_KEY_CHARS } from "../src/cjk/index.ts";
import type { Sinogram } from "../src/cjk/types/types.tsx";
import CheatsheetKeyboard from "../src/web/src/components/oracle/CheatsheetKeyboard.tsx";
import type { SheetKey } from "../src/web/src/components/oracle/CheatsheetKeyboard.tsx";
import type { KeyCap } from "../src/web/src/components/oracle/oracleData.ts";
import { siteHead, siteHeader } from "./site.ts";

type Item = [keys: string, meaning: string, example?: string];
type KeyLabels = Record<string, SheetKey>;
type LegendEntry = [tone: string, label: string];

interface ListGroup {
  kind: "list";
  title: string;
  note: string;
  items: Item[];
}

interface KeyboardGroup {
  kind: "keyboard";
  title: string;
  note: string;
  keys: KeyLabels;
  showShapes: boolean;
  legend?: LegendEntry[];
  items?: Item[];
}

type Group = ListGroup | KeyboardGroup;

export interface CheatsheetData {
  caps: Record<string, KeyCap>;
  shapes: Record<string, string>;
  fullKeys: Map<Sinogram, string>;
}

const COMPONENTS_DIR = join(resolve(fileURLToPath(import.meta.url), "../.."), "src/web/src/components");
const KEYBOARD_CSS = readFileSync(join(COMPONENTS_DIR, "keyboard/Keyboard.css"), "utf-8");
const SHEET_CSS = readFileSync(join(COMPONENTS_DIR, "oracle/CheatsheetKeyboard.css"), "utf-8");

const STROKE_KEYS: [key: string, stroke: string][] = [
  ["-", "一"],
  ["/", "丿"],
  ["\\", "丶"],
  ["v", "乛"],
  ["s", "㇉"],
  ["w", "乛乛"],
  ["2", "二"],
];

const STROKE_SEQUENCES: Record<string, string> = {
  "7": "一乛",
  "p": "乛丿",
  "u": "丶冂",
  "3": "三",
};

const COMPONENT_KEYS: [key: string, components: string][] = [
  ["a", "人 亻"],
  ["o", "口"],
  ["e", "日"],
  ["b", "目"],
  ["u", "凵 门"],
  ["n", "冂"],
  ["h", "艹 卄"],
  ["t", "土"],
  ["m", "木"],
  ["j", "扌 干"],
  ["k", "大"],
  ["q", "厶"],
  ["x", "乂 夕"],
  ["y", "小 心 忄"],
  ["l", "儿 糸"],
  ["z", "女"],
  ["r", "厂"],
  ["f", "⺊"],
  ["g", "勹"],
  ["p", "刀 コ"],
  ["0", "十"],
  ["4", "又"],
  ["5", "示 礻"],
  ["6", "田"],
  ["7", "匕 七"],
  ["8", "八 丷"],
  ["9", "月"],
  ["3", "氵"],
  ["1", "王"],
  ["c", "辶"],
];

const STROKE_AND_COMPONENT_KEYS: [key: string, stroke: string, components: string][] = [
  ["i", "丨", "言 讠"],
];

const ONE_KEY_INPUTS: KeyLabels = Object.fromEntries([
  ...STROKE_KEYS.map(([key, stroke]): [string, SheetKey] => [key, {
    main: stroke,
    tone: "stroke",
  }]),
  ...COMPONENT_KEYS.map(([key, main]): [string, SheetKey] => [key, {
    main,
    corner: STROKE_SEQUENCES[key],
  }]),
  ...STROKE_AND_COMPONENT_KEYS.map(([key, stroke, main]): [string, SheetKey] => [key, {
    main,
    corner: stroke,
    tone: "stroke",
  }]),
]);

const RADICAL_SHORTCUTS: KeyLabels = Object.fromEntries(([
  ["a", "金", "钅 釒"],
  ["y", "糸"],
  ["o", "虫"],
  ["f", "竹", "⺮ 𥫗"],
  ["g", "魚 鱼"],
  ["/", "鳥 鸟"],
  ["r", "龍 龙"],
  ["7", "鹿"],
  ["p", "鼠"],
  ["j", "隹"],
  ["4", "雨", "⻗"],
  ["9", "舟"],
  ["l", "酉"],
  ["3", "髟"],
  ["u", "齒"],
  ["i", "食", "饣 飠"],
  ["v", "虍"],
  ["\\", "豸"],
  ["h", "革"],
  ["m", "麻"],
  ["n", "骨"],
  ["x", "臣"],
  ["e", "是"],
  ["d", "𧾷"],
] satisfies [string, string, string?][]).map(([key, main, sub]) => [key, { main, sub }]));

const SPELLED_RADICALS: KeyLabels = Object.fromEntries(([
  ["2", "疒"],
  ["-", "覀"],
  ["'", "耳"],
  ["0", "臼"],
  ["q", "令"],
  ["8", "交"],
  ["1", "羽"],
  ["5", "亨"],
  ["6", "巳"],
  ["t", "走"],
  ["b", "已"],
  ["c", "吉"],
  ["k", "身"],
  ["s", "矛"],
  ["w", "艮"],
  ["z", "非"],
] satisfies [string, string][]).map(([key, main]): [string, SheetKey] => [key, {
  main,
  tone: "inside",
}]));

const RADICAL_EXCEPTIONS: Item[] = [
  ["rd", "龍 龙, not 戊 (that's rva)"],
  ["dd", "𧾷 (口 over 止)", "跑 ddg"],
  ["yn", "𦥑 with 冖 or 冂 under it; no d", "學 ynxx, 觉 ynnl"],
  ["yd", "糸 alone; inside a key 糸 is l, and 纟 糹 are l_ l_T", "统 l2ql"],
];

type SingleKeyTone = "first" | "inside" | "heart";

const SINGLE_KEY_TONES: SingleKeyTone[] = ["first", "inside", "heart"];

const SINGLE_KEY_LEGEND: Record<SingleKeyTone, string> = {
  first: "the first key of its full key",
  inside: "a key inside its full key",
  heart: "learnt by heart",
};

function singleKeyTone(key: string, fullKey: string): SingleKeyTone {
  if (fullKey.startsWith(key)) return "first";
  return fullKey.includes(key) ? "inside" : "heart";
}

function singleKeyLabels(fullKeys: Map<Sinogram, string>): KeyLabels {
  return Object.fromEntries([...SINGLE_KEY_CHARS].map(([key, char]) => {
    const fullKey = fullKeys.get(char);
    if (fullKey === undefined) throw new Error(`single-key char ${char} has no full key in the dict`);
    const label: SheetKey = {
      main: char,
      tone: singleKeyTone(key, fullKey),
    };
    return [key, label];
  }));
}

function singleKeyNote(labels: KeyLabels): string {
  const count = (tone: SingleKeyTone) => Object.values(labels).filter(label => label.tone === tone).length;
  return `${Object.keys(labels).length} common chars type with one key on its own: ` +
    `${count("first")} on their full key's first key, ${count("inside")} on a key inside it, ` +
    `${count("heart")} by heart. ` +
    "The component that had that key alone now takes = after it (口 is o=, 日 is e=); " +
    "inside longer keys it's unchanged (中 is still oi).";
}

function groups(fullKeys: Map<Sinogram, string>): Group[] {
  const singleKeys = singleKeyLabels(fullKeys);
  return [
    {
      kind: "keyboard",
      title: "Strokes and components on one key",
      note: "Anything without a key of its own is typed stroke by stroke: " +
        "the green keys are strokes (v is any bend, s a hooked bend). " +
        "A gold corner is the stroke or stroke sequence that key also stands for. " +
        "Components show their keys inside a longer key. " +
        "Typed alone, most now take = after the key (大 is k=; see Single-key chars); 人 is still a. " +
        "Typed alone, a form adds how it sits (see Positional forms).",
      keys: ONE_KEY_INPUTS,
      showShapes: false,
      legend: [
        ["stroke", "a stroke"],
      ],
      items: [
        ["s", "㇉ hooked bend, and ㇡ (乃's hook)", "乃 s/"],
      ],
    },
    {
      kind: "list",
      title: "Stroke pairs that collapse",
      note: "These merge wherever they appear inside a key.",
      items: [
        ["v v → w", "two bends", "成 rwa"],
        ["- v → 7", "a horizontal, then a bend", "七 7"],
        ["\\ n → u", "丶 over 冂: 门 and similar tops", "门 u"],
        ["v / → p", "刀", "力 p'"],
        ["c / → p", "コ then 丿, as in 尸", "据 jp0o"],
        ["4 o → i", "言", "话 i/0o"],
      ],
    },
    {
      kind: "list",
      title: "Component pairs that collapse",
      note: "These merge wherever they appear inside a key, so the pair takes one key.",
      items: [
        ["g \\ → x", "夕, so 夂 is x'", "多 x2, 各 x'o"],
        ["y d → l", "糸 inside a key", "红 lr, 组 l9"],
        ["w i → '", "阝 inside a key; 阝 alone is still wi", "队 ', 院 'u"],
        ["/ m → \\", "禾 inside a key; 禾 alone is still /m", "利 \\, 程 \\o"],
      ],
    },
    {
      kind: "list",
      title: "Two of, three of",
      note: "2 means two of something, 3 means three of something.",
      items: [
        ["2", "two horizontals (二), two verticals, or the unit before it again", "元 2l, 川 /2"],
        ["3", "three of anything: 三, three strokes, three parts", "彡 /3, 品 o3, 森 m3"],
      ],
    },
    {
      kind: "list",
      title: "Positional forms",
      note: "Typed alone, a component's form is its plain form's key, " +
        "then _ if it sits beside the rest or | if above or below, then T if traditional. " +
        "Inside longer keys nothing changes.",
      items: [
        ["_", "beside: 亻 a_, 讠 i_ (訁 i_T), 扌 j_, 氵 3_, 忄 y_, 冫 2_, 礻 5_, 犭 /p_, 钅 ad_ (釒 ad_T)"],
        ["|", "above or below: 𠆢 a|, 艹 h|, 冖 n|, 亠 2|, 丷 8|, 罒 nh|, ⺮ fd|, ⻗ 4d|, 朩 m|"],
      ],
    },
    {
      kind: "keyboard",
      title: "Radical shortcuts",
      note: "The radical's key, then d. Smaller chars are its forms, which follow Positional forms. " +
        "The top-right shape is the component the key stands for.",
      keys: {
        ...RADICAL_SHORTCUTS,
        ...SPELLED_RADICALS,
      },
      showShapes: true,
      legend: [
        ["inside", "a long component shortened to its key and d, inside longer keys too"],
      ],
      items: RADICAL_EXCEPTIONS,
    },
    {
      kind: "list",
      title: "Components with their own spelling",
      note: "",
      items: [
        ["/s", "几, also the 几 in 风 and 朵", "凡 /s\\, 风 /sx"],
        ["/s4", "殳 (几 over 又)", "没 3/s4"],
        ["9'", "九", "仇 a9'"],
        ["5\\", "衤 (示 plus a dot)", "衤 5\\"],
        ["7", "𠤎 counts as 匕", "化 a7"],
      ],
    },
    {
      kind: "list",
      title: "Markers",
      note: "",
      items: [
        ["T", "traditional form, always last; simplified is unmarked", "貨 a7bT"],
        [
          "=",
          "ends a two- or three-key key whose keys a commoner char has taken, and a component typed alone",
          "羊 hj=, 音 2he=, 大 k=",
        ],
        ["'", "a variant of a component; also 阝 (see Component pairs)", "力 p', 九 9'"],
        ["_ | )", "a leading layout key, only when two chars would otherwise meet", "仑 |a vs 化 a7"],
      ],
    },
    {
      kind: "keyboard",
      title: "Single-key chars",
      note: singleKeyNote(singleKeys),
      keys: singleKeys,
      showShapes: true,
      legend: SINGLE_KEY_TONES.map(tone => [tone, SINGLE_KEY_LEGEND[tone]]),
    },
    {
      kind: "list",
      title: "Abbreviations",
      note: `${ABBREVIATIONS.size} common chars whose keys run to 3 or more also have a two-key code, ` +
        "learnt by heart. Most start with d, and the second key is one of the char's components where it can be.",
      items: [...ABBREVIATIONS].map(([code, char]): Item => [code, char]),
    },
    {
      kind: "list",
      title: "Typing a char",
      note: "",
      items: [
        [
          "prefix",
          "type only as much of the key as is unique; the candidate's comment shows the rest in [brackets]",
          "陆 wiju",
        ],
        [
          "skip",
          "over 5 keys: the first 3 keys, s, the last key; if that's taken, the first 2, s, the last 2",
          "爾 -8nsx",
        ],
      ],
    },
  ];
}

const LOREM = "Lorem ipsum dolor sit amet, consectetur adipiscing elit. " +
  "Sed do eiusmod tempor incididunt ut labore et dolore magna aliqua.";
const BLURB = `${LOREM} Ut enim ad minim veniam, quis nostrud exercitation ullamco ` +
  `laboris nisi ut aliquip ex ea commodo consequat.`;

const ANNOTATIONS: Record<string, string> = {};

const WIDE_MEANING = 26;

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

function itemHtml([keys, meaning, ex]: Item): string {
  const example = ex ? `<span class="ex">${esc(ex)}</span>` : "";
  return `<li><kbd>${esc(keys)}</kbd><span>${esc(meaning)}</span>${example}</li>`;
}

function itemsHtml(items: Item[]): string {
  const wide = items.some(([, meaning]) => meaning.length >= WIDE_MEANING);
  return `<ul${wide ? ' class="wide"' : ""}>${items.map(itemHtml).join("")}</ul>`;
}

function assertOnKeyboard(title: string, keys: KeyLabels, caps: Record<string, KeyCap>): void {
  const baseCaps = new Set(Object.values(caps).map(cap => cap.base));
  const missing = Object.keys(keys).filter(key => !baseCaps.has(key));
  if (missing.length) throw new Error(`${title}: no unshifted key for ${missing.join(" ")}`);
}

function legendHtml(legend: LegendEntry[]): string {
  const entries = legend.map(([tone, label]) => `<span><i class="sheet-${tone}"></i>${esc(label)}</span>`);
  return `<p class="sheet-legend">${entries.join("")}</p>`;
}

function keyboardHtml(group: KeyboardGroup, data: CheatsheetData): string {
  assertOnKeyboard(group.title, group.keys, data.caps);
  const keyboard = renderToStaticMarkup(createElement(CheatsheetKeyboard, {
    caps: data.caps,
    shapes: group.showShapes ? data.shapes : {},
    keys: group.keys,
  }));
  const legend = group.legend ? legendHtml(group.legend) : "";
  const items = group.items ? itemsHtml(group.items) : "";
  return `${legend}<div class="sheet-board">${keyboard}</div>${items}`;
}

function groupHtml(group: Group, data: CheatsheetData): string {
  const noteHtml = group.note ? `<p class="note">${esc(group.note)}</p>` : "";
  const body = group.kind === "list" ? itemsHtml(group.items) : keyboardHtml(group, data);
  const annotation = `<aside class="annotation">${esc(ANNOTATIONS[group.title] ?? LOREM)}</aside>`;
  return `<div class="group group-${group.kind}"><div class="keys"><h3>${esc(group.title)}</h3>${noteHtml}` +
    `${body}</div>${annotation}</div>`;
}

export function cheatsheetPage(active: string, data: CheatsheetData): string {
  const list = groups(data.fullKeys).map(group => groupHtml(group, data)).join("\n");
  return `<!doctype html>
<html lang="en"><head>
${siteHead("Oracle Cheatsheet")}
<style>
${KEYBOARD_CSS}
${SHEET_CSS}
main{max-width:1040px}
h1{font-size:20px;margin:0 0 4px}
#blurb{max-width:720px;font-size:15px;line-height:1.5;margin:8px 0 8px}
#learn .group{display:grid;grid-template-columns:minmax(0,1fr) 280px;gap:0 32px;align-items:start}
#learn .group-keyboard{grid-template-columns:minmax(0,1fr)}
#learn .annotation{color:var(--text-2);font-size:13px;line-height:1.5;margin-top:20px;` +
    `padding-left:12px;border-left:2px solid var(--grid)}
#learn .group-keyboard .annotation{margin-top:8px;max-width:720px}
@media (max-width:760px){#learn .group{grid-template-columns:minmax(0,1fr)}` +
    `#learn .annotation{margin-top:8px}` +
    `#learn .ex{white-space:normal;text-align:right}}
#learn h3{font-size:13px;margin:20px 0 2px}
#learn .note{color:var(--text-2);font-size:12px;margin:0 0 6px;max-width:720px}
#learn ul{list-style:none;margin:0;padding:0;display:grid;` +
    `grid-template-columns:repeat(auto-fill,minmax(200px,1fr));gap:2px 16px}
#learn ul.wide{grid-template-columns:1fr}
#learn li{display:flex;gap:8px;align-items:baseline;padding:2px 0;border-bottom:1px solid var(--grid)}
#learn kbd{font:13px ui-monospace,monospace;min-width:48px;color:var(--text-1)}
#learn .ex{color:var(--text-2);font-size:12px;margin-left:auto;white-space:nowrap}
</style></head><body><main>
${siteHeader(active)}
<h1>Cheatsheet</h1>
<p id="blurb">${esc(BLURB)}</p>
<section id="learn">
${list}
</section>
</main></body></html>
`;
}
