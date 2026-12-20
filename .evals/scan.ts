#!/usr/bin/env -S npx tsx
import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { type Check, type Finding, ROOT } from "./harness.ts";
import { latestTranscript, readTurns } from "./transcript.ts";

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    eval: { type: "string", default: "all" },
    verbose: { type: "boolean", short: "v", default: false },
    transcript: { type: "string" },
  },
});

const evalsDir = join(ROOT, "evals");
const allEvals = readdirSync(evalsDir).filter(name => existsSync(join(evalsDir, name, "check.ts")));
const selected = values.eval === "all" ? allEvals : values.eval.split(",");

async function scanTranscript(path: string): Promise<number> {
  const turns = readTurns(path);
  console.log(`${path}: ${turns.length} replies`);
  let found = 0;
  for (const name of selected) {
    const { check } = (await import(join(evalsDir, name, "check.ts"))) as { check: Check };
    if (!check.replyFindings) continue;
    const failing = turns.map(turn => ({ turn, keys: check.replyFindings?.(turn.reply) ?? [] }))
      .filter(({ keys }) => keys.length);
    found += failing.length;
    console.log(`\n=== ${name}: ${turns.length - failing.length}/${turns.length} replies pass ===`);
    for (const { turn, keys } of failing) {
      console.log(`  ${keys.length}\t${turn.prompt.replace(/\s+/g, " ").slice(0, 70)}`);
      if (values.verbose) for (const key of keys) console.log(`    ${key.slice(0, 140)}`);
    }
  }
  return found;
}

if (values.transcript !== undefined) {
  const path = values.transcript === "latest" ? latestTranscript(ROOT) : values.transcript;
  process.exitCode = (await scanTranscript(path)) ? 1 : 0;
  process.exit();
}

const listed = execFileSync("git", ["ls-files", "-co", "--exclude-standard"], { cwd: ROOT, encoding: "utf-8" });
const roots = positionals.length ? positionals : ["."];
const files = listed
  .split("\n")
  .filter(file => file && existsSync(join(ROOT, file)))
  .filter(file => roots.some(root => root === "." || file.startsWith(root)));

let total = 0;
for (const name of selected) {
  const { check } = (await import(join(evalsDir, name, "check.ts"))) as { check: Check };
  const fileFindings = files.flatMap((file): Finding[] => {
    const keys = check.fileFindings?.(file, readFileSync(join(ROOT, file), "utf-8")) ?? [];
    return keys.map(key => ({ file, key }));
  });
  const inScope = new Set(files.map(file => file.toLowerCase()));
  const projectFindings = (check.projectFindings?.(ROOT) ?? []).filter(f => inScope.has(f.file.toLowerCase()));
  const findings = [...fileFindings, ...projectFindings];
  total += findings.length;
  const byFile = new Map<string, number>();
  for (const f of findings) byFile.set(f.file, (byFile.get(f.file) ?? 0) + 1);
  console.log(`\n=== ${name}: ${findings.length} ===`);
  for (const [file, n] of [...byFile].sort((a, b) => b[1] - a[1])) console.log(`  ${n}\t${file}`);
  if (!values.verbose) continue;
  for (const f of findings) console.log(`    ${f.file}: ${f.key.split("\n")[0].slice(0, 140)}`);
}
process.exitCode = total ? 1 : 0;
