import type { KeyEntry, OracleData } from "./oracleData";

export interface TreeNode {
  kids: Map<string, TreeNode>;
  chars: string[];
  count: number;
  weight: number;
  sample: string[];
}

export type Measure = "weighted" | "equal";

const SAMPLE_SIZE = 12;

export const isTypeable = (key: string | undefined): key is string => !!key && !/[^ -~]/.test(key);

const newNode = (): TreeNode => ({
  kids: new Map(),
  chars: [],
  count: 0,
  weight: 0,
  sample: [],
});

export function entriesByLength(data: OracleData): KeyEntry[] {
  return Object.keys(data.byLength)
    .sort((a, b) => Number(a) - Number(b))
    .flatMap(length => data.byLength[length]);
}

export function buildTree(entries: KeyEntry[], frequencies: Record<string, number>): TreeNode {
  const root = newNode();
  for (const [char, key] of entries) {
    if (!isTypeable(key)) continue;
    const weight = frequencies[char] ?? 0;
    let node = root;
    for (const step of ["", ...key]) {
      if (step) {
        const kid = node.kids.get(step) ?? newNode();
        node.kids.set(step, kid);
        node = kid;
      }
      node.count++;
      node.weight += weight;
      if (node.sample.length < SAMPLE_SIZE) node.sample.push(char);
    }
    node.chars.push(char);
  }
  return root;
}

export function nodeAt(root: TreeNode, path: string[]): TreeNode {
  let node = root;
  for (const step of path) {
    const kid = node.kids.get(step);
    if (!kid) return node;
    node = kid;
  }
  return node;
}

export const measureOf = (node: TreeNode, measure: Measure): number =>
  measure === "weighted" ? node.weight : node.count;
