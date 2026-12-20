import ts from "typescript";
import { type Check, isTs, parseTs, walk } from "../harness.ts";

export const MAX_LINE = 120;
const MAX_STATEMENTS_PER_LINE = 2;

function isStatement(node: ts.Node): boolean {
  return ts.isExpressionStatement(node) || ts.isVariableStatement(node) || ts.isReturnStatement(node)
    || ts.isIfStatement(node) || ts.isForStatement(node) || ts.isForOfStatement(node) || ts.isForInStatement(node)
    || ts.isWhileStatement(node) || ts.isThrowStatement(node) || ts.isBreakStatement(node)
    || ts.isContinueStatement(node);
}

function lineFindings(file: string, source: string): string[] {
  const lines = source.split("\n");
  const long = lines.flatMap(line => {
    const len = Array.from(line).length;
    return len > MAX_LINE ? [`long line (${len} chars): ${line.trim().slice(0, 100)}`] : [];
  });
  const sf = parseTs(file, source);
  const perLine = new Map<number, number>();
  walk(sf, sf, node => {
    if (!isStatement(node)) return;
    const { line } = sf.getLineAndCharacterOfPosition(node.getStart(sf));
    perLine.set(line, (perLine.get(line) ?? 0) + 1);
  });
  const dense = [...perLine].flatMap(([line, n]) =>
    n > MAX_STATEMENTS_PER_LINE ? [`${n} statements on one line: ${lines[line].trim().slice(0, 100)}`] : []);
  return [...long, ...dense];
}

export const check: Check = {
  fileFindings: (file, source) => (isTs(file) ? lineFindings(file, source) : []),
};
