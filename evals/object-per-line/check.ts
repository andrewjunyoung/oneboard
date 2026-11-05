import ts from "typescript";
import { type Check, isTs, parseTs, walk } from "../harness.ts";

function members(node: ts.Node): readonly ts.Node[] | undefined {
  if (ts.isObjectLiteralExpression(node)) return node.properties;
  if (ts.isEnumDeclaration(node)) return node.members;
  return undefined;
}

function packedObjects(file: string, source: string): string[] {
  const sf = parseTs(file, source);
  const lines = source.split("\n");
  const lineOfPos = (pos: number): number => sf.getLineAndCharacterOfPosition(pos).line;
  const out: string[] = [];
  walk(sf, sf, node => {
    const items = members(node);
    if (!items || items.length < 2) return;
    if (lineOfPos(node.getStart(sf)) === lineOfPos(node.getEnd())) return;
    const startLines = items.map(item => lineOfPos(item.getStart(sf)));
    const shared = startLines.filter((line, i) => startLines.indexOf(line) !== i);
    for (const line of new Set(shared)) out.push(`several items on one line: ${lines[line].trim().slice(0, 100)}`);
  });
  return out;
}

export const check: Check = {
  fileFindings: (file, source) => (isTs(file) ? packedObjects(file, source) : []),
};
