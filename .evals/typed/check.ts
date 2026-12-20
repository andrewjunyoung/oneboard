import { execFileSync } from "node:child_process";
import { relative } from "node:path";
import ts from "typescript";
import { type Check, type Finding, isTs, lineOf, parseTs, walk } from "../harness.ts";

const TSC_ARGS = [
  "tsc",
  "-p",
  "tsconfig.scripts.json",
  "--noUnusedLocals",
  "--noUnusedParameters",
  "--pretty",
  "false",
];
const WRAPPER_TYPES = new Set(["Function", "Object", "String", "Number", "Boolean"]);
const SUPPRESSIONS = /@ts-(ignore|nocheck|expect-error)/;
const DIAGNOSTIC = /^(.+?)\(\d+,\d+\): error (TS\d+: .*)$/;

function tscFindings(dir: string): Finding[] {
  let output: string;
  try {
    output = execFileSync("npx", TSC_ARGS, { cwd: dir, encoding: "utf-8", stdio: ["ignore", "pipe", "ignore"] });
  } catch (e) {
    output = (e as { stdout?: string }).stdout ?? "";
  }
  return output.split("\n").flatMap(line => {
    const m = DIAGNOSTIC.exec(line);
    return m ? [{ file: relative(dir, `${dir}/${m[1]}`), key: `tsc ${m[2]}` }] : [];
  });
}

function assignedNames(sf: ts.SourceFile): Set<string> {
  const names = new Set<string>();
  walk(sf, sf, node => {
    const isAssignment = ts.isBinaryExpression(node)
      && node.operatorToken.kind >= ts.SyntaxKind.FirstAssignment
      && node.operatorToken.kind <= ts.SyntaxKind.LastAssignment;
    if (isAssignment && ts.isIdentifier(node.left)) names.add(node.left.text);
    const isUpdate = ts.isPrefixUnaryExpression(node) || ts.isPostfixUnaryExpression(node);
    const updates = isUpdate && [ts.SyntaxKind.PlusPlusToken, ts.SyntaxKind.MinusMinusToken].includes(node.operator);
    if (updates && ts.isIdentifier(node.operand)) names.add(node.operand.text);
  });
  return names;
}

function isExported(node: ts.Node): boolean {
  return ts.canHaveModifiers(node) && (ts.getModifiers(node) ?? []).some(m => m.kind === ts.SyntaxKind.ExportKeyword);
}

function astFindings(sf: ts.SourceFile): string[] {
  const out: string[] = [];
  const flag = (kind: string, node: ts.Node): void => void out.push(`${kind}: ${lineOf(sf, node)}`);
  const assigned = assignedNames(sf);
  walk(sf, sf, node => {
    if (node.kind === ts.SyntaxKind.AnyKeyword) flag("explicit any", node);
    if (ts.isAsExpression(node) && ts.isAsExpression(node.expression)) flag("double cast", node);
    if (ts.isTypeReferenceNode(node) && WRAPPER_TYPES.has(node.typeName.getText(sf))) flag("wrapper type", node);
    if (ts.isCallExpression(node) && node.expression.getText(sf) === "require") flag("require()", node);
    if (ts.isModuleDeclaration(node)) flag("namespace", node);
    if (ts.isVariableDeclarationList(node) && !(node.flags & ts.NodeFlags.BlockScoped)) flag("var", node);
    if (ts.isBinaryExpression(node)) {
      const op = node.operatorToken.kind;
      const loose = op === ts.SyntaxKind.EqualsEqualsToken || op === ts.SyntaxKind.ExclamationEqualsToken;
      const withNull = [node.left, node.right].some(side => side.kind === ts.SyntaxKind.NullKeyword);
      if (loose && !withNull) flag("loose equality", node);
    }
    if (ts.isVariableDeclarationList(node) && node.flags & ts.NodeFlags.Let) {
      for (const decl of node.declarations) {
        const neverAssigned = ts.isIdentifier(decl.name) && !assigned.has(decl.name.text);
        if (neverAssigned) flag("let never reassigned", decl);
      }
    }
    if (ts.isFunctionDeclaration(node) && isExported(node) && !node.type) flag("exported fn missing return type", node);
    if (ts.isVariableStatement(node) && isExported(node)) {
      for (const decl of node.declarationList.declarations) {
        const init = decl.initializer;
        const isFn = init && (ts.isArrowFunction(init) || ts.isFunctionExpression(init));
        if (isFn && !init.type && !decl.type) flag("exported fn missing return type", decl);
      }
    }
  });
  sf.text.split("\n").forEach(line => {
    if (SUPPRESSIONS.test(line)) out.push(`ts suppression: ${line.trim().slice(0, 100)}`);
  });
  return out;
}

export const check: Check = {
  fileFindings: (file, source) => (isTs(file) ? astFindings(parseTs(file, source)) : []),
  projectFindings: tscFindings,
};
