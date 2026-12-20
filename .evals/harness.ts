import { execFileSync, spawn } from "node:child_process";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, extname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";

export type Task = { id: string; prompt: string };

export type Finding = { file: string; key: string };

export type Check = {
  fileFindings?: (file: string, source: string) => string[];
  projectFindings?: (dir: string) => Finding[];
  replyFindings?: (reply: string) => string[];
};

export const REPLY = "(reply)";

export type RunResult = {
  task: string;
  trial: number;
  files: string[];
  reply: string;
  added: Finding[];
  error?: string;
  seconds: number;
};

export type RunOptions = { claudeMd: string; model?: string; keep: boolean };

export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");

const FIXTURE_PATHS = [
  "CLAUDE.md",
  "README.md",
  "package.json",
  "tsconfig.scripts.json",
  "scripts",
  "tests",
  "src/cjk",
  "src/generate",
  "src/web/src",
];
const FIXTURE_SKIP = new Set(["data", "node_modules", "outputs"]);
const ALLOWED_TOOLS = [
  "Read",
  "Edit",
  "Write",
  "Glob",
  "Grep",
  "Bash(npx tsx:*)",
  "Bash(npx tsc:*)",
  "Bash(chmod:*)",
  "Bash(node:*)",
  "Bash(bash:*)",
];
const TIMEOUT_MS = 10 * 60 * 1000;

export const TS_EXTS = new Set([".ts", ".tsx", ".js", ".jsx", ".mjs", ".cjs", ".mts", ".cts"]);

export const isTs = (file: string): boolean => TS_EXTS.has(extname(file));

export function parseTs(file: string, source: string): ts.SourceFile {
  const tsx = extname(file) === ".tsx" || extname(file) === ".jsx";
  return ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true, tsx ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
}

export function walk(node: ts.Node, sf: ts.SourceFile, visit: (node: ts.Node) => void): void {
  visit(node);
  for (const child of node.getChildren(sf)) walk(child, sf, visit);
}

export function lineOf(sf: ts.SourceFile, node: ts.Node): string {
  const { line } = sf.getLineAndCharacterOfPosition(node.getStart(sf));
  return sf.text.split("\n")[line].trim().slice(0, 100);
}

function git(cwd: string, ...args: string[]): string {
  return execFileSync("git", args, { cwd, encoding: "utf-8", stdio: ["ignore", "pipe", "ignore"] });
}

function makeFixture(claudeMd: string): string {
  const dir = mkdtempSync(join(tmpdir(), "claude-eval-"));
  for (const path of FIXTURE_PATHS) {
    const src = join(ROOT, path);
    if (!existsSync(src)) continue;
    mkdirSync(dirname(join(dir, path)), { recursive: true });
    const keep = (p: string): boolean => p === src || !FIXTURE_SKIP.has(p.split("/").pop() ?? "");
    cpSync(src, join(dir, path), { recursive: true, filter: keep });
  }
  writeFileSync(join(dir, "CLAUDE.md"), readFileSync(claudeMd, "utf-8"));
  symlinkSync(join(ROOT, "node_modules"), join(dir, "node_modules"));
  writeFileSync(join(dir, ".gitignore"), "node_modules\n");
  git(dir, "init", "-q");
  git(dir, "add", "-A");
  git(dir, "-c", "user.email=eval@local", "-c", "user.name=eval", "commit", "-qm", "fixture");
  return dir;
}

type ClaudeRun = {
  reply: string;
  error?: string;
};

function replyOf(stdout: string): string {
  const parsed: unknown = JSON.parse(stdout);
  const isResult = (value: unknown): value is { result: string } =>
    typeof value === "object" && value !== null && "result" in value && typeof value.result === "string";
  return isResult(parsed) ? parsed.result : "";
}

function runClaude(cwd: string, prompt: string, model?: string): Promise<ClaudeRun> {
  const args = ["-p", prompt, "--permission-mode", "acceptEdits", "--allowedTools", ALLOWED_TOOLS.join(",")];
  args.push("--max-turns", "40", "--output-format", "json");
  if (model) args.push("--model", model);
  return new Promise(done => {
    const child = spawn("claude", args, { cwd, stdio: ["ignore", "pipe", "pipe"] });
    let stdout = "";
    let stderr = "";
    child.stdout.on("data", (chunk: Buffer) => (stdout += chunk.toString()));
    child.stderr.on("data", (chunk: Buffer) => (stderr += chunk.toString()));
    const timer = setTimeout(() => child.kill("SIGTERM"), TIMEOUT_MS);
    child.on("error", err => {
      clearTimeout(timer);
      done({ reply: "", error: `spawn failed: ${err.message}` });
    });
    child.on("close", code => {
      clearTimeout(timer);
      if (code !== 0) return done({ reply: "", error: `exit ${code}: ${stderr.slice(-500)}` });
      try {
        done({ reply: replyOf(stdout) });
      } catch {
        done({ reply: "", error: `unparsable output: ${stdout.slice(0, 200)}` });
      }
    });
  });
}

function changedFiles(dir: string): string[] {
  git(dir, "add", "-A");
  return git(dir, "diff", "--cached", "--name-only", "--diff-filter=AM").split("\n").filter(Boolean);
}

function headVersion(dir: string, file: string): string {
  try {
    return git(dir, "show", `HEAD:${file}`);
  } catch {
    return "";
  }
}

export function multisetMinus<T>(after: T[], before: T[], key: (item: T) => string): T[] {
  const counts = new Map<string, number>();
  for (const item of before) counts.set(key(item), (counts.get(key(item)) ?? 0) + 1);
  return after.filter(item => {
    const n = counts.get(key(item)) ?? 0;
    if (n > 0) counts.set(key(item), n - 1);
    return n === 0;
  });
}

function fileLevelFindings(check: Check, dir: string, files: string[]): Finding[] {
  const fileFindings = check.fileFindings;
  if (!fileFindings) return [];
  return files.flatMap(file => {
    const before = fileFindings(file, headVersion(dir, file));
    const after = fileFindings(file, readFileSync(join(dir, file), "utf-8"));
    return multisetMinus(after, before, k => k).map(key => ({ file, key }));
  });
}

export async function runTask(task: Task, trial: number, check: Check, opts: RunOptions): Promise<RunResult> {
  const start = Date.now();
  const dir = makeFixture(opts.claudeMd);
  const projectBefore = check.projectFindings?.(dir) ?? [];
  const { reply, error } = await runClaude(dir, task.prompt, opts.model);
  const files = changedFiles(dir);
  const projectAfter = check.projectFindings?.(dir) ?? [];
  const projectAdded = multisetMinus(projectAfter, projectBefore, f => `${f.file}\0${f.key}`)
    .filter(f => files.includes(f.file));
  const replyAdded = (check.replyFindings?.(reply) ?? []).map(key => ({ file: REPLY, key }));
  const added = [...fileLevelFindings(check, dir, files), ...projectAdded, ...replyAdded];
  if (opts.keep) console.error(`kept ${task.id}#${trial}: ${dir}`);
  else rmSync(dir, { recursive: true, force: true });
  const seconds = Math.round((Date.now() - start) / 1000);
  return { task: task.id, trial, files, reply, added, error, seconds };
}

export async function pool<T>(jobs: (() => Promise<T>)[], concurrency: number): Promise<T[]> {
  const out: T[] = new Array<T>(jobs.length);
  let next = 0;
  const worker = async (): Promise<void> => {
    while (next < jobs.length) {
      const i = next++;
      out[i] = await jobs[i]();
    }
  };
  await Promise.all(Array.from({ length: concurrency }, worker));
  return out;
}
