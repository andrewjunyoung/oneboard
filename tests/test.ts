#!/usr/bin/env -S npx tsx
/** Repo sanity tests. Run with: npm test */
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { basename, join, relative } from "node:path";
import { describe, test } from "node:test";
import { parseDictFile, readDictionaries, replaceEntries } from "../scripts/cjk/install_dict.ts";
import { RADICAL_ABBREVIATIONS } from "../src/cjk/index.ts";
import { KANGXI_RADICALS } from "../src/cjk/src/types/kangxi.tsx";
import { readCsv } from "../src/cjk/src/csv.ts";
import { commonChars, loadSinograms } from "../src/cjk/src/sinograms.ts";
import { cmp, cpLen, lines } from "../src/cjk/src/text.ts";
import * as bpe from "./bpe.ts";
import * as graph from "./graph.ts";
import * as pinyinGraph from "./pinyin_graph.ts";

const ROOT = graph.ROOT;

const KEYLAYOUTS = [
  join(ROOT, "src/cjk/iso_odvorak.keylayout"),
  join(ROOT, "outputs/keylayouts/iso_odvorak.keylayout"),
];

const CHAR_DB = join(ROOT, "data/char_db.csv");
const EXPECTED_CHAR_DB_ROWS = 24802;

// Longest input needed to type any char. Lower this as shortcuts improve.
const MAX_INPUT_LEN = 14;

const rel = (p: string) => relative(ROOT, p);

/** Values that occur more than once, in first-seen order. */
function dupes<T>(xs: T[]): T[] {
  const counts = new Map<T, number>();
  for (const x of xs) counts.set(x, (counts.get(x) ?? 0) + 1);
  return [...counts].filter(([, n]) => n > 1).map(([x]) => x);
}

/** Python-style repr of a list of number pairs, e.g. [(1, 2), (3, 4)]. */
const pairs = (xs: [number, number][]) => "[" + xs.map(([a, b]) => `(${a}, ${b})`).join(", ") + "]";

interface Element {
  tag: string;
  attrs: Map<string, string>;
  children: Element[];
}

/** Element and all its descendants with this tag, in document order. */
function* iter(el: Element, tag: string): Generator<Element> {
  if (el.tag === tag) yield el;
  for (const child of el.children) yield* iter(child, tag);
}

const ENTITIES: Record<string, string> = { lt: "<", gt: ">", amp: "&", quot: '"', apos: "'" };

function decodeAttr(raw: string): string {
  return raw.replace(/\r\n|[\t\n\r]/g, " ").replace(/&(#[xX][0-9A-Fa-f]+|#\d+|\w+);/g, (m, ref: string) => {
    if (ref[0] === "#") return String.fromCodePoint(ref[1] === "x" || ref[1] === "X" ? parseInt(ref.slice(2), 16) : parseInt(ref.slice(1), 10));
    if (ref in ENTITIES) return ENTITIES[ref];
    throw new Error(`undefined entity ${m}`);
  });
}

/** Just enough of an XML parser for keylayouts: elements and attributes. */
function parseXml(text: string): Element {
  const stack: Element[] = [];
  let root: Element | undefined;
  const token = /<!--[\s\S]*?-->|<\?[\s\S]*?\?>|<!\[CDATA\[[\s\S]*?\]\]>|<\/([^\s>]+)\s*>|<([^\s/>!?]+)((?:\s+[^\s=/>]+\s*=\s*(?:"[^"]*"|'[^']*'))*)\s*(\/?)>|<|[^<]+/g;
  for (const m of text.matchAll(token)) {
    const [all, close, open, attrText, selfClose] = m;
    if (close) {
      const el = stack.pop();
      if (!el || el.tag !== close) throw new Error(`mismatched tag </${close}> at ${m.index}`);
    } else if (open) {
      const attrs = new Map<string, string>();
      for (const a of attrText.matchAll(/([^\s=/>]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) {
        if (attrs.has(a[1])) throw new Error(`duplicate attribute ${a[1]} at ${m.index}`);
        attrs.set(a[1], decodeAttr(a[2] ?? a[3]));
      }
      const el: Element = { tag: open, attrs, children: [] };
      if (stack.length) stack[stack.length - 1].children.push(el);
      else if (root) throw new Error(`junk after document element at ${m.index}`);
      else root = el;
      if (!selfClose) stack.push(el);
    } else if (all === "<") {
      throw new Error(`not well-formed at ${m.index}`);
    } else if (!all.startsWith("<") && !stack.length && all.trim()) {
      throw new Error(`text outside the document element at ${m.index}`);
    }
  }
  if (!root || stack.length) throw new Error("unclosed element");
  return root;
}

function parseKeylayout(path: string): Element {
  // Keylayouts are XML 1.1 and use control-character refs (&#x0008; etc.)
  // that XML 1.0 parsers reject, so swap those for a placeholder first.
  let text = readFileSync(path, "utf-8");
  text = text.replace('<?xml version="1.1"', '<?xml version="1.0"');
  text = text.replace(/&#([xX][0-9A-Fa-f]+|\d+);/g, (m, s: string) => {
    const cp = s[0] === "x" || s[0] === "X" ? parseInt(s.slice(1), 16) : parseInt(s, 10);
    return cp < 0x20 || cp === 0x7f ? "" : m;
  });
  text = text.replace(/<!DOCTYPE[^>]*>/, "");
  return parseXml(text);
}

/** Static checks for the things that make macOS silently reject a layout. */
function checkKeylayout(path: string): void {
  const root = parseKeylayout(path);
  assert.equal(root.tag, "keyboard");

  const modifierIds = new Set([...iter(root, "modifierMap")].map(m => m.attrs.get("id")));
  const keymapsetIds = [...iter(root, "keyMapSet")].map(k => k.attrs.get("id"));
  assert.equal(keymapsetIds.length, new Set(keymapsetIds).size, "duplicate keyMapSet id");

  for (const layout of iter(root, "layout")) {
    assert.ok(keymapsetIds.includes(layout.attrs.get("mapSet")), "layout references unknown mapSet");
    assert.ok(modifierIds.has(layout.attrs.get("modifiers")), "layout references unknown modifierMap");
  }

  for (const mm of iter(root, "modifierMap")) {
    const indexes = [...iter(mm, "keyMapSelect")].map(s => s.attrs.get("mapIndex"));
    assert.equal(indexes.length, new Set(indexes).size, `duplicate keyMapSelect in ${mm.attrs.get("id")}`);
    assert.ok(indexes.includes(mm.attrs.get("defaultIndex")), `defaultIndex missing in ${mm.attrs.get("id")}`);
  }

  const actions = [...iter(root, "action")];
  const dupActions = dupes(actions.map(a => a.attrs.get("id")));
  assert.ok(!dupActions.length, `duplicate action ids: ${JSON.stringify(dupActions.slice(0, 10))}`);
  const actionIds = new Set(actions.map(a => a.attrs.get("id")));

  const maxout = parseInt(root.attrs.get("maxout") ?? "0", 10);
  const tooLong: string[] = [];

  for (const kms of iter(root, "keyMapSet")) {
    const kmIndexes = [...iter(kms, "keyMap")].map(k => k.attrs.get("index"));
    assert.equal(kmIndexes.length, new Set(kmIndexes).size, `duplicate keyMap index in ${kms.attrs.get("id")}`);
    for (const km of iter(kms, "keyMap")) {
      const dupCodes = dupes([...iter(km, "key")].map(k => k.attrs.get("code")));
      assert.ok(!dupCodes.length, `duplicate key codes in keyMap ${km.attrs.get("index")}: ${JSON.stringify(dupCodes)}`);
      for (const key of iter(km, "key")) {
        const output = key.attrs.get("output"), action = key.attrs.get("action");
        const hasInline = key.children.some(c => c.tag === "action");
        assert.equal(Number(output !== undefined) + Number(action !== undefined) + Number(hasInline), 1,
                     `key ${key.attrs.get("code")} in keyMap ${km.attrs.get("index")} needs exactly one of output/action`);
        if (action !== undefined) {
          assert.ok(actionIds.has(action), `key ${key.attrs.get("code")} references missing action '${action}'`);
        }
        if (output !== undefined && cpLen(output) > maxout) tooLong.push(output);
      }
    }
  }

  for (const action of actions) {
    const id = action.attrs.get("id");
    const dupStates = dupes([...iter(action, "when")].map(w => w.attrs.get("state")));
    assert.ok(!dupStates.length, `action '${id}' has duplicate when-states ${JSON.stringify(dupStates)}`);
    for (const w of iter(action, "when")) {
      const output = w.attrs.get("output");
      assert.ok(output !== undefined || w.attrs.has("next"), `action '${id}' when '${w.attrs.get("state")}' has no output/next`);
      if (output !== undefined && cpLen(output) > maxout) tooLong.push(output);
    }
  }
  assert.ok(!tooLong.length, `outputs longer than maxout=${maxout}: ${JSON.stringify(tooLong.slice(0, 10))}`);

  const terminators = [...iter(root, "terminators")].flatMap(t => [...iter(t, "when")].map(w => w.attrs.get("state")));
  const dupTerms = dupes(terminators);
  assert.ok(!dupTerms.length, `duplicate terminator states: ${JSON.stringify(dupTerms)}`);
}

describe("KeylayoutStructureTest", () => {
  for (const path of KEYLAYOUTS) test(`keylayout=${rel(path)}`, () => checkKeylayout(path));
});

const TIS_PROBE = `
import Carbon
let list = TISCreateInputSourceList(nil, true).takeRetainedValue() as! [TISInputSource]
for src in list {
    if let p = TISGetInputSourceProperty(src, kTISPropertyInputSourceID) {
        print(Unmanaged<CFString>.fromOpaque(p).takeUnretainedValue())
    }
}
`;

const hasSwift = process.platform === "darwin" && spawnSync("which", ["swift"]).status === 0;
const sleep = (ms: number) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);

/** Installs a uniquely-named copy into ~/Library/Keyboard Layouts and checks
macOS registers it. macOS drops unparseable layouts silently, so absence = rejected. */
function probeKeylayout(path: string): void {
  const name = `OneboardTest${process.pid}`;
  let text = readFileSync(path, "utf-8");
  text = text.replace(/(<keyboard\b[^>]*?)\bid="-?\d+"/, (_, head) => `${head}id="-${20000 + process.pid % 9000}"`);
  text = text.replace(/(<keyboard\b[^>]*?)\bname="[^"]*"/, (_, head) => `${head}name="${name}"`);

  const dest = join(homedir(), "Library/Keyboard Layouts", `${name}.keylayout`);
  const expectedId = `org.unknown.keylayout.${name}`;
  const tmp = mkdtempSync(join(tmpdir(), "oneboard-"));
  try {
    const script = join(tmp, "probe.swift");
    writeFileSync(script, TIS_PROBE);
    writeFileSync(dest, text);
    let found = false;
    for (let i = 0; i < 10; i++) {
      const out = spawnSync("swift", [script], { encoding: "utf-8", timeout: 120_000 });
      assert.equal(out.status, 0, out.stderr);
      if (out.stdout.split(/\s+/).includes(expectedId)) {
        found = true;
        break;
      }
      sleep(1000);
    }
    assert.ok(found, `macOS did not register ${basename(path)} (rejected as invalid)`);
  } finally {
    rmSync(dest, { force: true });
    rmSync(tmp, { recursive: true, force: true });
  }
}

describe("KeylayoutMacOSLoadTest", {
  skip: !hasSwift ? "needs macOS + swift" : process.env.SKIP_TIS ? "SKIP_TIS set" : false,
}, () => {
  for (const path of KEYLAYOUTS) test(`keylayout=${rel(path)}`, () => probeKeylayout(path));
});

describe("CharDbTest", () => {
  test("row count", () => {
    const sinograms = loadSinograms(CHAR_DB);
    assert.equal(sinograms.length, EXPECTED_CHAR_DB_ROWS);
    const chars = sinograms.map(s => s.output);
    assert.equal(new Set(chars).size, chars.length, "duplicate characters in char_db");
  });
});

describe("SmolDictTest", () => {
  test("longest input", () => {
    const shortest = graph.shortestKeys();
    const longest = Math.max(...shortest.values());
    const worst = [...shortest].filter(([, n]) => n === longest).map(([c]) => c);
    const histogram = new Map<number, number>();
    for (const n of shortest.values()) histogram.set(n, (histogram.get(n) ?? 0) + 1);
    console.error(`\nlongest input: ${longest} keys (${worst.join("")}); ` +
                  `logical limit: ${graph.logicalLimit(shortest.size)} keys; ` +
                  `key length -> chars: ${pairs([...histogram].sort((a, b) => a[0] - b[0]))}`);
    const codes = graph.shortestCodes();
    for (const cap of [5, 6]) {
      const branches = graph.branchesPast(codes, cap);
      const groups = [...branches.values()];
      const leaves = groups.reduce((s, cs) => s + cs.length, 0);
      const sizes = new Map<number, number>();
      for (const cs of groups) sizes.set(cs.length, (sizes.get(cs.length) ?? 0) + 1);
      const biggest = [...branches].sort((a, b) => b[1].length - a[1].length).slice(0, 5);
      const shared = groups.filter(cs => cs.length > 1);
      console.error(`if keys stopped at ${cap}: ${branches.size} branches, ${leaves} leaf chars ` +
                    `(${shared.reduce((s, cs) => s + cs.length, 0)} in ${shared.length} branches that need a choice; ` +
                    `${shared.reduce((s, cs) => s + cs.length - 1, 0)} chars to disambiguate if one per branch keeps the prefix); ` +
                    `branch size -> count: ${pairs([...sizes].sort((a, b) => a[0] - b[0]))}; biggest: ` +
                    biggest.map(([p, cs]) => `${p}… ${cs.length} (${cs.slice(0, 6).join("")})`).join(", "));
    }
    console.error("graphs: " + graph.buildGraphs().map(rel).join(", "));
    assert.ok(longest <= MAX_INPUT_LEN, `chars needing ${longest} keys: ${JSON.stringify(worst)}`);
  });
});

describe("DictCoverageTest", () => {
  const rows = readCsv(CHAR_DB).rows;
  const typeable = (dict: string) =>
    new Set(readFileSync(join(ROOT, "outputs/dicts", dict), "utf-8").split("\n").map(line => line.split("\t")[1]));

  for (const dict of ["smol_dict.txt", "stroke_dict.txt"]) {
    test(`common chars in ${dict}`, () => {
      const inDict = typeable(dict);
      assert.deepEqual([...commonChars(rows)].filter(char => !inDict.has(char)), []);
    });
  }

  test("keys keep a first key that isn't a layout marker", () => {
    const smol = new Map(lines(readFileSync(join(ROOT, "outputs/dicts/smol_dict.txt"), "utf-8"))
      .map(line => line.split("\t")).map(([key, char]) => [char, key]));
    const firstKeys: [string, string][] = [["是", "b"], ["我", "/"], ["方", "-"], ["力", "p"], ["门", "u"]];
    for (const [char, first] of firstKeys) assert.ok(smol.get(char)!.startsWith(first), char);
  });

  test("耂 types as t/, but ⿱丿土 stays /t", () => {
    const smol = new Map(lines(readFileSync(join(ROOT, "outputs/dicts/smol_dict.txt"), "utf-8"))
      .map(line => line.split("\t")).map(([key, char]) => [char, key]));
    assert.ok(smol.get("者")!.startsWith("t/b"));
    assert.ok(smol.get("廷")!.includes("/t"));
  });

  test("弓 types as c1, on its own and inside other chars", () => {
    const smol = new Map(lines(readFileSync(join(ROOT, "outputs/dicts/smol_dict.txt"), "utf-8"))
      .map(line => line.split("\t")).map(([key, char]) => [char, key]));
    assert.equal(smol.get("弓"), "c1");
    assert.ok(smol.get("弦")!.startsWith("c1"));
  });

  test("stroke_dict is purely the five stroke keys", () => {
    const keys = lines(readFileSync(join(ROOT, "outputs/dicts/stroke_dict.txt"), "utf-8")).map(line => line.split("\t")[0]);
    assert.deepEqual(keys.filter(key => !/^[=l/\\v]+$/.test(key)), []);
  });

  test("丩 starts with 1, separating 叫 from 叩", () => {
    const smol = new Map(lines(readFileSync(join(ROOT, "outputs/dicts/smol_dict.txt"), "utf-8"))
      .map(line => line.split("\t")).map(([key, char]) => [char, key]));
    assert.notEqual(smol.get("叫"), smol.get("叩"));
    assert.ok(smol.get("叫")!.includes("1"));
  });

  test("几's short form and 乙 use 1 to break their clashes", () => {
    const smol = lines(readFileSync(join(ROOT, "outputs/dicts/smol_dict.txt"), "utf-8")).map(line => line.split("\t"));
    const key = (char: string) => smol.find(([, c]) => c === char)![0];
    for (const [a, b] of [["仿", "伉"], ["沉", "沈"], ["防", "阬"], ["钇", "钆"]]) assert.notEqual(key(a), key(b));
  });

  test("来 types as 一 then 米", () => {
    const smol = new Map(lines(readFileSync(join(ROOT, "outputs/dicts/smol_dict.txt"), "utf-8"))
      .map(line => line.split("\t")).map(([key, char]) => [char, key]));
    assert.ok(smol.get("来")!.startsWith("=8"));
  });

  test("其 types as h38, on its own and inside other chars", () => {
    const smol = new Map(lines(readFileSync(join(ROOT, "outputs/dicts/smol_dict.txt"), "utf-8"))
      .map(line => line.split("\t")).map(([key, char]) => [char, key]));
    assert.equal(smol.get("其"), "h38");
    assert.ok(smol.get("期")!.startsWith("h38"));
  });

  test("直 and 真 type as 十, 目 then 一", () => {
    const smol = new Map(lines(readFileSync(join(ROOT, "outputs/dicts/smol_dict.txt"), "utf-8"))
      .map(line => line.split("\t")).map(([key, char]) => [char, key]));
    assert.ok(smol.get("直")!.startsWith("0e"));
    assert.ok(smol.get("真")!.startsWith("0e"));
    assert.ok(![...smol.keys()].some(char => smol.get(char)!.includes("0n=3")));
  });

  test("ス ends in 丶, not 丨", () => {
    const smol = new Map(lines(readFileSync(join(ROOT, "outputs/dicts/dict.txt"), "utf-8"))
      .map(line => line.split("\t")).map(([key, char]) => [char, key]));
    assert.ok(smol.get("经")!.startsWith("wiv\\"));
  });

  test("the h family is plain h inside chars, but keeps its ' on its own", () => {
    const smol = lines(readFileSync(join(ROOT, "outputs/dicts/smol_dict.txt"), "utf-8")).map(line => line.split("\t"));
    const keysOf = (char: string) => smol.filter(([, c]) => c === char).map(([key]) => key);
    assert.deepEqual(keysOf("廾"), ["h'"]);
    assert.deepEqual(keysOf("䒑"), ["h'"]);
    assert.deepEqual(smol.filter(([key]) => key === "h").map(([, c]) => c).sort(), ["丌", "卄", "艹"].sort());
    const withH = rows.filter(r => /廾|䒑/.test(r.composition)).map(r => r.character);
    assert.deepEqual(withH.filter(char => keysOf(char).some(key => key.includes("h'"))), []);
  });

  test("也 types as vlv, on its own and inside other chars", () => {
    const keys = new Map(lines(readFileSync(join(ROOT, "outputs/dicts/dict.txt"), "utf-8"))
      .map(line => line.split("\t")).map(([key, char]) => [char, key]));
    assert.equal(keys.get("也"), "vlv");
    for (const char of ["他", "地", "她", "池", "施"]) assert.ok(keys.get(char)!.includes("vlv"), char);
  });

  test("every entry's comment is its smol_dict key", () => {
    const parse = (dict: string) => lines(readFileSync(join(ROOT, "outputs/dicts", dict), "utf-8")).map(line => line.split("\t"));
    const smol = new Map(parse("smol_dict.txt").map(([key, char]) => [char, key]));
    const full = new Map(parse("dict.txt").map(([key, char]) => [char, key]));
    assert.deepEqual(parse("smol_dict.txt").filter(([key, , , comment]) => comment !== key), []);
    const strokeComment = (char: string, key: string) => {
      const [short, whole] = [smol.get(char), full.get(char)];
      return short === undefined ? key : short === whole ? short : `${short} → ${whole}`;
    };
    assert.deepEqual(parse("stroke_dict.txt").filter(([key, char, , comment]) => comment !== strokeComment(char, key)), []);
  });

  test("玉 is 王 then 丶, on its own and inside other chars", () => {
    const keys = new Map(lines(readFileSync(join(ROOT, "outputs/dicts/dict.txt"), "utf-8"))
      .map(line => line.split("\t")).map(([key, char]) => [char, key]));
    assert.equal(keys.get("玉"), "j=\\");
    assert.ok(keys.get("国")!.includes("j=\\"));
  });

  test("产 is 立 then 丿", () => {
    const keys = new Map(lines(readFileSync(join(ROOT, "outputs/dicts/dict.txt"), "utf-8"))
      .map(line => line.split("\t")).map(([key, char]) => [char, key]));
    assert.equal(keys.get("产"), "-h/");
    assert.ok(keys.get("铲")!.includes("-h/"));
  });

  test("layout symbols never leak into keys", () => {
    const keys = lines(readFileSync(join(ROOT, "outputs/dicts/dict.txt"), "utf-8")).map(line => line.split("\t")[0]);
    assert.deepEqual(keys.filter(key => /[\u2ff0-\u2fff]/.test(key)), []);
    assert.ok(lines(readFileSync(join(ROOT, "outputs/dicts/dict.txt"), "utf-8")).some(line => line.startsWith("/wi\t系\t")));
  });

  test("充 starts with 亠, not 一", () => {
    const keys = new Map(lines(readFileSync(join(ROOT, "outputs/dicts/dict.txt"), "utf-8"))
      .map(line => line.split("\t")).map(([key, char]) => [char, key]));
    assert.equal(keys.get("充"), "-dy");
    assert.equal(keys.get("统"), "wi-dy");
  });

  test("覀 is 一 then 皿", () => {
    const keys = new Map(lines(readFileSync(join(ROOT, "outputs/dicts/dict.txt"), "utf-8"))
      .map(line => line.split("\t")).map(([key, char]) => [char, key]));
    assert.equal(keys.get("要"), "=nhz");
    assert.ok(![...keys.values()].some(key => key.includes("=n8=")));
  });

  test("成 types as r5a, on its own and inside other chars", () => {
    const keys = new Map(lines(readFileSync(join(ROOT, "outputs/dicts/dict.txt"), "utf-8"))
      .map(line => line.split("\t")).map(([key, char]) => [char, key]));
    assert.equal(keys.get("成"), "r5a");
    assert.ok(keys.get("城")!.includes("r5a"));
  });

  test("民 starts with コ", () => {
    const keys = new Map(lines(readFileSync(join(ROOT, "outputs/dicts/dict.txt"), "utf-8"))
      .map(line => line.split("\t")).map(([key, char]) => [char, key]));
    assert.equal(keys.get("民"), "cv7");
    for (const char of ["眠", "泯", "岷"]) assert.ok(keys.get(char)!.includes("cv7"), char);
  });

  test("重 is hardcoded to /=bt", () => {
    const keys = new Map(lines(readFileSync(join(ROOT, "outputs/dicts/dict.txt"), "utf-8"))
      .map(line => line.split("\t")).map(([key, char]) => [char, key]));
    assert.equal(keys.get("重"), "/=bt");
  });

  test("亦 is 亠, 丿, 丨 then 八", () => {
    const keys = new Map(lines(readFileSync(join(ROOT, "outputs/dicts/dict.txt"), "utf-8"))
      .map(line => line.split("\t")).map(([key, char]) => [char, key]));
    assert.ok(keys.get("湾")!.startsWith("3-/l8"));
    assert.ok(![...keys.values()].some(key => key.includes("-/ll\\")));
  });

  test("亦 and 赤 put 丿 before 小", () => {
    const keys = new Map(lines(readFileSync(join(ROOT, "outputs/dicts/dict.txt"), "utf-8"))
      .map(line => line.split("\t")).map(([key, char]) => [char, key]));
    assert.equal(keys.get("亦"), "-/w");
    assert.equal(keys.get("赤"), "t/w");
  });

  test("i only appears in radical abbreviations", () => {
    const starts = RADICAL_ABBREVIATIONS.map(r => r.abbreviation[0]).join("").replace(/[\\\]^-]/g, "\\$&");
    // Repeat compression can run up to the first key of an abbreviation: \\v/\\v/i -> \\v/2i.
    const stray = new RegExp(`(^|[^${starts}2"])i`);
    for (const dict of ["dict.txt", "smol_dict.txt", "stroke_dict.txt"]) {
      const keys = lines(readFileSync(join(ROOT, "outputs/dicts", dict), "utf-8")).map(line => line.split("\t")[0]);
      assert.deepEqual(keys.filter(key => stray.test(key)), [], dict);
    }
  });

  test("radical abbreviations are Kangxi radicals, end in i, and reach their variants", () => {
    const tokens = readCsv(join(ROOT, "data/token_db.csv")).rows;
    for (const { radical, code, abbreviation } of RADICAL_ABBREVIATIONS) {
      assert.ok(KANGXI_RADICALS.includes(radical), radical);
      assert.ok(tokens.some(t => t.character === radical && t.encoding.replace(/[VABST]/g, "") === code), radical);
      assert.match(abbreviation, /^.i$/);
    }
    const keys = new Map(lines(readFileSync(join(ROOT, "outputs/dicts/dict.txt"), "utf-8"))
      .map(line => line.split("\t")).map(([key, char]) => [char, key]));
    for (const [char, key] of [["金", "ai"], ["糸", "wi"], ["虫", "oi"], ["竹", "fi"], ["魚", "9iT"], ["鱼", "9i"], ["鳥", "/iT"], ["鸟", "/i"], ["龍", "riT"], ["龙", "ri"], ["戊", "rva"], ["鹿", "7i"], ["鼠", "ci"], ["隹", "ji"], ["雨", "4i"], ["舟", "gi"], ["酉", "yi"], ["髟", "3i"], ["齒", "uiT"], ["齿", "ui"], ["食", "li"], ["飠", "liT"], ["饣", "li"], ["饭", "li//4"], ["虍", "vi"], ["豸", "\\i"], ["革", "hi"], ["麻", "mi"], ["磨", "miro"], ["骨", "ni"], ["鞫", "hi9k"], ["莤", "hyi"], ["系", "/wi"]]) assert.equal(keys.get(char), key);
    for (const char of ["钟", "经", "红", "级", "细"]) assert.ok(/^[aw]i/.test(keys.get(char)!), char);
    for (const key of keys.values()) assert.ok(!/ajh|vdw|of\\/.test(key), key);
  });

  test("only the variants that need it keep ' in the output", () => {
    const keys = new Map(lines(readFileSync(join(ROOT, "outputs/dicts/dict.txt"), "utf-8"))
      .map(line => line.split("\t")).map(([key, char]) => [char, key]));
    for (const [char, key] of [["力", "p'"], ["由", "6'"], ["夂", "9\\'"], ["已", "cv'"], ["巳", "cv''"], ["廾", "h'"]]) assert.equal(keys.get(char), key);
    for (const [char, key] of [["了", "vl"], ["亅", "l"], ["𬺰", "0"], ["𰀁", "j"], ["半", "8j"], ["石", "ro"], ["右", "r'o"], ["左", "r'r="], ["丆", "r"], ["𠂇", "r'"]]) assert.equal(keys.get(char), key);
    assert.ok(rows.some(r => r.encoding.includes("vl'")), "the intermediate db keeps its marks");
  });

  test("斗 types as 丶丶 then 十 everywhere", () => {
    const keys = new Map(lines(readFileSync(join(ROOT, "outputs/dicts/dict.txt"), "utf-8"))
      .map(line => line.split("\t")).map(([key, char]) => [char, key]));
    assert.equal(keys.get("斗"), "\\\\0");
    for (const char of ["枓", "科", "料", "抖"]) assert.ok(keys.get(char)!.includes("\\\\0"), char);
  });

  test("田 is 6 and 由 is 6'", () => {
    const keys = new Map(lines(readFileSync(join(ROOT, "outputs/dicts/dict.txt"), "utf-8"))
      .map(line => line.split("\t")).map(([key, char]) => [char, key]));
    assert.equal(keys.get("田"), "6");
    assert.equal(keys.get("由"), "6'");
  });

  test("traditional chars with no T of their own still differ from their simplified partner", () => {
    const keys = new Map(lines(readFileSync(join(ROOT, "outputs/dicts/dict.txt"), "utf-8"))
      .map(line => line.split("\t")).map(([key, char]) => [char, key]));
    for (const [simplified, traditional] of [["镜", "鏡"], ["针", "針"], ["预", "預"], ["说", "説"]]) {
      assert.ok(!keys.get(simplified)!.endsWith("T"), simplified);
      assert.ok(keys.get(traditional)!.endsWith("T"), traditional);
    }
    assert.ok(!keys.get("言")!.endsWith("T"));
  });

  test("only traditional chars are marked", () => {
    for (const dict of ["dict.txt", "smol_dict.txt", "stroke_dict.txt"]) {
      const keys = lines(readFileSync(join(ROOT, "outputs/dicts", dict), "utf-8")).map(line => line.split("\t")[0]);
      assert.deepEqual(keys.filter(key => key.includes("S")), [], dict);
    }
  });

  test("vv types as 5, but keeps vi whole", () => {
    const keys = new Map(lines(readFileSync(join(ROOT, "outputs/dicts/dict.txt"), "utf-8"))
      .map(line => line.split("\t")).map(([key, char]) => [char, key]));
    assert.equal(keys.get("阝"), "5l");
    assert.ok(![...keys.values()].some(key => /vv(?!i)/.test(key)));
  });

  test("=v merges into 7", () => {
    const parsed = lines(readFileSync(join(ROOT, "outputs/dicts/dict.txt"), "utf-8")).map(line => line.split("\t"));
    assert.deepEqual(parsed.filter(([key]) => /=v(?!i)/.test(key)), []);
    assert.deepEqual(parsed.filter(([key]) => key === "7").map(([, char]) => char).sort(), ["七", "匚", "匕"].sort());
    assert.ok(parsed.some(([key, char]) => key === "7a" && char === "戈"));
  });

  test("器 is 大 in the middle, but 哭 keeps 犬", () => {
    const keys = new Map(lines(readFileSync(join(ROOT, "outputs/dicts/dict.txt"), "utf-8"))
      .map(line => line.split("\t")).map(([key, char]) => [char, key]));
    assert.equal(keys.get("器"), "ooqoo");
    assert.equal(keys.get("哭"), "oo/p");
  });

  test("every smol_dict key starts its full key, and only clashing chars share one", () => {
    const parse = (dict: string) => lines(readFileSync(join(ROOT, "outputs/dicts", dict), "utf-8")).map(line => line.split("\t"));
    const full = new Map(parse("dict.txt").map(([key, char]) => [char, key]));
    const fullCount = new Map<string, number>();
    for (const key of full.values()) fullCount.set(key, (fullCount.get(key) ?? 0) + 1);
    const smolCount = new Map<string, number>();
    for (const [key, char] of parse("smol_dict.txt")) {
      const body = key.replace(/T$/, ""), whole = full.get(char)!;
      assert.ok(whole.replace(/T$/, "").startsWith(body) && key.endsWith("T") === whole.endsWith("T"), `${char}: ${key} vs ${whole}`);
      smolCount.set(key, (smolCount.get(key) ?? 0) + 1);
    }
    assert.equal([...smolCount.values()].filter(n => n > 1).length, [...fullCount.values()].filter(n => n > 1).length);
  });

  test("\\n merges into u", () => {
    const keys = lines(readFileSync(join(ROOT, "outputs/dicts/dict.txt"), "utf-8")).map(line => line.split("\t")[0]);
    assert.deepEqual(keys.filter(key => /\\n(?!i)/.test(key)), []);
  });

  test("v/ merges into p", () => {
    const parsed = lines(readFileSync(join(ROOT, "outputs/dicts/dict.txt"), "utf-8")).map(line => line.split("\t"));
    assert.deepEqual(parsed.filter(([key]) => /v\/(?!i)/.test(key)), []);
    assert.ok(parsed.some(([key, char]) => key === "p" && char === "刀"));
    assert.ok(parsed.some(([key, char]) => key === "r=p'" && char === "功"));
  });

  test("匕 is 7, and 方 and 万 end in p", () => {
    const keys = new Map(lines(readFileSync(join(ROOT, "outputs/dicts/dict.txt"), "utf-8"))
      .map(line => line.split("\t")).map(([key, char]) => [char, key]));
    for (const [char, key] of [["方", "-p"], ["万", "=p"], ["此", "ff7"]]) assert.equal(keys.get(char), key);
  });

  test("女 is z", () => {
    const keys = new Map(lines(readFileSync(join(ROOT, "outputs/dicts/dict.txt"), "utf-8"))
      .map(line => line.split("\t")).map(([key, char]) => [char, key]));
    for (const [char, key] of [["女", "z"], ["好", "zvl="], ["她", "zvlv"]]) assert.equal(keys.get(char), key);
  });

  test("牛 on the left is f0", () => {
    const keys = new Map(lines(readFileSync(join(ROOT, "outputs/dicts/dict.txt"), "utf-8"))
      .map(line => line.split("\t")).map(([key, char]) => [char, key]));
    for (const char of ["牾", "物", "牧", "牲", "特"]) assert.ok(keys.get(char)!.startsWith("f0"), char);
  });

  test("4o (言) merges into k", () => {
    const keys = new Map(lines(readFileSync(join(ROOT, "outputs/dicts/dict.txt"), "utf-8"))
      .map(line => line.split("\t")).map(([key, char]) => [char, key]));
    assert.equal(keys.get("言"), "k");
    assert.ok(![...keys.values()].some(key => /4o(?!i)/.test(key)));
  });

  test("only ㇉, 乙 and 几 type as 1", () => {
    const hasBend = new Set(rows.filter(r => /㇉|弓|⿰𠄌丨|糹乛丨|乙|几/u.test(r.composition)).map(r => r.character));
    const smol = lines(readFileSync(join(ROOT, "outputs/dicts/smol_dict.txt"), "utf-8")).map(line => line.split("\t"));
    assert.deepEqual(smol.filter(([key, char]) => key.includes("1") && !hasBend.has(char) && char !== "弓").map(([, char]) => char), []);
  });

  test("己, 已 and 巳 are c, then v by how far the last stroke rises", () => {
    const smol = lines(readFileSync(join(ROOT, "outputs/dicts/smol_dict.txt"), "utf-8")).map(line => line.split("\t"));
    const keysOf = (char: string) => smol.filter(([, c]) => c === char).map(([key]) => key);
    assert.deepEqual(keysOf("己"), ["cv"]);
    assert.deepEqual(keysOf("已"), ["cv'"]);
    assert.deepEqual(keysOf("巳"), ["cv''"]);
    assert.ok(keysOf("侯")[0].includes("c"));
  });

  test("stroke_dict covers char_db", () => {
    const inDict = typeable("stroke_dict.txt");
    // Not sinograms, so they have no strokes: a bopomofo and a katakana component.
    assert.deepEqual(rows.map(r => r.character).filter(char => !inDict.has(char)), ["ㄣ", "ユ"]);
  });

  for (const dict of ["smol_dict.txt", "stroke_dict.txt"]) {
    test(`${dict} is sorted by key`, () => {
      const keys = lines(readFileSync(join(ROOT, "outputs/dicts", dict), "utf-8")).map(line => line.split("\t")[0]);
      assert.ok(keys.every((key, i) => i === 0 || cmp(keys[i - 1], key) <= 0));
    });
  }
});

describe("InstallDictTest", () => {
  // Two dictionaries with unknown fields, built by hand: id = 1, name = 3, entries = 4.
  const string = (field: number, s: string) => Buffer.concat([Buffer.from([field * 8 + 2, Buffer.byteLength(s)]), Buffer.from(s)]);
  const message = (field: number, parts: Buffer[]) => {
    const body = Buffer.concat(parts);
    return Buffer.concat([Buffer.from([field * 8 + 2, body.length]), body]);
  };
  const keep = message(2, [Buffer.from([0x08, 7]), string(3, "keep"), message(4, [string(1, "k"), string(2, "K"), Buffer.from([0x28, 1])])]);
  const swap = message(2, [Buffer.from([0x08, 9]), string(3, "swap"), message(4, [string(1, "o"), string(2, "O"), Buffer.from([0x28, 1])])]);
  const db = Buffer.concat([keep, swap, Buffer.from([0x50, 3])]);

  test("replaces one dictionary and keeps every other byte", () => {
    const entries = parseDictFile("n\t是\t名詞\tb=f\nm\t我\t名詞\n");
    const updated = replaceEntries(db, "swap", entries);
    const dictionaries = readDictionaries(updated);
    assert.deepEqual(dictionaries.get("swap"), entries);
    assert.deepEqual(dictionaries.get("keep"), [{ key: "k", value: "K", comment: "", pos: 1 }]);
    assert.ok(updated.subarray(0, keep.length).equals(keep));
    assert.ok(updated.subarray(-2).equals(Buffer.from([0x50, 3])), "unknown top-level field dropped");
  });

  test("refuses a dictionary that doesn't exist", () => {
    assert.throws(() => replaceEntries(db, "missing", []), /expected one dictionary/);
  });

  test("refuses malformed dict lines", () => {
    assert.throws(() => parseDictFile("key-only\n"), /malformed/);
    assert.throws(() => parseDictFile("k\tv\t動詞\n"), /malformed/);
  });
});

describe("PinyinTest", () => {
  test("pinyin graph", () => {
    const [path, bad] = pinyinGraph.buildGraph();
    console.error(`\ngraph: ${rel(path)} (${bad.length} unparseable readings: ` +
                  `${[...new Set(bad)].sort(cmp).join(", ")})`);
    assert.ok(existsSync(path));
  });
});

describe("BpeTest", () => {
  test("bpe candidates", () => {
    const result = bpe.buildCandidates();
    console.error("\n" + bpe.report(result, 5));
    console.error(`lists: ${rel(bpe.SINGLES_OUT)}, ${rel(bpe.PAIRS_OUT)}`);
    assert.ok(result.proven, "best pair not provably optimal; raise bpe.POOL");
  });
});
