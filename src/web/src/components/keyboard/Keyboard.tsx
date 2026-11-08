import { useState, useEffect, forwardRef, useImperativeHandle } from "react";
import type { JSX } from "react";
import KeyboardLegend from "./KeyboardLegend";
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
import { isCombiningCharacter } from "./Key";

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

  const options: JSX.Element = (
    <>
      <label className="checkbox-label">
        <input
          type="checkbox"
          checked={seeEverything}
          onChange={e => setSeeEverything(e.target.checked)}
        />
        See everything
      </label>

      {seeEverything && (
        <div className="key-legend">
          <div className="legend-item">
            <div className="legend-color sw"></div>
            <span>Normal</span>
          </div>
          <div className="legend-item">
            <div className="legend-color nw"></div>
            <span>Shift</span>
          </div>
          <div className="legend-item">
            <div className="legend-color se"></div>
            <span>Alt</span>
          </div>
          <div className="legend-item">
            <div className="legend-color ne"></div>
            <span>Alt+Shift</span>
          </div>
        </div>
      )}
      <KeyboardLegend />

      <div className="state-selector">
        <select
          value={currState}
          onChange={e => setCurrState(e.target.value)}
          className="state-dropdown"
        >
          <option value="">Select a state...</option>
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
