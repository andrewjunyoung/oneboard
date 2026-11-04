#!/usr/bin/env -S npx tsx
import { readFileSync, writeFileSync } from "node:fs";
import { isMain, linesKeepEnds, replaceAll, reprDict, strip } from "../../src/cjk/src/text.ts";

const subs = new Map<string, string>();
const overrides = new Set(["讠|訁"]);  // (char, analysis) pairs, joined with "|"
const isOverride = (char: string, analysis: string) => overrides.has(`${char}|${analysis}`);

/** arr[i], throwing like Python's IndexError when it's out of range. */
function at<T>(arr: T[], i: number): T {
  if (i >= arr.length) throw new RangeError("list index out of range");
  return arr[i];
}

function loadTokens(tokensFile: string): void {
  for (const line of linesKeepEnds(readFileSync(tokensFile, "utf-8"))) {
    const splitline = line.split("\t");
    const char = splitline[0];
    const newToken = strip(at(splitline, 2), "\n");
    subs.set(char, newToken);
  }
  console.log(reprDict(subs));
}

const composition = new Map([
  ["⿰", "_"],
  ["⿲", "__"],
  ["⿱", "|"],
  ["⿳", "||"],
  ["⿴", ")"],
  ["⿵", ")"],
  ["⿷", ")"],
  ["⿶", ")"],
  ["⿸", ")"],
  ["⿹", ")"],
  ["⿺", "_"],
  ["⿻", ")"],
]);

function reanalyze(s: string): string {
  const analyses = s.split("|");
  let analysis = at(analyses[0].split("→"), 1);
  for (const item of analyses.slice(1)) {
    const subChar = strip(item.split("→")[0], " ");
    const subAnalysis = strip(at(item.split("→"), 1), " ");
    if (isOverride(subChar, subAnalysis)) continue;
    analysis = replaceAll(analysis, subChar, subAnalysis);
  }
  return analysis;
}

function main(inputPath: string, outputPath: string, restructure = false): void {
  const outputLines: string[] = [];
  const inputLines = linesKeepEnds(readFileSync(inputPath, "utf-8"));

  inputLines.forEach((line, n) => {
    const splits = line.split("\t");
    if (["裏", "䦟"].includes(splits[0])) {
      outputLines.push(`skip: ${line}`);
      return;
    }
    try {
      let reanalysis = strip(at(splits, 3), "\n");
      const rawReanalysis = reanalyze(reanalysis);
      reanalysis = rawReanalysis;
      for (const [sub, token] of subs) {
        if (isOverride(sub, token)) {
          console.log("sub", n);
          outputLines.push(`sub: ${line}`);
          continue;
        }
        reanalysis = replaceAll(reanalysis, sub, token);
      }
      for (const [sub, code] of composition) reanalysis = replaceAll(reanalysis, sub, code);

      if (reanalysis.includes("\u00a0/") || reanalysis.includes("(")) {  // a no-break space, as in the analyses
        console.log("/(", n, reanalysis);
        outputLines.push(`/(: ${line}`);
        return;
      }
      const fields = restructure
        ? [strip(reanalysis, " "), splits[0]]
        : [splits[0], reanalysis, rawReanalysis, splits[3]];
      outputLines.push(fields.join("\t"));
    } catch {
      console.log("no changes:", line);
      outputLines.push(`no changes: ${line}`);
    }
  });

  writeFileSync(outputPath, outputLines.map(l => l + "\n").join(""));
}

if (isMain(import.meta)) {
  const args = process.argv.slice(2);
  if (args.length < 1) {
    console.log("Usage: reanalysis.ts <input_file> [-r]");
    process.exit(1);
  }

  const inputFile = args[0];
  let outputFile = "tmp.txt";
  let restructure = false;

  for (const arg of args.slice(1)) {
    if (arg === "-r") restructure = true;
    else if (!arg.startsWith("-")) outputFile = arg;
  }

  loadTokens("tokens.txt");
  main(inputFile, outputFile, restructure);
}
