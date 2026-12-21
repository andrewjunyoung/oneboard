import { useState, useEffect, forwardRef, useImperativeHandle } from "react";
import type { JSX } from "react";
import KeyboardView from "./KeyboardView";
import "./Keyboard.css";
import type { KeyFace } from "./KeyboardView";
import { classes } from "./classes";
import StatePicker from "./StatePicker";
import { usePhysicalKeys } from "./physicalKeys";
import { useModifiers } from "./useModifiers";
import type { Modifiers } from "./useModifiers";
import { loadKeylayoutFile } from "./parser";
import type { ParsedKeylayout } from "./parser";
import {
  getKeyOutputForLayer,
  getModifierString,
  findDeadKeySequence,
  IDLE_STATE,
  isKeyDead,
  nextStateOf,
  pressKey,
  stateOutputs,
} from "./Keylayout";
import type { EntryKey, KeySequence } from "./Keylayout";
import { useStrings } from "../../i18n/LanguageContext";

function isCombiningCharacter(text: string | null | undefined): boolean {
  const ranges = [
    [0x0300, 0x036f],
    [0x1ab0, 0x1aff],
    [0x1dc0, 0x1dff],
    [0x20d0, 0x20ff],
  ];

  if (!text || text.length === 0) return false;
  const codePoint = text.codePointAt(0);
  if (!codePoint) return false;

  for (const [start, end] of ranges) {
    if (codePoint >= start && codePoint <= end) {
      return true;
    }
  }

  return false;
}

export interface KeyboardHandle {
  searchKeyOutput: (query: string) => KeySequence | null;
}

const PREVIEW_LENGTH = 16;

function layerFor({ shift, alt, control }: Modifiers): number {
  if (control) return 6;
  if (shift) return alt ? 3 : 1;
  return alt ? 2 : 4;
}

const Keyboard = forwardRef<KeyboardHandle, object>((_props, ref) => {
  const strings = useStrings().keyboard;
  const [keylayout, setKeylayout] = useState<ParsedKeylayout | null>(null);
  const [currState, setCurrState] = useState<string>(IDLE_STATE);
  const [typed, setTyped] = useState("");
  const [hovered, setHovered] = useState<number | null>(null);
  const [hint, setHint] = useState<EntryKey | null>(null);
  const modifiers = useModifiers();
  const layer = layerFor(modifiers);

  const press = (code: number, pressLayer: number): boolean => {
    const { output, next } = pressKey(keylayout, currState, pressLayer, code);
    setCurrState(next);
    if (output) setTyped(text => text + output);
    return true;
  };

  const pressed = usePhysicalKeys({
    onKey: (code, event) => press(code, layerFor({
      shift: event.shiftKey,
      alt: event.altKey,
      control: event.ctrlKey,
    })),
    onSpace: () => {
      setCurrState(IDLE_STATE);
      setTyped(text => `${text} `);
      return true;
    },
    onBackspace: () => {
      setTyped(text => [...text].slice(0, -1).join(""));
      return true;
    },
    onEscape: () => {
      if (currState === IDLE_STATE) setTyped("");
      setCurrState(IDLE_STATE);
      return true;
    },
  });

  const simpleFace = (code: number): KeyFace => {
    const output = getKeyOutputForLayer(keylayout, currState, layer, code);
    const isDead = isKeyDead(keylayout, currState, layer, code);
    return {
      content: <div className="key-content">{output}</div>,
      className: classes(
        isDead && "dead-key",
        isCombiningCharacter(output) && "combining-key",
        hint?.code === code && "key-hint",
      ),
    };
  };

  function findKeyByOutput(searchOutput: string): KeySequence | null {
    if (!keylayout) return null;

    for (const indexKey in keylayout.keyMaps) {
      const keyMap = keylayout.keyMaps[indexKey];

      for (const codeKey in keyMap) {
        const keyData = keyMap[codeKey];

        if (keyData.output === searchOutput || keyData.action === searchOutput) {
          return {
            keyPress: getModifierString(indexKey),
            code: getKeyOutputForLayer(keylayout, currState, Number(indexKey), Number(codeKey)),
            deadKey: null,
          };
        }
      }
    }

    return findDeadKeySequence(keylayout, currState, searchOutput);
  }

  useImperativeHandle(ref, () => ({
    searchKeyOutput: (query: string) => findKeyByOutput(query),
  }));

  useEffect(() => {
    const fetchKeylayout = async (): Promise<void> => {
      const result = await loadKeylayoutFile("/dvorak.keylayout");
      if (result) setKeylayout(result);
    };
    fetchKeylayout();
  }, []);

  const legend = [
    {
      colour: "#920",
      label: strings.stateKey,
      help: strings.stateKeyHelp,
    },
    {
      colour: "#0066a0",
      label: strings.diacritic,
      help: strings.diacriticHelp,
    },
  ];

  const describeKey = (code: number): string => {
    const output = getKeyOutputForLayer(keylayout, currState, layer, code);
    const next = nextStateOf(keylayout, currState, layer, code);
    if (next) {
      const preview = stateOutputs(keylayout, next).slice(0, PREVIEW_LENGTH).join(" ");
      return `${strings.stateKey} ${output} → ${preview} · ${strings.stateKeyHelp[1]}`;
    }
    if (isCombiningCharacter(output)) return `${strings.diacritic} ${output} · ${strings.diacriticHelp[1]}`;
    return output;
  };

  const options: JSX.Element = (
    <>
      <div className="keyboard-legend">
        {legend.map(({ colour, label, help }) => (
          <span key={label} className="legend-help" tabIndex={0}>
            <span className="legend-swatch" style={{ backgroundColor: colour }} />
            <span className="legend-term">{label}</span>
            <span className="legend-tip" role="tooltip">
              {help.map(line => (
                <span key={line}>{line}</span>
              ))}
            </span>
          </span>
        ))}
      </div>

      <StatePicker
        keylayout={keylayout}
        state={currState}
        onStateChange={setCurrState}
        onEntryKeyHint={setHint}
      />
    </>
  );

  return (
    <>
      <output className="typed-line" aria-live="polite">
        {typed ? <span className="typed-text">{typed}</span> : <span className="typed-hint">{strings.typeHere}</span>}
        {currState !== IDLE_STATE && <span className="typed-state">{currState}</span>}
      </output>
      <KeyboardView
        face={simpleFace}
        modifiers={modifiers}
        pressed={pressed}
        options={options}
        footer={hovered === null ? strings.hoverHint : describeKey(hovered)}
        onKeyClick={code => press(code, layer)}
        onKeyHover={setHovered}
      />
    </>
  );
});

export default Keyboard;
