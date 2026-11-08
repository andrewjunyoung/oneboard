#!/usr/bin/env -S npx tsx
import { writeFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { chars, fixed, isMain, pct } from "../../src/cjk/text.ts";
import { counts, measure, Plan, Result, share, shortestByChar, simulate } from "./simulate_keys.ts";

interface Stuck {
  char: string;
  fullKey: string;
  typed: string;
  length: number;
  gain: number;
}

interface Outcome {
  label: string;
  plan: Plan;
  mean: number;
  twoKey: number;
  equalMean: number;
  codes: number;
}

const keyLength = (key: string): number => chars(key).length;

export function equalMean(result: Result): number {
  const best = shortestByChar(result.smol);
  let sum = 0, total = 0;
  for (const char of counts().keys()) {
    const key = best.get(char);
    if (key === undefined) continue;
    sum += keyLength(key);
    total += 1;
  }
  return sum / total;
}

function alphabet(result: Result): string[] {
  const keys = new Set<string>();
  for (const [key] of result.full) for (const k of chars(key)) keys.add(k);
  for (const [key] of result.smol) for (const k of chars(key)) keys.add(k);
  return [...keys].filter(k => k !== "=" && k !== "T").sort();
}

function stuckChars(result: Result): Stuck[] {
  const best = shortestByChar(result.smol);
  const fullByChar = new Map(result.full.map(([key, char]) => [char, key]));
  const list: Stuck[] = [];
  for (const char of counts().keys()) {
    const typed = best.get(char);
    const fullKey = fullByChar.get(char);
    if (typed === undefined || fullKey === undefined) continue;
    const length = keyLength(typed);
    if (length < 3) continue;
    list.push({
      char,
      fullKey,
      typed,
      length,
      gain: share(char) * (length - 2),
    });
  }
  return list.sort((a, b) => b.gain - a.gain);
}

function freeCodes(result: Result, keys: string[], namespaces: string[]): Map<string, Set<string>> {
  const taken = new Set([...result.smol, ...result.full].map(([key]) => key));
  const free = new Map<string, Set<string>>();
  for (const first of namespaces) {
    free.set(first, new Set(keys.map(second => first + second).filter(code => !taken.has(code))));
  }
  return free;
}

function place(
  stuck: Stuck[],
  free: Map<string, Set<string>>,
  limit: number,
  anyCode: boolean,
): [string, string][] {
  const assigned: [string, string][] = [];
  for (const item of stuck) {
    if (assigned.length >= limit) break;
    const [first, second] = chars(item.fullKey);
    const wanted = [first, second].filter((k): k is string => k !== undefined);
    let chosen: string | undefined;
    for (const component of wanted) {
      for (const [namespace, codes] of free) {
        if (codes.has(namespace + component)) {
          chosen = namespace + component;
          break;
        }
      }
      if (chosen) break;
    }
    if (!chosen && anyCode) chosen = [...free.values()].map(codes => [...codes][0]).find(code => code !== undefined);
    if (!chosen) continue;
    for (const codes of free.values()) codes.delete(chosen);
    assigned.push([chosen, item.char]);
  }
  return assigned;
}

function outcome(label: string, plan: Plan, codes: number): Outcome {
  const result = simulate(plan);
  return {
    label,
    plan,
    mean: result.mean,
    twoKey: result.shareByLength.get(2) ?? 0,
    equalMean: equalMean(result),
    codes,
  };
}

function aliasPlan(result: Result, keys: string[], aliases: [string, string][]): [string, string][] {
  const taken = new Set(result.smol.map(([key]) => key));
  const aliasOf = new Map(aliases);
  const assigned: [string, string][] = [];
  for (const item of stuckChars(result)) {
    const [first, second] = chars(item.fullKey);
    if (first === undefined || second === undefined) continue;
    const alias = aliasOf.get(first);
    if (alias === undefined || !keys.includes(second)) continue;
    const code = alias + second;
    if (taken.has(code)) continue;
    taken.add(code);
    assigned.push([code, item.char]);
  }
  return assigned;
}

function rankPlan(result: Result, keys: string[], namespaces: string[]): [string, string][] {
  const taken = new Set(result.smol.map(([key]) => key));
  const rankByFirst = new Map<string, number>();
  const assigned: [string, string][] = [];
  for (const item of stuckChars(result)) {
    const first = chars(item.fullKey)[0];
    if (first === undefined || !keys.includes(first)) continue;
    let rank = rankByFirst.get(first) ?? 0;
    while (rank < namespaces.length && taken.has(namespaces[rank] + first)) rank += 1;
    if (rank >= namespaces.length) continue;
    const code = namespaces[rank] + first;
    taken.add(code);
    rankByFirst.set(first, rank + 1);
    assigned.push([code, item.char]);
  }
  return assigned;
}

function report(baseline: Outcome, row: Outcome): void {
  const delta = row.mean - baseline.mean;
  const perCode = row.codes ? delta / row.codes : 0;
  const columns = [
    row.label.padEnd(28),
    `codes ${String(row.codes).padStart(3)}`,
    `mean ${fixed(row.mean, 4)}`,
    `Δ ${fixed(delta, 4)}`,
    `Δ/code ${fixed(perCode * 1000, 3)}e-3`,
    `2key ${pct(row.twoKey, 1)}`,
    `equal ${fixed(row.equalMean, 4)}`,
  ];
  console.log(columns.join(" | "));
}

if (isMain(import.meta)) {
  const { values } = parseArgs({
    options: {
      namespaces: { type: "string", default: "1,s,l,x,b,q,k" },
      sizes: { type: "string", default: "20,40,80,120,200" },
      aliases: { type: "string", default: "" },
      dump: { type: "string" },
      top: { type: "string", default: "0" },
      any: { type: "boolean", default: false },
      hybrid: { type: "string", default: "" },
      rank: { type: "boolean", default: false },
      show: { type: "boolean", default: false },
      "code-keys": { type: "string", default: "." },
    },
  });
  const base = simulate({});
  const codeKey = new RegExp(`^(?:${values["code-keys"]})$`, "u");
  const keys = alphabet(base).filter(key => codeKey.test(key));
  const stuck = stuckChars(base);
  const baseline = outcome("baseline", {}, 0);
  report(baseline, baseline);
  console.log(`alphabet ${keys.length}: ${keys.join("")}`);
  const namespaces = values.namespaces.split(",").filter(Boolean);
  const free = freeCodes(base, keys, namespaces);
  for (const [namespace, codes] of free) console.log(`free ${namespace}: ${codes.size}`);
  const top = Number(values.top);
  for (const item of stuck.slice(0, top)) {
    console.log(`${item.char} ${item.typed} full ${item.fullKey} ${pct(share(item.char), 3)}`);
  }
  for (const size of values.sizes.split(",").map(Number)) {
    const assigned = place(stuck, freeCodes(base, keys, namespaces), size, values.any);
    if (values.show) console.log(assigned.map(([code, char]) => `${code}=${char}`).join(" "));
    const row = outcome(`top ${size} [${namespaces.join("")}]`, { byHeart: assigned }, assigned.length);
    report(baseline, row);
    if (values.dump) writeFileSync(`${values.dump}_${size}.json`, JSON.stringify(row.plan));
  }
  for (let count = 1; values.rank && count <= namespaces.length; count++) {
    const used = namespaces.slice(0, count);
    const assigned = rankPlan(base, keys, used);
    const row = outcome(`rank ${used.join("")}`, { byHeart: assigned }, assigned.length);
    report(baseline, row);
    if (values.show) console.log(assigned.map(([code, char]) => `${code}=${char}`).join(" "));
    if (values.dump) writeFileSync(`${values.dump}_rank_${count}.json`, JSON.stringify(row.plan));
  }
  if (values.aliases) {
    const aliases = values.aliases.split(",").map(pair => {
      const [from, to] = pair.split(">");
      return [from, to] as [string, string];
    });
    const assigned = aliasPlan(base, keys, aliases);
    const row = outcome(`alias ${values.aliases}`, { byHeart: assigned }, assigned.length);
    report(baseline, row);
    if (values.show) console.log(assigned.map(([code, char]) => `${code}=${char}`).join(" "));
    if (values.dump) writeFileSync(`${values.dump}_alias.json`, JSON.stringify(row.plan));
    const withAlias = simulate({ byHeart: assigned });
    for (const size of values.hybrid.split(",").filter(Boolean).map(Number)) {
      const extra = place(stuckChars(withAlias), freeCodes(withAlias, keys, namespaces), size, values.any);
      const byHeart = [...assigned, ...extra];
      const mixed = outcome(`alias+top ${size}`, { byHeart }, extra.length);
      report(baseline, mixed);
      if (values.show) console.log(extra.map(([code, char]) => `${code}=${char}`).join(" "));
      if (values.dump) writeFileSync(`${values.dump}_alias_${size}.json`, JSON.stringify(mixed.plan));
    }
  }
  const ideal = measure(base.smol);
  console.log(`check measure ${fixed(ideal.mean, 4)}`);
}
