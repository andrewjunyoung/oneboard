import { chars } from "../../src/cjk/text.ts";
import { simulate, share, shortestByChar } from "./simulate_keys.ts";

const position = Number(process.argv[2] ?? "1");
const result = simulate({});
const best = shortestByChar(result.smol);
const families = new Map<string, { size: number; total: number; stuck: number; sample: string }>();
for (const [key, char] of result.full) {
  const parts = chars(key);
  if (parts[position] !== "d" || parts.length <= position + 1) continue;
  const prefix = parts.slice(0, position + 1).join("");
  const family = families.get(prefix) ?? { size: 0, total: 0, stuck: 0, sample: "" };
  family.size += 1;
  family.total += share(char);
  if (chars(best.get(char) ?? "").length >= 3) family.stuck += share(char);
  if (family.sample.length < 6) family.sample += char;
  families.set(prefix, family);
}
for (const [prefix, family] of [...families].sort((a, b) => b[1].stuck - a[1].stuck).slice(0, 25)) {
  const columns = [prefix, family.size, (100 * family.total).toFixed(2), (100 * family.stuck).toFixed(2), family.sample];
  console.log(columns.join("\t"));
}
