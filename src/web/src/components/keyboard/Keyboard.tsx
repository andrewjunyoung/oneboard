import { useState, useEffect, forwardRef, useImperativeHandle } from "react";
import type { JSX } from "react";
import KeyboardView from "./KeyboardView";
import "./Keyboard.css";
import type { KeyFace } from "./KeyboardView";
import { useModifiers } from "./useModifiers";
import type { Modifiers } from "./useModifiers";
import { loadKeylayoutFile } from "./parser";
import type { ParsedKeylayout } from "./parser";
import {
  getKeyOutputForLayer,
  getModifierString,
  findDeadKeySequence,
  isKeyDead,
} from "./Keylayout";
import type { KeySequence } from "./Keylayout";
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

const ALL_LAYERS = [1, 2, 3, 4];
const REGION_POSITIONS = ["nw", "se", "ne", "sw"];

function layerFor({ shift, alt, control }: Modifiers): number {
  if (control) return 6;
  if (shift) return alt ? 3 : 1;
  return alt ? 2 : 4;
}

function collectStates(keylayout: ParsedKeylayout): string[] {
  const states = new Set<string>();
  Object.values(keylayout.actions).forEach(action => {
    action.forEach(condition => {
      if (condition.next) states.add(condition.next);
      if (condition.state && condition.state !== "none") states.add(condition.state);
    });
  });
  keylayout.terminators.forEach(terminator => {
    if (terminator.state) states.add(terminator.state);
  });
  return Array.from(states).sort();
}

const Keyboard = forwardRef<KeyboardHandle, object>((_props, ref) => {
  const strings = useStrings().keyboard;
  const [keylayout, setKeylayout] = useState<ParsedKeylayout | null>(null);
  const [availableStates, setAvailableStates] = useState<string[]>([]);
  const [seeEverything, setSeeEverything] = useState(false);
  const [currState, setCurrState] = useState<string>("");
  const modifiers = useModifiers();
  const layer = layerFor(modifiers);

  const simpleFace = (code: number): KeyFace => {
    const output = getKeyOutputForLayer(keylayout, currState, layer, code);
    const isDead = isKeyDead(keylayout, currState, layer, code);
    return {
      content: <div className="key-content">{output}</div>,
      className: [isDead && "dead-key", isCombiningCharacter(output) && "combining-key"].filter(Boolean).join(" "),
    };
  };

  const detailedFace = (code: number): KeyFace => ({
    content: (
      <div className="detailed-key">
        {ALL_LAYERS.map((keyLayer, i) => {
          const output = getKeyOutputForLayer(keylayout, currState, keyLayer, code);
          const regionClasses = [
            "key-region",
            `key-region-${REGION_POSITIONS[i]}`,
            isKeyDead(keylayout, currState, keyLayer, code) && "dead-region",
            isCombiningCharacter(output) && "combining-region",
          ];
          return (
            <div key={keyLayer} className={regionClasses.filter(Boolean).join(" ")}>
              <span>{output}</span>
            </div>
          );
        })}
      </div>
    ),
  });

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
      if (result) {
        setKeylayout(result);
        setAvailableStates(["default"].concat(collectStates(result)));
      }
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

  const options: JSX.Element = (
    <>
      <label className="checkbox-label">
        <input
          type="checkbox"
          checked={seeEverything}
          onChange={event => setSeeEverything(event.target.checked)}
        />
        {strings.seeEverything}
      </label>

      {seeEverything && (
        <div className="key-legend">
          <div className="legend-item">
            <div className="legend-color sw"></div>
            <span>{strings.normal}</span>
          </div>
          <div className="legend-item">
            <div className="legend-color nw"></div>
            <span>{strings.shift}</span>
          </div>
          <div className="legend-item">
            <div className="legend-color se"></div>
            <span>{strings.alt}</span>
          </div>
          <div className="legend-item">
            <div className="legend-color ne"></div>
            <span>{strings.altShift}</span>
          </div>
        </div>
      )}
      <div className="keyboard-legend">
        {legend.map(({ colour, label, help }) => (
          <span key={label} className="legend-help" title={help.join("\n")}>
            <span className="legend-swatch" style={{ backgroundColor: colour }} />
            {label}
            <sup>(?)</sup>
          </span>
        ))}
      </div>

      <div className="state-selector">
        <select
          value={currState}
          onChange={event => setCurrState(event.target.value)}
          aria-label={strings.selectState}
        >
          {availableStates.map(state => (
            <option key={state} value={state}>
              {state}
            </option>
          ))}
        </select>
      </div>
    </>
  );

  return (
    <KeyboardView
      face={seeEverything ? detailedFace : simpleFace}
      modifiers={modifiers}
      options={options}
    />
  );
});

export default Keyboard;
