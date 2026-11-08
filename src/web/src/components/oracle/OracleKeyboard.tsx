import { useEffect, useState } from "react";
import type { JSX } from "react";
import KeyboardView from "../keyboard/KeyboardView";
import "../keyboard/Keyboard.css";
import type { KeyFace } from "../keyboard/KeyboardView";
import { LAYOUT_KEYS } from "../keyboard/layout";
import { useModifiers } from "../keyboard/useModifiers";
import type { Modifier } from "../keyboard/useModifiers";
import { measureOf, nodeAt } from "./keyTree";
import type { Measure, TreeNode } from "./keyTree";
import type { KeyCap } from "./oracleData";
import { inkFor, rampAt } from "./ramp";
import styles from "./OracleKeyboard.module.css";

interface OracleKeyboardProps {
  tree: TreeNode;
  caps: Record<string, KeyCap>;
  shapes: Record<string, string>;
  ranks: Map<string, number>;
  path: string[];
  measure: Measure;
  onPathChange: (path: string[]) => void;
}

const EDITABLE = "input, textarea, select, [contenteditable]";

const keyLabel = (key: string): string => (key === " " ? "space" : key);

function describe(prefix: string, key: string, node: TreeNode): string {
  const typed = node.chars.length ? node.chars.join(" ") : "(intermediate)";
  const below = `${node.count.toLocaleString()} chars from here: ${node.sample.join("")}`;
  return `${prefix}${key} → ${typed} · ${below}`;
}

export default function OracleKeyboard({
  tree,
  caps,
  shapes,
  ranks,
  path,
  measure,
  onPathChange,
}: OracleKeyboardProps): JSX.Element {
  const modifiers = useModifiers();
  const [shiftLatched, setShiftLatched] = useState(false);
  const [hovered, setHovered] = useState<number | null>(null);
  const shifted = modifiers.shift || shiftLatched;
  const node = nodeAt(tree, path);
  const prefix = path.join("");

  const keyAt = (code: number, shift = shifted): string => {
    const cap = caps[code];
    return cap ? (shift ? cap.shift : cap.base) : "";
  };
  const kidAt = (code: number): TreeNode | undefined => node.kids.get(keyAt(code));

  const visible = LAYOUT_KEYS.flatMap(code => [keyAt(code, false), keyAt(code, true)]);
  const max = Math.max(0, ...visible.map(key => node.kids.get(key)).map(kid => (kid ? measureOf(kid, measure) : 0)));
  const placed = new Set(visible);
  const unplaced = [...tree.kids.keys()].filter(key => !placed.has(key));

  const descend = (key: string): void => {
    if (node.kids.get(key)?.kids.size) onPathChange([...path, key]);
  };

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.target instanceof Element && event.target.closest(EDITABLE)) return;
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      if (event.key === "Backspace" && path.length) {
        event.preventDefault();
        onPathChange(path.slice(0, -1));
      } else if (event.key === "Escape") {
        onPathChange([]);
      } else if (event.key.length === 1 && nodeAt(tree, path).kids.get(event.key)?.kids.size) {
        event.preventDefault();
        onPathChange([...path, event.key]);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [tree, path, onPathChange]);

  const face = (code: number): KeyFace => {
    const key = keyAt(code);
    const kid = kidAt(code);
    if (!key) return { content: null };
    const fill = kid && max ? rampAt(measureOf(kid, measure) / max) : undefined;
    const output = kid ? kid.chars[0] ?? kid.sample[0] : "";
    const rank = output ? ranks.get(output) : undefined;
    return {
      className: [styles.key, !kid && styles.unused, kid?.kids.size && styles.branch].filter(Boolean).join(" "),
      style: fill ? { backgroundColor: fill, color: inkFor(fill) } : undefined,
      content: (
        <div className={styles.face}>
          <span className={styles.cap}>{keyLabel(key)}</span>
          <span className={styles.shape}>{shapes[key] ?? ""}</span>
          <span className={kid?.chars.length ? styles.exact : styles.deeper}>{output}</span>
          {rank !== undefined && <span className={styles.rank}>{rank.toLocaleString()}</span>}
        </div>
      ),
    };
  };

  const onModifierClick = (modifier: Modifier): void => {
    if (modifier === "shift") setShiftLatched(latched => !latched);
  };

  const hoveredKid = hovered === null ? undefined : kidAt(hovered);
  const detail = hoveredKid && hovered !== null
    ? describe(prefix, keyAt(hovered), hoveredKid)
    : `${prefix || "start"} → ${node.chars.join(" ") || "(intermediate)"} · ${node.count.toLocaleString()} chars`;

  const options = (
    <div className={styles.options}>
      <button type="button" disabled={!path.length} onClick={() => onPathChange(path.slice(0, -1))}>
        Back
      </button>
      <button type="button" disabled={!path.length} onClick={() => onPathChange([])}>
        Start
      </button>
      <code className={styles.prefix}>{prefix ? `${prefix}…` : "start"}</code>
    </div>
  );

  return (
    <div>
      <KeyboardView
        face={face}
        modifiers={{ ...modifiers, shift: shifted }}
        options={options}
        onKeyClick={code => descend(keyAt(code))}
        onKeyHover={setHovered}
        onModifierClick={onModifierClick}
      />
      <p className={styles.detail}>{detail}</p>
      {unplaced.length > 0 && (
        <p className={styles.note}>Not on the keyboard: {unplaced.map(keyLabel).join(" ")}</p>
      )}
    </div>
  );
}
