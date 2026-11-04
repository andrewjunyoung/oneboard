// CSV reading and writing with the same quoting rules as Python's csv module.
import { readFileSync, writeFileSync } from "node:fs";

export type Row = Record<string, string>;

/** Parse CSV text into rows of fields. Blank lines are skipped. */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [], field = "", i = 0, quoted = false, started = false;
  const endField = () => { row.push(field); field = ""; quoted = false; started = false; };
  const endRow = () => {
    endField();
    if (!(row.length === 1 && row[0] === "")) rows.push(row);
    row = [];
  };
  while (i < text.length) {
    const c = text[i];
    if (quoted) {
      if (c === '"') {
        if (text[i + 1] === '"') { field += '"'; i += 2; continue; }
        quoted = false;  // closing quote; anything after it is kept as-is
      } else {
        field += c;
      }
      i++;
    } else if (c === '"' && !started) {
      quoted = started = true;
      i++;
    } else if (c === ",") {
      endField();
      i++;
    } else if (c === "\n" || c === "\r") {
      endRow();
      i += c === "\r" && text[i + 1] === "\n" ? 2 : 1;
    } else {
      field += c;
      started = true;
      i++;
    }
  }
  if (started || field || row.length) endRow();
  return rows;
}

/** Like csv.DictReader: one object per row, keyed by the header. */
export function readCsv(path: string): { header: string[]; rows: Row[] } {
  const [header = [], ...body] = parseCsv(readFileSync(path, "utf-8"));
  const rows = body.map(fields => Object.fromEntries(header.map((h, i) => [h, fields[i] ?? ""])));
  return { header, rows };
}

// Strings pandas.read_csv treats as missing.
const NA = new Set(["", "#N/A", "#N/A N/A", "#NA", "-1.#IND", "-1.#QNAN", "-NaN", "-nan", "1.#IND",
  "1.#QNAN", "<NA>", "N/A", "NA", "NULL", "NaN", "None", "n/a", "nan", "null"]);

/** A missing cell, as pandas would read it. */
export const isNA = (v: string | undefined | null): v is undefined | null | "" =>
  v === undefined || v === null || NA.has(v);

/** Python's str() of a pandas cell: missing cells print as "nan". */
export const pdStr = (v: string | undefined | null): string => (isNA(v) ? "nan" : v);

function quote(field: string): string {
  return /[",\r\n]/.test(field) ? '"' + field.replace(/"/g, '""') + '"' : field;
}

/** Format rows like csv.writer (lineEnd "\r\n") or DataFrame.to_csv (lineEnd "\n"). */
export function formatCsv(rows: (string | number)[][], lineEnd = "\r\n"): string {
  return rows.map(r => (r.length === 1 && r[0] === "" ? '""' : r.map(f => quote(String(f))).join(","))
    + lineEnd).join("");
}

/** Write rows like DataFrame.to_csv(index=False); missing cells are left empty. */
export function writeCsv(path: string, header: string[], rows: Row[]): void {
  const cells = rows.map(r => header.map(h => (isNA(r[h]) ? "" : r[h])));
  writeFileSync(path, formatCsv([header, ...cells], "\n"));
}
