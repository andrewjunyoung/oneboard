import { SINGLE_KEY_CHARS } from "../src/cjk/index.ts";
import { chars } from "../src/cjk/text.ts";
import type { Sinogram } from "../src/cjk/types/types.tsx";
import { lookup, sinogramComponent } from "../src/cjk/glyph.ts";
import type {
  CheatsheetData,
  KeyCap,
  KeyLabels,
  SheetKey,
} from "../src/web/src/components/oracle/oracleData.ts";

const STROKE_KEYS: [key: string, stroke: string][] = [
  ["-", "一"],
  ["/", "丿"],
  ["\\", "丶"],
  ["2", "二"],
];

const STROKE_SEQUENCES: Record<string, string> = {
  "7": "一乛",
  "p": "乛丿",
  "u": "丶冂",
};

const COMPONENT_KEYS: [key: string, components: string][] = [
  ["a", "人"],
  ["o", "口"],
  ["e", "日"],
  ["b", "目"],
  ["u", "凵 门"],
  ["n", "冂"],
  ["h", "艹"],
  ["t", "土"],
  ["m", "木"],
  ["j", "扌 干"],
  ["k", "犭 大"],
  ["q", "龴"],
  ["x", "乂"],
  ["y", "小 心"],
  ["l", "儿 糸"],
  ["z", "女"],
  ["r", "厂"],
  ["f", "⺊ 竹"],
  ["g", "勹"],
  ["p", "刀 コ"],
  ["0", "十 广"],
  ["4", "又"],
  ["5", "示 工"],
  ["6", "囗 田"],
  ["7", "匕 七"],
  ["8", "八"],
  ["9", "月"],
  ["3", "三"],
  ["1", "王"],
  ["c", "辶 方"],
  ["`", "力 几"],
  ["=", "疒"],
  ["'", "阝"],
  ["\"", "立"],
];

const STROKE_AND_COMPONENT_KEYS: [key: string, stroke: string, components: string][] = [
  ["i", "丨", "言"],
  ["s", "㇉", "夂 𠂆"],
  ["v", "乛", "金"],
  ["w", "乛乛", "夕"],
];

const CURATED_ONE_KEY_INPUTS: KeyLabels = Object.fromEntries([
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

const PLAIN_RADICAL_CODE = /^(.)d=$/u;

function radicalsByKey(fullKeys: Map<Sinogram, string>): Map<string, Sinogram> {
  const radicals = new Map<string, Sinogram>();
  for (const [char, code] of fullKeys) {
    const key = PLAIN_RADICAL_CODE.exec(code)?.[1];
    if (key !== undefined && !radicals.has(key)) radicals.set(key, char);
  }
  return radicals;
}

const VARIANT_SPECS: Record<string, string[]> = {
  "人": ["亻", "𠆢"],
  "乂": ["𠂇", "㐅"],
  "冂": ["冖", "⺆"],
  "言": ["讠", "訁"],
  "小": ["⺌", "𭕄"],
  "心": ["忄"],
  "示": ["礻"],
  "金": ["钅", "釒"],
  "糸": ["纟", "糹"],
  "门": ["門", "宀"],
  "艹": ["卄", "⻀", "䒑", "廾", "丌"],
  "木": ["朩"],
  "月": ["⺝", "⺼"],
  "日": ["⺜"],
  "王": ["龶", "𤣩"],
  "十": ["𬺰"],
  "八": ["丷"],
  "厂": ["丆", "㇇", "丅"],
  "三": ["氵", "彡"],
  "勹": ["⺈"],
  "夂": ["夊"],
  "龴": ["厶", "卩"],
  "コ": ["ユ"],
  "⺊": ["卜"],
  "竹": ["𥫗"],
  "丿": ["㇒"],
  "丶": ["乀", "㇏"],
};

const VARIANTS = new Map(Object.entries(VARIANT_SPECS)
  .map(([main, variants]) => [sinogramComponent(main), variants.map(sinogramComponent)]));

const variantsOf = (main: string): Sinogram[] => chars(main).flatMap(component => lookup(VARIANTS, component) ?? []);

const byCode = ([, left]: [Sinogram, string], [, right]: [Sinogram, string]): number =>
  left < right ? -1 : Number(left > right);

function oneKeyInputs(radicals: Map<string, Sinogram>): KeyLabels {
  return Object.fromEntries(Object.entries(CURATED_ONE_KEY_INPUTS).map(([key, label]): [string, SheetKey] => {
    const variants = variantsOf(label.main);
    const radical = radicals.get(key);
    const withSub: SheetKey = variants.length ? { ...label, sub: variants.join("") } : label;
    return [key, radical ? { ...withSub, radical } : withSub];
  }));
}

function radicalLabels(radicals: Map<string, Sinogram>): KeyLabels {
  return Object.fromEntries([...radicals].map(([key, main]): [string, SheetKey] => {
    const variants = variantsOf(main);
    return [key, variants.length ? { main, sub: variants.join("") } : { main }];
  }));
}

type SingleKeyTone = "first" | "inside" | "heart";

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

const toneCount = (labels: KeyLabels, tone: SingleKeyTone): number =>
  Object.values(labels).filter(label => label.tone === tone).length;

function assertOnKeyboard(data: CheatsheetData): void {
  const baseCaps = new Set(Object.values(data.caps).map(cap => cap.base));
  for (const [id, keyboard] of Object.entries(data.keyboards)) {
    const missing = Object.keys(keyboard.keys).filter(key => !baseCaps.has(key));
    if (missing.length) throw new Error(`cheatsheet ${id}: no unshifted key for ${missing.join(" ")}`);
  }
}

export function cheatsheetData(
  caps: Record<string, KeyCap>,
  fullKeys: Map<Sinogram, string>,
  shapes: Record<string, string>,
): CheatsheetData {
  const singleKeys = singleKeyLabels(fullKeys);
  const radicals = radicalsByKey(fullKeys);
  const data: CheatsheetData = {
    caps,
    shapes,
    keyboards: {
      strokes: { keys: oneKeyInputs(radicals), showShapes: false },
      radicals: { keys: radicalLabels(radicals), showShapes: true },
      singleKeys: { keys: singleKeys, showShapes: true },
    },
    counts: {
      singleKeys: Object.keys(singleKeys).length,
      firstKey: toneCount(singleKeys, "first"),
      insideKey: toneCount(singleKeys, "inside"),
      byHeart: toneCount(singleKeys, "heart"),
    },
  };
  assertOnKeyboard(data);
  return data;
}
