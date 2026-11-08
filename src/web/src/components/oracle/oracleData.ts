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
