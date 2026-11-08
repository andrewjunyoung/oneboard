import { chars, pct } from "../../src/cjk/text.ts";
import { simulate, share, shortestByChar } from "./simulate_keys.ts";

const firstKeys = process.argv.slice(2);
const result = simulate({});
const best = shortestByChar(result.smol);
const fullByChar = new Map(result.full.map(([key, char]) => [char, key]));

interface Bucket {
  chars: number;
  total: number;
  stuck: number;
  top: string[];
}

for (const first of firstKeys) {
  const buckets = new Map<string, Bucket>();
  const ranked = [...fullByChar].filter(([char, key]) => chars(key)[0] === first && share(char) > 0)
    .sort((a, b) => share(b[0]) - share(a[0]));
  for (const [char, key] of ranked) {
    const second = chars(key).slice(0, 2).join("");
    const bucket = buckets.get(second) ?? { chars: 0, total: 0, stuck: 0, top: [] };
    bucket.chars += 1;
    bucket.total += share(char);
    const typed = best.get(char) ?? key;
    if (chars(typed).length >= 3) bucket.stuck += share(char);
    if (bucket.top.length < 8) bucket.top.push(`${char}:${key}>${typed}`);
    buckets.set(second, bucket);
  }
  console.log(`== ${first}`);
  for (const [prefix, bucket] of [...buckets].sort((a, b) => b[1].stuck - a[1].stuck).slice(0, 14)) {
    const head = `${prefix}\t${bucket.chars}\t${pct(bucket.total, 2)}\tstuck ${pct(bucket.stuck, 2)}`;
    console.log(`${head}\t${bucket.top.join(" ")}`);
  }
}
