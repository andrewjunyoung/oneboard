#!/usr/bin/env -S npx tsx
import { readdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { type Check, type RunResult, type Task, ROOT, pool, runTask } from "./harness.ts";

const EVALS_DIR = join(ROOT, "evals");

const { values } = parseArgs({
  options: {
    eval: { type: "string", default: "all" },
    trials: { type: "string", default: "2" },
    concurrency: { type: "string", default: "6" },
    claudemd: { type: "string", default: join(ROOT, "CLAUDE.md") },
    only: { type: "string" },
    model: { type: "string" },
    keep: { type: "boolean", default: false },
  },
});

const allEvals = readdirSync(EVALS_DIR).filter(name => existsSync(join(EVALS_DIR, name, "check.ts")));
const selected = values.eval === "all" ? allEvals : values.eval.split(",");
const onlyTasks = values.only?.split(",");

const isScored = (r: RunResult, check: Check): boolean => !r.error && (r.files.length > 0 || !!check.replyFindings);

function status(r: RunResult, check: Check): string {
  if (r.error) return "ERROR";
  if (!isScored(r, check)) return "NO-OP";
  return r.added.length ? `FAIL (${r.added.length})` : "PASS";
}

async function runEval(name: string): Promise<{ name: string; passed: number; scored: number }> {
  const dir = join(EVALS_DIR, name);
  const { check } = (await import(join(dir, "check.ts"))) as { check: Check };
  const tasks = (JSON.parse(readFileSync(join(dir, "tasks.json"), "utf-8")) as Task[])
    .filter(t => !onlyTasks || onlyTasks.includes(t.id));
  const opts = { claudeMd: values.claudemd, model: values.model, keep: values.keep };
  const trials = Number(values.trials);
  const jobs = tasks.flatMap(task => Array.from({ length: trials }, (_, i) => async (): Promise<RunResult> => {
    const result = await runTask(task, i + 1, check, opts);
    console.error(`[${name}] ${result.task}#${result.trial}: ${status(result, check)} [${result.seconds}s]`);
    return result;
  }));
  const results = await pool(jobs, Number(values.concurrency));

  console.log(`\n=== ${name} ===`);
  for (const r of results) {
    console.log(`${r.task}#${r.trial}: ${status(r, check)}${r.error ? ` ${r.error}` : ""}`);
    for (const f of r.added.slice(0, 6)) console.log(`    ${f.file}: ${f.key.split("\n")[0].slice(0, 140)}`);
  }
  const scored = results.filter(r => isScored(r, check));
  const passed = scored.filter(r => !r.added.length).length;
  const score = scored.length ? passed / scored.length : 0;
  writeFileSync(join(dir, "last_result.json"), JSON.stringify({ score, results }, null, 2));
  return { name, passed, scored: scored.length };
}

const summaries = [];
for (const name of selected) summaries.push(await runEval(name));
console.log("\n=== summary ===");
for (const s of summaries) {
  const pct = s.scored ? Math.round((100 * s.passed) / s.scored) : 0;
  console.log(`${s.name}: ${s.passed}/${s.scored} = ${pct}%`);
}
