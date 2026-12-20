import { readdirSync, readFileSync, statSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

export type Turn = {
  prompt: string;
  reply: string;
};

type ContentBlock = {
  type: string;
  text?: string;
};

type Message = {
  role: string;
  content: string | ContentBlock[];
};

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null;

function messageOf(entry: unknown): Message | undefined {
  if (!isRecord(entry) || entry.isMeta === true || !isRecord(entry.message)) return undefined;
  const { role, content } = entry.message;
  if (typeof role !== "string") return undefined;
  if (typeof content === "string") return { role, content };
  if (!Array.isArray(content)) return undefined;
  const blocks = content.filter(isRecord).map((block): ContentBlock => ({
    type: typeof block.type === "string" ? block.type : "",
    text: typeof block.text === "string" ? block.text : undefined,
  }));
  return { role, content: blocks };
}

const textOf = (content: string | ContentBlock[]): string =>
  typeof content === "string" ? content : content.flatMap(block => block.text ?? []).join("\n");

const isPrompt = (message: Message): boolean => message.role === "user"
  && (typeof message.content === "string" || message.content.every(block => block.type === "text"));

export function readTurns(path: string): Turn[] {
  const turns: Turn[] = [];
  for (const line of readFileSync(path, "utf-8").split("\n")) {
    if (!line.trim()) continue;
    const message = messageOf(JSON.parse(line));
    if (!message) continue;
    const prompt = textOf(message.content);
    if (isPrompt(message) && !prompt.startsWith("<")) {
      turns.push({ prompt, reply: "" });
    } else if (message.role === "assistant" && turns.length) {
      const text = textOf(message.content).trim();
      if (text) turns[turns.length - 1].reply = text;
    }
  }
  return turns.filter(turn => turn.reply);
}

export const projectSlug = (dir: string): string => dir.replace(/[^A-Za-z0-9]/g, "-");

export function latestTranscript(dir: string): string {
  const sessions = join(homedir(), ".claude", "projects", projectSlug(dir));
  const files = readdirSync(sessions)
    .filter(file => file.endsWith(".jsonl"))
    .map(file => join(sessions, file))
    .sort((a, b) => statSync(b).mtimeMs - statSync(a).mtimeMs);
  if (!files.length) throw new Error(`no transcripts in ${sessions}`);
  return files[0];
}
