export type KeyEntry = [char: string, key: string];

export interface KeyCap {
  base: string;
  shift: string;
}

export interface OracleStats {
  weighted: number;
  equal: number;
  chars: number;
}

export interface OracleData {
  title: string;
  stats: OracleStats;
  chart: string;
  usageCharts: string[];
  byLength: Record<string, KeyEntry[]>;
  start: number;
  decompositions: Record<string, string>;
  shapes: Record<string, string>;
  caps: Record<string, KeyCap>;
  frequencies: Record<string, number>;
}

export interface SheetKey {
  main: string;
  sub?: string;
  corner?: string;
  radical?: string;
  tone?: string;
}

export type KeyLabels = Record<string, SheetKey>;

export interface KeyboardData {
  keys: KeyLabels;
  showShapes: boolean;
}

type KeyboardId = "strokes" | "radicals" | "singleKeys";

type CountName = "singleKeys" | "firstKey" | "insideKey" | "byHeart";

export interface CheatsheetData {
  caps: Record<string, KeyCap>;
  shapes: Record<string, string>;
  keyboards: Record<KeyboardId, KeyboardData>;
  counts: Record<CountName, number>;
}
