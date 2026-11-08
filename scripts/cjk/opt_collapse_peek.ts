import { baseFullEntries } from "./simulate_keys.ts";
const want = new Set([...(process.argv[2] ?? "")]);
for (const [k, c] of baseFullEntries()) if (want.has(c)) console.log(c, JSON.stringify(k));
import { keyShapes } from "../../src/cjk/index.ts";
const shapes = keyShapes();
console.log([..."1lxqsk6b5w"].map(k => `${k}:${shapes.get(k) ?? "?"}`).join(" "));
