#!/usr/bin/env -S npx tsx
import { readFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { isIdc } from "../../src/cjk/sinograms.ts";
import { chars, isMain, lines, replaceFirst, reprDict } from "../../src/cjk/text.ts";
import type { Sinogram } from "../../src/cjk/types/types.tsx";

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };

function getText(html: string): string {
  return html.replace(/<[^>]*>/g, "").replace(/&(#[xX][0-9A-Fa-f]+|#\d+|\w+);/g, (m, ref: string) => {
    if (ref[0] === "#") {
      const isHex = ref[1] === "x" || ref[1] === "X";
      const codePoint = isHex ? parseInt(ref.slice(2), 16) : parseInt(ref.slice(1), 10);
      return String.fromCodePoint(codePoint);
    }
    return ENTITIES[ref] ?? m;
  });
}

function parseComposition(html: string): string | null {
  const match = html.match(/composition.*?<\/i>\s*<span[^>]*>(.*?)<\/span>/is);
  return match ? getText(match[1]) : null;
}

const seenChars = new Map<Sinogram, string | null>();
const decompositionSteps = new Map<Sinogram, string[]>();

const strokes: [Sinogram, string][] = [
  ["一", ".="], ["㇀", ".="],
  ["丿", "./"], ["㇒", "./"],
  ["丶", ".\\"], ["乀", ".\\"], ["㇏", ".\\"],
  ["丨", ".l"],
  ["亅", ".lA"],
  ["乙", ".sF"], ["乚", ".sI"], ["𠃋", ".sK"], ["㇇", ".sM"], ["𠄌", ".sO"],
  ["㇂", ".sG"], ["乛", ".sJ"], ["𠃌", ".sL"], ["㇉", ".sN"], ["㇈", ".sP"],
  ["⺄", ".sH"],
  ["𠃍", ".sA"], ["𠃊", ".sB"], ["ㄣ", ".sC"], ["㇍", ".sD"],
  ["㇡", ".sE"],
];
const shapes: [Sinogram, string][] = [
  ["二", ".2"], ["⺀", ".2B"], ["冫", ".2_"], ["丷", ".2|"], ["刂", "._2"], ["リ", ".2D"],
  ["彡", "./3"], ["三", ".=3"], ["𫶧", ".3"],
  ["氵", ".3_"], ["氺", ".|3"], ["水", ".3E"],
  ["覀", ".=4"], ["四", ".o8"], ["灬", ".4"], ["皿", ".nhA"], ["罒", ".nhB"], ["西", ".=4"],
  ["五", ".=5"], ["𫝀", ".5"],
  ["亠", ".6"],
  ["匕", ".7A"], ["七", ".7B"],
  ["八", ".8"],
  ["夕", ".9A"], ["九", ".9B"], ["夂", "./xA"], ["夊", "./xA"],
  ["十", ".+A"], ["𬺰", ".+B"],
  ["女", ".y"],
  ["片", ".k"], ["爿", ".k"], ["尢", ".k"], ["兂", ".k"],
  ["丆", ".rA"], ["𠂆", ".rB"], ["厂", ".rC"], ["𠂇", ".r|"],

  ["末", ".=m"], ["未", ".im"],
  ["申", ".bl"], ["甲", ".bi"],

  ["人", ".a"], ["𠆢", ".a|"], ["亻", ".a_"], ["儿", ".|a"],
  ["𠂉", ".aA"], ["入", ".aB"], ["癶", ".aC"],
  ["大", ".qB"], ["火", ".qA"],
  ["日", ".b"], ["⺜", ".b|"], ["曰", ".bB"],
  ["匚", ".c0"],
  ["コ", ".c"], ["ユ", ".c"], ["⺕", ".c="],
  ["厶", ".d"], ["龴", ".d|"],
  ["犭", ".e_"], ["豸", ".e`_"],
  ["豕", ".e"], ["𧰨", ".|e"],
  ["犬", ".e"],
  ["巳", ".eA"],
  ["卜", ".fA"], ["⺊", ".fB"], ["𰀁", ".=+A"], ["干", ".=+B"], ["𰀁", ".fC"],
  ["木", ".m"], ["朩", ".m"],
  ["冂", ".nA"], ["⺈", ".n|A"], ["冖", ".n|B"], ["勹", ".nB"], ["⺆", ".nC"], ["門", ".nD"], ["𠘨", ".nE"],
  ["几", ".nF"], ["门", ".\\nD`"],
  ["口", ".o"], ["囗", ".o0"],
  ["月", ".gA"], ["⺝", ".g_"], ["肉", ".gB"], ["⺼", ".gC"], ["目", ".gi"],

  ["貝", ".gi8`"], ["贝", ".gi8"],
  ["卄", ".h"], ["艹", ".h|"],
  ["䒑", ".h|B"],
  ["廾", ".hC"], ["丌", ".hD"],
  ["⻀", ".h|D"],
  ["工", ".i"],
  ["扌", ".j_"], ["手", ".jC"], ["于", ".jB"],
  ["尸", ".pA"], ["戶", ".ip"],
  ["力", ".pB"], ["刀", ".pC"],
  ["土", ".t"], ["𤣩", ".=t_"], ["王", ".=t"], ["龶", ".=t|"],
  ["田", ".u"], ["凵", ".u"],
  ["囬", ".u"],
  ["小", ".w"], ["𭕄", ".w|A"], ["⺌", ".w|B"],
  ["𧘇", ".|w"],
  ["心", ".wA"], ["忄", ".wA_"],
  ["乂", ".x"], ["㐅", ".x"],
  ["又", ".xB"],
  ["戈", ".xA/\\"], ["弋", ".xA\\\\"],
  ["了", ".z1"], ["𠄐", ".z2"],
];
const nonObviousDerivations: [Sinogram, string][] = [
  ["羽", ".cc"],
  ["耒", ".i=m"],
  ["聿", ".c=f"],
  ["臣", ".rlc6"],
  ["虫", ".od"],
  ["阝", ".zl"],
  ["骨", ".nsng"],
  ["𭃂", ".cl"],
  ["母", ".ss3"], ["毋", ".ss+"],
  ["北", ".2l7"],
  ["𦣝", ".clcl"],
  ["巿", ".=nl"], ["帀", ".=ni"],
];
const problematicComponents: [Sinogram, string][] = [
  ["㇯", ".iziz"],
  ["𣦵", ".fn="],
  ["𥬥", ".a\\a\\gi"],
  ["𦙍", "./sdg"],
  ["𭔰", ".=oh+\\"],
  ["𠔾", "./n2"],
  ["宅", ".in/7"],
  ["毛", "./=7"],
  ["𥘈", ".723"],
  ["𡕩", ".ox8"],
  ["肃", ".c+4"],
  ["𭥴", ".4+"],
  ["𠁁", ".*A"],
  ["亞", ".*A"],
  ["丱", ".*B"],
];

const stopChars = new Map<Sinogram, string>([
  ...strokes,
  ...shapes,
  ...nonObviousDerivations,
  ...problematicComponents,
]);

const dontPrint = new Set<string>();

async function fetchCharComposition(char: Sinogram): Promise<string | null> {
  if (seenChars.has(char)) return seenChars.get(char)!;

  const url = `https://en.wiktionary.org/wiki/${encodeURIComponent(char)}`;
  try {
    const resp = await fetch(url);
    const composition = parseComposition(await resp.text());
    seenChars.set(char, composition);
    return composition;
  } catch {
    seenChars.set(char, null);
    return null;
  }
}

async function decomposeChar(char: Sinogram, steps: string[] = []): Promise<[string, string]> {
  cache.set(char, "seen");

  if (stopChars.has(char)) return [stopChars.get(char)!, char];

  const composition = await fetchCharComposition(char);
  if (!composition) return [char, char];

  steps.push(`${char} → ${composition}`);

  const components = chars(composition).filter(c => !isIdc(c));
  const decomposedComponents: string[] = [];
  const treeComponents: string[] = [];

  for (const component of components) {
    if (component !== char && !stopChars.has(component)) {
      const [decompResult, treeResult] = await decomposeChar(component, steps);
      decomposedComponents.push(decompResult);
      treeComponents.push(treeResult);
    } else {
      decomposedComponents.push(stopChars.get(component) ?? component);
      treeComponents.push(component);
    }
  }

  let structure = composition;
  let treeStructure = composition;

  components.forEach((component, i) => {
    if (component !== char) {
      structure = replaceFirst(structure, component, decomposedComponents[i]);
      treeStructure = replaceFirst(treeStructure, component, treeComponents[i]);
    }
  });

  const combiningChars = chars(composition).filter(isIdc);
  if (combiningChars.length) {
    const combiner = combiningChars[0];
    if (treeComponents.length >= 1) treeStructure = `${combiner}(${treeComponents.join(",")})`;

    structure = chars(structure).filter(c => !dontPrint.has(c)).join("");
  }

  decompositionSteps.set(char, [...steps]);

  return [structure, treeStructure];
}

async function fetchChar(char: Sinogram): Promise<void> {
  let output: string;
  try {
    const [result, tree] = await decomposeChar(char);
    const steps = decompositionSteps.get(char) ?? [];
    const stepsStr = steps.length ? steps.join(" | ") : "No steps";
    output = `${char}\t${result}\t${tree}\t${stepsStr}`;
  } catch (e) {
    output = `${char}\tError: ${(e as Error).message}\t\t`;
  }

  console.log(output);
}

const cache = new Map<Sinogram, string>();

async function pool<T>(items: T[], workers: number, fn: (item: T) => Promise<void>): Promise<void> {
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(workers, items.length) }, async () => {
    while (next < items.length) await fn(items[next++]);
  }));
}

function sample<T>(items: T[], k: number): T[] {
  const pool = [...items];
  for (let i = 0; i < k; i++) {
    const j = i + Math.floor(Math.random() * (pool.length - i));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return pool.slice(0, k);
}

async function main(): Promise<void> {
  console.log(reprDict(stopChars));

  const { values: args, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      offset: { type: "string", short: "o" },
      "stop-chars": { type: "string" },
      "num-samples": { type: "string", short: "n" },
      random: { type: "boolean", short: "r", default: false },
    },
  });
  if (positionals.length !== 1) throw new Error("usage: analyze_from_wiktionary.ts [options] file");

  if (args["stop-chars"]) {
    for (const char of args["stop-chars"]) stopChars.set(char, char);
  }

  const rows = lines(readFileSync(positionals[0], "utf-8")).map(line => line.trim()).filter(Boolean);
  const allChars = rows.map(line => line.split("\t")).filter(parts => parts.length >= 2).map(parts => parts[1]);

  const nSamples = args["num-samples"] === undefined
    ? allChars.length
    : Math.min(parseInt(args["num-samples"], 10), allChars.length);

  const offset = args.offset === undefined ? 0 : parseInt(args.offset, 10);

  const selected = args.random ? sample(allChars, nSamples) : allChars.slice(offset, offset + nSamples);

  await pool(selected, 10, fetchChar);
}

if (isMain(import.meta)) await main();
