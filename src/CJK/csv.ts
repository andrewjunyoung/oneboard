import { readFileSync, writeFileSync } from "node:fs";

export type Row = Record<string, string>;

export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [], field = "", i = 0, quoted = false, started = false;
  const endField = () => {
    row.push(field);
    field = "";
    quoted = false;
    started = false;
  };
  const endRow = () => {
    endField();
    if (!(row.length === 1 && row[0] === "")) rows.push(row);
    row = [];
  };
  while (i < text.length) {
    const c = text[i];
    if (quoted) {
      if (c === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i += 2;
          continue;
        }
        quoted = false;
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

export function readCsv(path: string): { header: string[]; rows: Row[] } {
  const [header = [], ...body] = parseCsv(readFileSync(path, "utf-8"));
  const rows = body.map(fields => Object.fromEntries(header.map((h, i) => [h, fields[i] ?? ""])));
  return { header, rows };
}

function quote(field: string): string {
  return /[",\r\n]/.test(field) ? '"' + field.replace(/"/g, '""') + '"' : field;
}

export function formatCsv(rows: (string | number)[][]): string {
  const formatRow = (row: (string | number)[]): string =>
    row.length === 1 && row[0] === "" ? '""' : row.map(field => quote(String(field))).join(",");
  return rows.map(row => formatRow(row) + "\n").join("");
}

export function writeCsv(path: string, header: string[], rows: Row[]): void {
  const cells = rows.map(row => header.map(column => row[column] ?? ""));
  writeFileSync(path, formatCsv([header, ...cells]));
}
