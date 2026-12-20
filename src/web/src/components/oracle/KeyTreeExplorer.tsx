import { useCallback, useEffect, useMemo, useState } from "react";
import type { JSX } from "react";
import KeyboardView from "../keyboard/KeyboardView";
import type { KeyFace } from "../keyboard/KeyboardView";
import { LAYOUT_KEYS } from "../keyboard/layout";
import { useModifiers } from "../keyboard/useModifiers";
import type { Modifier } from "../keyboard/useModifiers";
import { buildTree, entriesByLength, isTypeable, measureOf, nodeAt } from "./keyTree";
import type { Measure, TreeNode } from "./keyTree";
import type { KeyCap, OracleData } from "./oracleData";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useStrings } from "../../i18n/LanguageContext";
import type { Strings } from "../../i18n/translations";
import "../keyboard/Keyboard.css";
import keyboardStyles from "./OracleKeyboard.module.css";
import styles from "./KeyTreeExplorer.module.css";

const RAMP = ["#0d366b", "#184f95", "#256abf", "#3987e5", "#6da7ec", "#9ec5f4", "#cde2fb"];

const channels = (color: string): number[] => [1, 3, 5].map(i => parseInt(color.slice(i, i + 2), 16));

function mix(from: string, to: string, t: number): string {
  const target = channels(to);
  const mixed = channels(from).map((v, i) => Math.round(v + (target[i] - v) * t));
  return "#" + mixed.map(v => v.toString(16).padStart(2, "0")).join("");
}

function rampAt(t: number, ramp = RAMP): string {
  const x = Math.min(1, Math.max(0, t)) * (ramp.length - 1);
  const i = Math.min(ramp.length - 2, Math.floor(x));
  return mix(ramp[i], ramp[i + 1], x - i);
}

const linear = (v: number): number => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);

function inkFor(color: string): string {
  const [r, g, b] = channels(color).map(v => linear(v / 255));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b < 0.25 ? "#ffffff" : "#0b0b0b";
}

const MAX_DECOMPOSITIONS = 20;

const MEASURES: Measure[] = ["weighted", "equal"];

function rankByFrequency(frequencies: Record<string, number>): Map<string, number> {
  const ordered = Object.entries(frequencies)
    .filter(([, frequency]) => frequency > 0)
    .sort(([, a], [, b]) => b - a);
  return new Map(ordered.map(([char], index) => [char, index + 1]));
}

function withoutWhitespace(value: string): string[] {
  return [...value].filter(char => !/\s/.test(char));
}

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

function describe(strings: Strings["keyTree"], prefix: string, key: string, node: TreeNode): string {
  const typed = node.chars.length ? node.chars.join(" ") : strings.intermediate;
  const below = strings.charsBelow(node.count.toLocaleString(), node.sample.join(""));
  return `${prefix}${key} → ${typed} · ${below}`;
}

function OracleKeyboard({
  tree,
  caps,
  shapes,
  ranks,
  path,
  measure,
  onPathChange,
}: OracleKeyboardProps): JSX.Element {
  const strings = useStrings().keyTree;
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
    const keyClasses = [
      keyboardStyles.key,
      !kid && keyboardStyles.unused,
      kid?.kids.size && keyboardStyles.branch,
    ];
    return {
      className: keyClasses.filter(Boolean).join(" "),
      style: fill ? { backgroundColor: fill, color: inkFor(fill) } : undefined,
      content: (
        <div className={keyboardStyles.face}>
          <span className={keyboardStyles.cap}>{keyLabel(key)}</span>
          <span className={keyboardStyles.shape}>{shapes[key] ?? ""}</span>
          <span className={kid?.chars.length ? keyboardStyles.exact : keyboardStyles.deeper}>{output}</span>
          {rank !== undefined && <span className={keyboardStyles.rank}>{rank.toLocaleString()}</span>}
        </div>
      ),
    };
  };

  const onModifierClick = (modifier: Modifier): void => {
    if (modifier === "shift") setShiftLatched(latched => !latched);
  };

  const hoveredKid = hovered === null ? undefined : kidAt(hovered);
  const detail = hoveredKid && hovered !== null
    ? describe(strings, prefix, keyAt(hovered), hoveredKid)
    : [
      `${prefix || strings.start} → ${node.chars.join(" ") || strings.intermediate}`,
      strings.chars(node.count.toLocaleString()),
    ].join(" · ");

  const options = (
    <div className={keyboardStyles.options}>
      <Button variant="outline" size="sm" disabled={!path.length} onClick={() => onPathChange(path.slice(0, -1))}>
        {strings.back}
      </Button>
      <Button variant="outline" size="sm" disabled={!path.length} onClick={() => onPathChange([])}>
        {strings.restart}
      </Button>
      <code className={keyboardStyles.prefix}>{prefix ? `${prefix}…` : strings.start}</code>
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
      <p className={keyboardStyles.detail}>{detail}</p>
      {unplaced.length > 0 && (
        <p className={keyboardStyles.note}>{strings.notOnKeyboard}{unplaced.map(keyLabel).join(" ")}</p>
      )}
    </div>
  );
}

interface KeyTreeExplorerProps {
  data: OracleData;
}

export default function KeyTreeExplorer({ data }: KeyTreeExplorerProps): JSX.Element {
  const strings = useStrings().keyTree;
  const [query, setQuery] = useState("");
  const [path, setPath] = useState<string[]>([]);
  const [measure, setMeasure] = useState<Measure>("weighted");

  const entries = useMemo(() => entriesByLength(data), [data]);
  const tree = useMemo(() => buildTree(entries, data.frequencies), [entries, data]);
  const keyOf = useMemo(() => new Map(entries), [entries]);
  const ranks = useMemo(() => rankByFrequency(data.frequencies), [data]);

  const onQuery = (value: string): void => {
    setQuery(value);
    const chars = withoutWhitespace(value);
    const key = keyOf.get(chars[0]);
    if (chars.length === 1) setPath(isTypeable(key) ? [...key].slice(0, -1) : []);
  };

  const onPathChange = useCallback((next: string[]) => setPath(next), []);

  const typedChars = withoutWhitespace(query);

  return (
    <section className={styles.explorer}>
      <h2>
        {strings.title}{" "}
        <span>{strings.detail}</span>
      </h2>
      <Input
        className="mb-2 h-10 text-lg md:text-lg"
        type="text"
        placeholder={strings.queryPlaceholder}
        aria-label={strings.queryLabel}
        value={query}
        onChange={event => onQuery(event.target.value)}
      />
      <p className={styles.result}>{typedChars.map(char => keyOf.get(char) ?? "?").join(" ")}</p>
      <div className={styles.decompositions} aria-label={strings.decompositions}>
        {typedChars.slice(0, MAX_DECOMPOSITIONS).filter(char => data.decompositions[char]).map((char, i) => (
          <div key={`${char}-${i}`}>
            <b>{char}</b>
            <code>{keyOf.get(char) ?? "?"}</code>
            <span>{data.decompositions[char]}</span>
          </div>
        ))}
      </div>
      <p className={styles.hint}>{strings.hint}</p>
      <div className="mb-1 flex gap-1" role="group" aria-label={strings.colourMeasure}>
        {MEASURES.map(value => (
          <Button
            key={value}
            variant={measure === value ? "secondary" : "outline"}
            size="sm"
            aria-pressed={measure === value}
            onClick={() => setMeasure(value)}
          >
            {strings[value]}
          </Button>
        ))}
      </div>
      <OracleKeyboard
        tree={tree}
        caps={data.caps}
        shapes={data.shapes}
        ranks={ranks}
        path={path}
        measure={measure}
        onPathChange={onPathChange}
      />
    </section>
  );
}
