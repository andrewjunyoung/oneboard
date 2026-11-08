import type { JSX } from "react";
import KeyboardView from "../keyboard/KeyboardView.tsx";
import type { KeyFace } from "../keyboard/KeyboardView.tsx";
import { NO_MODIFIERS } from "../keyboard/modifiers.ts";
import type { KeyCap } from "./oracleData.ts";

export interface SheetKey {
  main: string;
  sub?: string;
  corner?: string;
  tone?: string;
}

interface CheatsheetKeyboardProps {
  caps: Record<string, KeyCap>;
  shapes: Record<string, string>;
  keys: Record<string, SheetKey>;
}

const LONG_MAIN = 2;

const glyphCount = (text: string): number => [...text.replace(/\s/g, "")].length;

const classes = (...names: (string | false | undefined)[]): string => names.filter(Boolean).join(" ");

export default function CheatsheetKeyboard({ caps, shapes, keys }: CheatsheetKeyboardProps): JSX.Element {
  const face = (code: number): KeyFace => {
    const cap = caps[code]?.base ?? "";
    if (!cap) return { content: null };
    const entry = keys[cap];
    return {
      className: classes("sheet-key", !entry && "sheet-unused", entry?.tone && `sheet-${entry.tone}`),
      content: (
        <div className="sheet-face">
          <span className="sheet-cap">{cap}</span>
          <span className={classes("sheet-shape", entry?.corner && "sheet-corner")}>
            {entry?.corner ?? shapes[cap] ?? ""}
          </span>
          {entry && (
            <span className={classes("sheet-main", glyphCount(entry.main) > LONG_MAIN && "sheet-long")}>
              {entry.main}
            </span>
          )}
          {entry?.sub && <span className="sheet-sub">{entry.sub}</span>}
        </div>
      ),
    };
  };

  return <KeyboardView face={face} modifiers={NO_MODIFIERS} showFunctionRow={false} />;
}
