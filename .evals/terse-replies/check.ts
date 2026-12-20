import type { Check } from "../harness.ts";

export const MAX_REPLY_WORDS = 150;
export const MAX_PROSE_WORDS = 40;

const FILLER = [
  "great question",
  "good question",
  "i hope this helps",
  "hope this helps",
  "let me know if",
  "feel free to",
  "happy to help",
  "certainly!",
  "absolutely!",
  "in summary",
  "in conclusion",
  "it's worth noting",
  "it is worth noting",
];

type Block = {
  kind: "prose" | "item" | "table" | "heading";
  text: string;
};

const words = (text: string): number => text.split(/\s+/).filter(Boolean).length;

const preview = (text: string): string => text.replace(/\s+/g, " ").trim().slice(0, 80);

const withoutCode = (reply: string): string => reply.replace(/^```[\s\S]*?^```/gm, "");

const LIST_ITEM = /^\s*(?:[-*+]|\d+[.)])\s+/;

function blocks(reply: string): Block[] {
  const out: Block[] = [];
  for (const paragraph of withoutCode(reply).split(/\n\s*\n/)) {
    const lines = paragraph.split("\n").filter(line => line.trim());
    if (!lines.length) continue;
    if (lines.every(line => line.trim().startsWith("|"))) {
      out.push({ kind: "table", text: paragraph });
      continue;
    }
    let current: Block | undefined;
    for (const line of lines) {
      if (/^\s*#/.test(line)) {
        current = { kind: "heading", text: line };
        out.push(current);
      } else if (LIST_ITEM.test(line)) {
        current = { kind: "item", text: line.replace(LIST_ITEM, "") };
        out.push(current);
      } else if (current && current.kind !== "heading") {
        current.text += " " + line.trim();
      } else {
        current = { kind: "prose", text: line.trim() };
        out.push(current);
      }
    }
  }
  return out;
}

export function replyFindings(reply: string): string[] {
  const findings: string[] = [];
  const total = words(withoutCode(reply));
  if (total > MAX_REPLY_WORDS) findings.push(`reply of ${total} words (max ${MAX_REPLY_WORDS})`);
  for (const block of blocks(reply)) {
    const count = words(block.text);
    const isProse = block.kind === "prose" || block.kind === "item";
    if (isProse && count > MAX_PROSE_WORDS) {
      findings.push(`${block.kind} of ${count} words (max ${MAX_PROSE_WORDS}): ${preview(block.text)}`);
    }
  }
  const lower = reply.toLowerCase();
  for (const phrase of FILLER) {
    if (lower.includes(phrase)) findings.push(`filler: "${phrase}"`);
  }
  return findings;
}

export const check: Check = {
  replyFindings,
};
