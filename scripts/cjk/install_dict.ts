#!/usr/bin/env -S npx tsx
import { spawnSync } from "node:child_process";
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  renameSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { homedir, userInfo } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { grouped, isMain, lines } from "../../src/cjk/text.ts";

const DB = join(homedir(), "Library/Application Support/Google/JapaneseInput/user_dictionary.db");
const BACKUPS = join(homedir(), "Library/Application Support/Oneboard/dict_backups");
const OUTPUT = fileURLToPath(new URL("../../outputs/dicts/", import.meta.url));
const CONVERTER_SERVICE = "com.google.inputmethod.Japanese.Converter";

const DEFAULT_TARGETS = [
  "26NOV01=smol_dict.txt",
  "Stroke=stroke_dict.txt",
  "korean_caps=korean_caps.txt",
];

const NOUN = 1;
const ABBREVIATION = 2;
const POS_CODES: Record<string, number> = {
  "名詞": NOUN,
  "短縮よみ": ABBREVIATION,
};
const DIGITS_ONLY = /^[0-9]+$/;

const STORAGE_DICTIONARY = 2;
const DICTIONARY_NAME = 3, DICTIONARY_ENTRY = 4;
const ENTRY_KEY = 1, ENTRY_VALUE = 2, ENTRY_COMMENT = 4, ENTRY_POS = 5;

const VARINT = 0, FIXED64 = 1, BYTES = 2, FIXED32 = 5;

export interface Entry {
  key: string;
  value: string;
  comment: string;
  pos: number;
}

interface Field {
  number: number;
  wire: number;
  raw: Buffer;
  payload: Buffer;
}

function readVarint(buf: Buffer, start: number): [number, number] {
  let value = 0, scale = 1, i = start;
  for (;;) {
    if (i >= buf.length) throw new Error("truncated varint");
    const byte = buf[i++];
    value += (byte & 0x7f) * scale;
    scale *= 128;
    if (byte < 0x80) return [value, i];
  }
}

function fields(buf: Buffer): Field[] {
  const out: Field[] = [];
  let i = 0;
  while (i < buf.length) {
    const start = i;
    const [tag, afterTag] = readVarint(buf, i);
    const number = Math.floor(tag / 8), wire = tag % 8;
    let payloadStart = afterTag, end: number;
    if (wire === VARINT) {
      end = readVarint(buf, afterTag)[1];
    } else if (wire === BYTES) {
      const [length, afterLength] = readVarint(buf, afterTag);
      payloadStart = afterLength;
      end = afterLength + length;
    } else if (wire === FIXED64) {
      end = afterTag + 8;
    } else if (wire === FIXED32) {
      end = afterTag + 4;
    } else {
      throw new Error(`unknown wire type ${wire}`);
    }
    if (end > buf.length) throw new Error("truncated field");
    out.push({ number, wire, raw: buf.subarray(start, end), payload: buf.subarray(payloadStart, end) });
    i = end;
  }
  return out;
}

function encodeVarint(value: number): Buffer {
  const bytes: number[] = [];
  while (value >= 0x80) {
    bytes.push((value % 128) | 0x80);
    value = Math.floor(value / 128);
  }
  bytes.push(value);
  return Buffer.from(bytes);
}

function encodeBytes(number: number, payload: Buffer): Buffer {
  return Buffer.concat([encodeVarint(number * 8 + BYTES), encodeVarint(payload.length), payload]);
}

function encodeEntry({ key, value, comment, pos }: Entry): Buffer {
  return encodeBytes(DICTIONARY_ENTRY, Buffer.concat([
    encodeBytes(ENTRY_KEY, Buffer.from(key)),
    encodeBytes(ENTRY_VALUE, Buffer.from(value)),
    encodeBytes(ENTRY_COMMENT, Buffer.from(comment)),
    encodeVarint(ENTRY_POS * 8 + VARINT), encodeVarint(pos),
  ]));
}

function decodeEntry(payload: Buffer): Entry {
  const entry: Entry = { key: "", value: "", comment: "", pos: 0 };
  for (const field of fields(payload)) {
    if (field.number === ENTRY_KEY) entry.key = field.payload.toString();
    else if (field.number === ENTRY_VALUE) entry.value = field.payload.toString();
    else if (field.number === ENTRY_COMMENT) entry.comment = field.payload.toString();
    else if (field.number === ENTRY_POS) entry.pos = readVarint(field.payload, 0)[0];
  }
  return entry;
}

const dictionaryName = (dictionary: Field): string =>
  fields(dictionary.payload).find(f => f.number === DICTIONARY_NAME)?.payload.toString() ?? "";

const dictionariesIn = (db: Buffer): Field[] => fields(db).filter(f => f.number === STORAGE_DICTIONARY);

export function readDictionaries(db: Buffer): Map<string, Entry[]> {
  return new Map(dictionariesIn(db).map(dictionary => [
    dictionaryName(dictionary),
    fields(dictionary.payload).filter(f => f.number === DICTIONARY_ENTRY).map(f => decodeEntry(f.payload)),
  ]));
}

export function replaceEntries(db: Buffer, name: string, entries: Entry[]): Buffer {
  const matches = dictionariesIn(db).filter(dictionary => dictionaryName(dictionary) === name);
  if (matches.length !== 1) {
    const names = dictionariesIn(db).map(dictionaryName).join(", ");
    throw new Error(`expected one dictionary named "${name}", found ${matches.length} (have: ${names})`);
  }
  return Buffer.concat(fields(db).map(field => {
    if (!field.raw.equals(matches[0].raw)) return field.raw;
    const kept = fields(field.payload).filter(f => f.number !== DICTIONARY_ENTRY).map(f => f.raw);
    return encodeBytes(STORAGE_DICTIONARY, Buffer.concat([...kept, ...entries.map(encodeEntry)]));
  }));
}

const outranksNumberConversion = (key: string, pos: number): number =>
  pos === NOUN && DIGITS_ONLY.test(key) ? ABBREVIATION : pos;

export function parseDictFile(text: string, path = "dict"): Entry[] {
  return lines(text).map((line, i) => {
    const [key, value, tag, comment = ""] = line.split("\t");
    const pos = POS_CODES[tag];
    if (!key || !value || pos === undefined) throw new Error(`${path}:${i + 1}: malformed entry: ${line}`);
    return { key, value, comment, pos: outranksNumberConversion(key, pos) };
  });
}

function parseTarget(target: string): [name: string, path: string] {
  const at = target.lastIndexOf("=");
  if (at < 1) throw new Error(`--target must be name=file, got: ${target}`);
  return [target.slice(0, at), resolve(OUTPUT, target.slice(at + 1))];
}

const toLookup = (entries: Entry[]) => new Set(entries.map(e => `${e.key}\t${e.value}\t${e.comment}`));

function describeChange(name: string, before: Entry[], after: Entry[]): string {
  const old = toLookup(before);
  const updated = toLookup(after);
  const added = [...updated].filter(e => !old.has(e)).length;
  const removed = [...old].filter(e => !updated.has(e)).length;
  const counts = `${grouped(before.length)} -> ${grouped(after.length)} entries`;
  return `${name}: ${counts} (+${grouped(added)} -${grouped(removed)})`;
}

function backup(db: string, backups: string): string {
  mkdirSync(backups, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const path = join(backups, `user_dictionary.${stamp}.db`);
  copyFileSync(db, path);
  if (!readFileSync(path).equals(readFileSync(db))) throw new Error(`backup ${path} doesn't match ${db}`);
  return path;
}

const listBackups = (backups: string): string[] =>
  existsSync(backups) ? readdirSync(backups).filter(f => f.endsWith(".db")).sort().map(f => join(backups, f)) : [];

function writeDb(db: string, bytes: Buffer): void {
  const temp = `${db}.oneboard.tmp`;
  writeFileSync(temp, bytes, { mode: statSync(db).mode });
  renameSync(temp, db);
  if (!readFileSync(db).equals(bytes)) throw new Error(`${db} doesn't match what was written; use --rollback`);
}

function restartConverter(): void {
  const service = `gui/${userInfo().uid}/${CONVERTER_SERVICE}`;
  const { status } = spawnSync("launchctl", ["kickstart", "-k", service]);
  console.log(status === 0
    ? "Restarted the converter with the new dictionary."
    : `Couldn't restart ${CONVERTER_SERVICE}; log out and back in to load the new dictionary.`);
}

function refuseIfBeingEdited(db: string): void {
  if (db !== DB) return;
  const { status } = spawnSync("pgrep", ["-f", "DictionaryTool.app"]);
  if (status === 0) throw new Error("Dictionary Tool is open, and would overwrite this install. Close it and retry.");
}

function install(db: string, backups: string, targets: string[], dryRun: boolean, restart: boolean): void {
  const original = readFileSync(db);
  const current = readDictionaries(original);

  let updated = original;
  const expected = new Map(current);
  for (const [name, path] of targets.map(parseTarget)) {
    const entries = parseDictFile(readFileSync(path, "utf-8"), path);
    updated = replaceEntries(updated, name, entries);
    expected.set(name, entries);
    console.log(describeChange(name, current.get(name) ?? [], entries));
  }

  const result = readDictionaries(updated);
  for (const [name, entries] of expected) {
    if (result.get(name)?.length !== entries.length) {
      throw new Error(`"${name}" didn't survive re-parsing; nothing written`);
    }
  }
  if (result.size !== current.size) throw new Error("dictionary count changed; nothing written");

  if (dryRun) {
    console.log("Dry run: nothing written.");
    return;
  }
  console.log(`Backed up to ${backup(db, backups)}`);
  writeDb(db, updated);
  console.log(`Installed into ${db}`);
  if (restart) restartConverter();
}

function rollback(db: string, backups: string, from: string | undefined, restart: boolean): void {
  const source = from ?? listBackups(backups).at(-1);
  if (!source) throw new Error(`no backups in ${backups}`);
  const bytes = readFileSync(source);
  const names = [...readDictionaries(bytes).keys()].join(", ");
  console.log(`Saved the current version to ${backup(db, backups)}`);
  writeDb(db, bytes);
  console.log(`Restored ${source} (dictionaries: ${names})`);
  if (restart) restartConverter();
}

function main(): void {
  const { values: args } = parseArgs({
    options: {
      db: { type: "string", default: DB },
      backups: { type: "string", default: BACKUPS },
      target: { type: "string", multiple: true },
      "dry-run": { type: "boolean", default: false },
      rollback: { type: "boolean", default: false },
      from: { type: "string" },
      list: { type: "boolean", default: false },
      "no-restart": { type: "boolean", default: false },
    },
  });
  const db = resolve(args.db!), backups = resolve(args.backups!);

  if (args.list) {
    for (const path of listBackups(backups)) console.log(path);
    return;
  }
  if (!existsSync(db)) throw new Error(`${db} not found`);
  if (!args["dry-run"]) refuseIfBeingEdited(db);

  if (args.rollback) rollback(db, backups, args.from, !args["no-restart"]);
  else install(db, backups, args.target ?? DEFAULT_TARGETS, args["dry-run"]!, !args["no-restart"]);
}

if (isMain(import.meta)) main();
