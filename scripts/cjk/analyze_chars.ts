#!/usr/bin/env -S npx tsx
import { fileURLToPath } from "node:url";
import { readFileSync } from "node:fs";
import { grouped, isMain, mostCommon, padEnd, padStart, repr } from "../../src/cjk/src/text.ts";

const ASCII_LETTERS = /^[A-Za-z]$/;
const PUNCTUATION = /^[!-\/:-@\[-`{-~]$/;  // string.punctuation
const SPACE = /^[\t-\r\x1c-\x1f\x85\p{Zs}\u2028\u2029]$/u;  // Python's str.isspace()

function analyzeCharFrequencies(filePath: string): void {
  const counted: string[] = [];
  for (const char of readFileSync(filePath, "utf-8")) {
    // Skip numbers, ASCII letters, and punctuation
    if (/^\p{Nd}$/u.test(char) || ASCII_LETTERS.test(char) || PUNCTUATION.test(char)) continue;
    // Skip whitespace and control characters
    if (SPACE.test(char) || /^\p{C}$/u.test(char)) continue;
    counted.push(char);
  }

  // Sort by frequency (descending)
  const sortedChars = mostCommon(counted);

  console.log("Character frequency ranking:");
  console.log("Rank | Character | Count");
  console.log("-".repeat(25));

  sortedChars.forEach(([char, count], i) => {
    // Show readable representation for special characters
    const displayChar = "\n\t\r ".includes(char) ? repr(char) : char;
    console.log(`${padStart(String(i + 1), 4)} | ${padEnd(displayChar, 9)} | ${padStart(String(count), 5)}`);
  });

  console.log(`\nTotal unique characters: ${sortedChars.length}`);
  console.log(`Total characters in file: ${counted.length}`);
}

if (isMain(import.meta)) analyzeCharFrequencies(fileURLToPath(new URL("../../data/char_db.csv", import.meta.url)));
