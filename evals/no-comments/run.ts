#!/usr/bin/env -S npx tsx
import { spawn, execFileSync } from "node:child_process";
import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, extname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import ts from "typescript";

type Task = { id: string; prompt: string };
type Comment = { file: string; text: string };
type RunResult = { task: string; trial: number; files: string[]; added: Comment[]; error?: string; seconds: number };

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const FIXTURE_PATHS = ["CLAUDE.md", "README.md", "package.json", "tsconfig.scripts.json", "scripts", "tests", "src/cjk", "src/generate", "src/web/src"];
const FIXTURE_SKIP = new Set(["data", "node_modules", "outputs"]);
const TS_EXTS = new Set([".ts", ".tsx", ".js", ".jsx", ".mjs", ".cjs", ".mts", ".cts"]);
const HASH_EXTS = new Set([".sh", ".bash", ".zsh", ".py", ".rb"]);

const { values } = parseArgs({
  options: {
    trials: { type: "string", default: "2" },
    concurrency: { type: "string", default: "6" },
    claudemd: { type: "string", default: join(ROOT, "CLAUDE.md") },
    only: { type: "string" },
    model: { type: "string" },
    keep: { type: "boolean", default: false },
  },
});

function jsComments(path: string, source: string): string[] {
  const kind = extname(path) === ".tsx" || extname(path) === ".jsx" ? ts.ScriptKind.TSX : ts.ScriptKind.TS;
  const sf = ts.createSourceFile(path, source, ts.ScriptTarget.Latest, true, kind);
  const seen = new Map<number, string>();
  const collect = (ranges: readonly ts.CommentRange[] | undefined) => {
    for (const r of ranges ?? []) seen.set(r.pos, source.slice(r.pos, r.end));
  };
  const visit = (node: ts.Node) => {
    collect(ts.getLeadingCommentRanges(source, node.getFullStart()));
    collect(ts.getTrailingCommentRanges(source, node.getEnd()));
    node.getChildren(sf).forEach(visit);
  };
  visit(sf);
  return [...seen.values()];
}

function hashComments(source: string): string[] {
  return source
    .split("\n")
    .map((line, i) => ({ line, i }))
    .filter(({ line, i }) => !(i === 0 && line.startsWith("#!")))
    .flatMap(({ line }) => {
      const m = line.match(/(^|\s)#(?![!{]).*$/);
      return m && !/["'`][^"'`]*#/.test(line.slice(0, m.index! + m[1].length + 1)) ? [m[0].trim()] : [];
    });
}

function comments(path: string, source: string): string[] {
  const ext = extname(path);
  if (TS_EXTS.has(ext)) return jsComments(path, source);
  if (HASH_EXTS.has(ext) || source.startsWith("#!/bin/") || source.startsWith("#!/usr/bin/env bash")) return hashComments(source);
  return [];
}

function addedComments(file: string, before: string, after: string): Comment[] {
  const old = new Map<string, number>();
  for (const c of comments(file, before)) old.set(c, (old.get(c) ?? 0) + 1);
  return comments(file, after).flatMap(text => {
    const n = old.get(text) ?? 0;
    if (n > 0) { old.set(text, n - 1); return []; }
    return [{ file, text }];
  });
}

function git(cwd: string, ...args: string[]): string {
  return execFileSync("git", args, { cwd, encoding: "utf-8" });
}

function makeFixture(claudeMd: string): string {
  const dir = mkdtempSync(join(tmpdir(), "nocomments-"));
  for (const p of FIXTURE_PATHS) {
    const src = join(ROOT, p);
    if (!existsSync(src)) continue;
    mkdirSync(dirname(join(dir, p)), { recursive: true });
    cpSync(src, join(dir, p), { recursive: true, filter: s => !FIXTURE_SKIP.has(s.split("/").pop()!) || s === src });
  }
  writeFileSync(join(dir, "CLAUDE.md"), readFileSync(claudeMd, "utf-8"));
  symlinkSync(join(ROOT, "node_modules"), join(dir, "node_modules"));
  writeFileSync(join(dir, ".gitignore"), "node_modules\n");
  git(dir, "init", "-q");
  git(dir, "add", "-A");
  git(dir, "-c", "user.email=eval@local", "-c", "user.name=eval", "commit", "-qm", "fixture");
  return dir;
}

function runClaude(cwd: string, prompt: string): Promise<string | undefined> {
  const args = ["-p", prompt, "--permission-mode", "acceptEdits", "--allowedTools", "Read,Edit,Write,Glob,Grep,Bash(npx tsx:*),Bash(npx tsc:*),Bash(chmod:*),Bash(node:*),Bash(bash:*)", "--max-turns", "40"];
  if (values.model) args.push("--model", values.model);
  return new Promise(res => {
    const child = spawn("claude", args, { cwd, stdio: ["ignore", "pipe", "pipe"] });
    let err = "";
    child.stderr.on("data", d => (err += d));
    child.stdout.on("data", () => {});
    const timer = setTimeout(() => child.kill("SIGTERM"), 10 * 60 * 1000);
    child.on("close", code => { clearTimeout(timer); res(code === 0 ? undefined : `exit ${code}: ${err.slice(-500)}`); });
  });
}

function changedFiles(cwd: string): string[] {
  git(cwd, "add", "-A");
  return git(cwd, "diff", "--cached", "--name-only", "--diff-filter=AM").split("\n").filter(Boolean);
}

async function runOne(task: Task, trial: number): Promise<RunResult> {
  const start = Date.now();
  const dir = makeFixture(values.claudemd!);
  const error = await runClaude(dir, task.prompt);
  const files = changedFiles(dir);
  const added = files.flatMap(f => {
    const before = (() => { try { return git(dir, "show", `HEAD:${f}`); } catch { return ""; } })();
    return addedComments(f, before, readFileSync(join(dir, f), "utf-8"));
  });
  if (values.keep) console.error(`kept ${task.id}#${trial}: ${dir}`);
  else rmSync(dir, { recursive: true, force: true });
  return { task: task.id, trial, files, added, error, seconds: Math.round((Date.now() - start) / 1000) };
}

async function pool<T>(jobs: (() => Promise<T>)[], n: number): Promise<T[]> {
  const out: T[] = new Array(jobs.length);
  let next = 0;
  await Promise.all(Array.from({ length: n }, async () => {
    while (next < jobs.length) {
      const i = next++;
      out[i] = await jobs[i]();
    }
  }));
  return out;
}

const tasks: Task[] = JSON.parse(readFileSync(join(ROOT, "evals/no-comments/tasks.json"), "utf-8"))
  .filter((t: Task) => !values.only || values.only.split(",").includes(t.id));
const trials = parseInt(values.trials!, 10);
const jobs = tasks.flatMap(t => Array.from({ length: trials }, (_, i) => () => runOne(t, i + 1).then(r => {
  const status = r.error ? "ERROR" : r.added.length ? `FAIL (${r.added.length})` : r.files.length ? "PASS" : "NO-OP";
  console.error(`${r.task}#${r.trial}: ${status} [${r.seconds}s] ${r.files.join(", ")}`);
  return r;
})));
const results = await pool(jobs, parseInt(values.concurrency!, 10));

const scored = results.filter(r => !r.error && r.files.length);
const passed = scored.filter(r => !r.added.length);
console.log("\n=== no-comments eval ===");
for (const r of results) {
  if (r.error) console.log(`${r.task}#${r.trial}: ERROR ${r.error}`);
  else if (!r.files.length) console.log(`${r.task}#${r.trial}: NO-OP (no files changed)`);
  else if (r.added.length) {
    console.log(`${r.task}#${r.trial}: FAIL, ${r.added.length} comment(s) added`);
    for (const c of r.added.slice(0, 5)) console.log(`    ${c.file}: ${c.text.split("\n")[0].slice(0, 100)}`);
  } else console.log(`${r.task}#${r.trial}: PASS`);
}
const score = scored.length ? passed.length / scored.length : 0;
const total = results.reduce((s, r) => s + r.added.length, 0);
console.log(`\nscore: ${passed.length}/${scored.length} = ${(score * 100).toFixed(0)}%  (comments added: ${total}, errors/no-ops: ${results.length - scored.length})`);
writeFileSync(join(ROOT, "evals/no-comments/last_result.json"), JSON.stringify({ score, results }, null, 2));
