import { extname } from "node:path";
import ts from "typescript";
import { type Check, isTs, parseTs, walk } from "../harness.ts";

const HASH_EXTS = new Set([".sh", ".bash", ".zsh", ".py", ".rb"]);

function jsComments(file: string, source: string): string[] {
  const sf = parseTs(file, source);
  const seen = new Map<number, string>();
  const collect = (ranges: readonly ts.CommentRange[] | undefined): void => {
    for (const r of ranges ?? []) seen.set(r.pos, source.slice(r.pos, r.end));
  };
  walk(sf, sf, node => {
    collect(ts.getLeadingCommentRanges(source, node.getFullStart()));
    collect(ts.getTrailingCommentRanges(source, node.getEnd()));
  });
  return [...seen.values()];
}

function hashComments(source: string): string[] {
  return source.split("\n").flatMap((line, i) => {
    if (i === 0 && line.startsWith("#!")) return [];
    const match = /(^|\s)#(?![!{]).*$/.exec(line);
    if (!match) return [];
    const prefix = line.slice(0, match.index + match[1].length);
    const insideString = (prefix.split('"').length - 1) % 2 === 1 || (prefix.split("'").length - 1) % 2 === 1;
    return insideString ? [] : [match[0].trim()];
  });
}

const isShell = (source: string): boolean => /^#!.*\b(ba|z)?sh\b/.test(source);

export const check: Check = {
  fileFindings: (file, source) => {
    if (isTs(file)) return jsComments(file, source);
    if (HASH_EXTS.has(extname(file)) || isShell(source)) return hashComments(source);
    return [];
  },
};
