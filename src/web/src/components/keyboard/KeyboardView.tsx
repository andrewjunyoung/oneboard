import type { CSSProperties, JSX, ReactNode } from "react";
import { classes } from "./classes.ts";
import { BOTTOM_ROW, HOME_ROW, NUMBER_ROW, TOP_ROW, TOP_ROW_END } from "./layout.ts";
import type { Modifier, Modifiers } from "./useModifiers.ts";

export interface KeyFace {
  content: ReactNode;
  className?: string;
  style?: CSSProperties;
}

interface KeyboardViewProps {
  face: (code: number) => KeyFace;
  modifiers: Modifiers;
  pressed?: ReadonlySet<number>;
  options?: ReactNode;
  footer?: ReactNode;
  showFunctionRow?: boolean;
  onKeyClick?: (code: number) => void;
  onKeyHover?: (code: number | null) => void;
  onModifierClick?: (modifier: Modifier) => void;
}

interface FixedKeyProps {
  label: string;
  width?: number;
  className?: string;
  onClick?: () => void;
}

const KEY_UNIT = 60;
const FUNCTION_KEY_GROUPS = [
  ["F1", "F2", "F3", "F4"],
  ["F5", "F6", "F7", "F8"],
  ["F9", "F10", "F11", "F12"],
];

const keySize = (width: number): CSSProperties => ({
  width: `${width * KEY_UNIT}px`,
  height: `${KEY_UNIT}px`,
});

function FixedKey({ label, width = 1, className, onClick }: FixedKeyProps): JSX.Element {
  return (
    <div className={classes("key", className)} style={keySize(width)} onClick={onClick}>
      <div className="key-content">{label}</div>
    </div>
  );
}

export default function KeyboardView({
  face,
  modifiers,
  pressed,
  options,
  footer,
  showFunctionRow = true,
  onKeyClick,
  onKeyHover,
  onModifierClick,
}: KeyboardViewProps): JSX.Element {
  const layoutKey = (code: number, width = 1): JSX.Element => {
    const { content, className, style } = face(code);
    return (
      <div
        key={code}
        className={classes("key", className, pressed?.has(code) && "key-pressed")}
        style={{ ...keySize(width), ...style }}
        onClick={onKeyClick && (() => onKeyClick(code))}
        onMouseEnter={onKeyHover && (() => onKeyHover(code))}
        onMouseLeave={onKeyHover && (() => onKeyHover(null))}
      >
        {content}
      </div>
    );
  };

  const modifierKey = (label: string, modifier: Modifier, width: number): JSX.Element => (
    <FixedKey
      label={label}
      width={width}
      className={classes("mod-key", modifiers[modifier] && "mod-active")}
      onClick={onModifierClick && (() => onModifierClick(modifier))}
    />
  );

  return (
    <div className="keyboard-container">
      <div className="keyboard">
        {options && <div className="keyboard-options">{options}</div>}

        {showFunctionRow && (
          <div className="keyboard-row">
            <FixedKey label="Esc" className="function-key" />
            {FUNCTION_KEY_GROUPS.map(group => [
              <div key={`spacer-${group[0]}`} className="key-spacer"></div>,
              ...group.map(label => <FixedKey key={label} label={label} className="function-key" />),
            ])}
          </div>
        )}

        <div className="keyboard-row">
          {NUMBER_ROW.map(code => layoutKey(code))}
          <FixedKey label="Backspace" width={2} />
        </div>

        <div className="keyboard-row">
          <FixedKey label="Tab" width={1.5} />
          {TOP_ROW.map(code => layoutKey(code))}
          {layoutKey(TOP_ROW_END, 1.5)}
        </div>

        <div className="keyboard-row">
          <FixedKey label="Caps Lock" width={1.75} className="mod-key" />
          {HOME_ROW.map(code => layoutKey(code))}
          <FixedKey label="Enter" width={2.4} className="mod-key" />
        </div>

        <div className="keyboard-row">
          {modifierKey("Shift", "shift", 2.25)}
          {BOTTOM_ROW.map(code => layoutKey(code))}
          {modifierKey("Shift", "shift", 3)}
        </div>

        <div className="keyboard-row">
          {modifierKey("Control", "control", 1.5)}
          <FixedKey label="Win" width={1.25} className="mod-key" />
          {modifierKey("Alt", "alt", 1.25)}
          <FixedKey label="Space" width={6.25} />
          {modifierKey("Alt", "alt", 1.25)}
          <FixedKey label="Win" width={1.25} className="mod-key" />
          <FixedKey label="Menu" width={1.25} className="mod-key" />
          {modifierKey("Control", "control", 1.6)}
        </div>

        {footer && <div className="keyboard-footer">{footer}</div>}
      </div>
    </div>
  );
}
