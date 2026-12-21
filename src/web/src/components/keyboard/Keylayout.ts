import type { ParsedKeylayout } from "./parser";

const SCRIPT_SAMPLES: Record<string, string> = {
  arab: "ا",
  armn: "ա",
  beng: "অ",
  cans: "ᐁ",
  cyrl: "А",
  deva: "अ",
  geez: "ሀ",
  geor: "ა",
  grek: "α",
  hebr: "א",
  hira: "あ",
  kata: "ア",
  khmr: "ក",
  laoo: "ກ",
  latn_hook_palatal: "ƫ",
  latn_hook_retroflex: "ɖ",
  latn_hook_top: "ɓ",
  mong: "ᠠ",
  mymr: "က",
  sinh: "අ",
  taml: "அ",
  tfng: "ⴰ",
  thaa: "ހ",
  thai: "ก",
  tibt: "ཀ",
};

interface KeyLocation {
  keyPress: string | null;
  code: string;
}

interface DeadKeyInfo {
  state: string | null;
  press: string | null;
  code: string | null;
}

export interface KeySequence extends KeyLocation {
  deadKey: DeadKeyInfo | null;
}

function processSpecialCharacter(text: string): string {
  switch (text) {
    case "U+0022;":
      return '"';
    case "U+0026;":
      return "&";
    case "U+0027;":
      return "'";
    case "U+003C;":
      return "<";
    case "U+003E;":
      return ">";
    default:
      return text;
  }
}

export const getKeyOutputForLayer = (
  keylayout: ParsedKeylayout | null,
  currState: string,
  layerNum: number,
  code: number
): string => {
  if (
    !keylayout ||
    !keylayout.keyMaps[layerNum] ||
    !keylayout.keyMaps[layerNum][code]
  ) {
    return "";
  }

  const keyData = keylayout.keyMaps[layerNum][code];
  let text = keyData.output || "";

  if (currState && currState !== "default" && currState !== "") {
    if (keyData.action && keylayout.actions[keyData.action]) {
      const stateAction = keylayout.actions[keyData.action].find(
        (condition) => condition.state === currState
      );

      if (stateAction && stateAction.output) {
        return processSpecialCharacter(stateAction.output);
      } else if (stateAction && stateAction.next) {
        return stateSample(keylayout, stateAction.next);
      } else {
        return "";
      }
    } else {
      return "";
    }
  } else {
    if (keyData.action && keylayout.actions[keyData.action]) {
      const isDeadKeyAction = keylayout.actions[keyData.action].some(
        (condition) =>
          condition.state === "none" &&
          (!condition.output || condition.output === "") &&
          condition.next
      );

      if (isDeadKeyAction) {
        const noneStateAction = keylayout.actions[keyData.action].find(
          (condition) =>
            condition.state === "none" &&
            (!condition.output || condition.output === "")
        );

        if (noneStateAction && noneStateAction.next) {
          return stateSample(keylayout, noneStateAction.next);
        }
      } else {
        const noneStateAction = keylayout.actions[keyData.action].find(
          (condition) => condition.state === "none"
        );

        if (noneStateAction && noneStateAction.output) {
          text = noneStateAction.output;
        } else {
          text = keyData.action || "";
        }
      }
    } else if (!text) {
      text = keyData.action || "";
    }

    return processSpecialCharacter(text);
  }
};

export const IDLE_STATE = "default";

export interface KeyPress {
  output: string;
  next: string;
}

const isIdle = (state: string): boolean => state === "" || state === IDLE_STATE;

function terminatorOf(keylayout: ParsedKeylayout, state: string): string {
  if (isIdle(state)) return "";
  return keylayout.terminators.find(terminator => terminator.state === state)?.output ?? "";
}

export function entryStates(keylayout: ParsedKeylayout | null): string[] {
  if (!keylayout) return [];
  const entries = Object.values(keylayout.actions)
    .flat()
    .filter(condition => condition.state === "none" && condition.next && !condition.output)
    .map(condition => condition.next ?? "");
  return [...new Set(entries)];
}

const BASE_LAYER = "4";
const ENTRY_LAYERS = [4, 1, 2, 3, 6];
const LAYER_MODIFIERS: Record<number, string[]> = {
  1: ["Shift"],
  2: ["Alt"],
  3: ["Alt", "Shift"],
  4: [],
  6: ["Control"],
};

export interface EntryKey {
  layer: number;
  code: number;
}

export function entryKeyOf(keylayout: ParsedKeylayout | null, state: string): EntryKey | null {
  if (!keylayout) return null;
  for (const layer of ENTRY_LAYERS) {
    const keyMap = keylayout.keyMaps[layer] ?? {};
    for (const code of Object.keys(keyMap).map(Number).sort((a, b) => a - b)) {
      if (nextStateOf(keylayout, IDLE_STATE, layer, code) === state) return { layer, code };
    }
  }
  return null;
}

export function entryShortcut(keylayout: ParsedKeylayout | null, { layer, code }: EntryKey): string[] {
  const cap = getKeyOutputForLayer(keylayout, IDLE_STATE, Number(BASE_LAYER), code);
  return [...(LAYER_MODIFIERS[layer] ?? []), cap];
}
const outputsByLayout = new WeakMap<ParsedKeylayout, Map<string, string[]>>();

function collectStateOutputs(keylayout: ParsedKeylayout): Map<string, string[]> {
  const outputs = new Map<string, string[]>();
  const layers = Object.keys(keylayout.keyMaps).sort((a, b) => Number(b === BASE_LAYER) - Number(a === BASE_LAYER));
  for (const layer of layers) {
    const keyMap = keylayout.keyMaps[layer];
    for (const code of Object.keys(keyMap).sort((a, b) => Number(a) - Number(b))) {
      const action = keyMap[code].action;
      for (const condition of (action && keylayout.actions[action]) || []) {
        if (!condition.state || !condition.output) continue;
        const known = outputs.get(condition.state) ?? [];
        const output = processSpecialCharacter(condition.output);
        if (!known.includes(output)) outputs.set(condition.state, [...known, output]);
      }
    }
  }
  return outputs;
}

export function stateOutputs(keylayout: ParsedKeylayout | null, state: string): string[] {
  if (!keylayout) return [];
  const cached = outputsByLayout.get(keylayout) ?? collectStateOutputs(keylayout);
  outputsByLayout.set(keylayout, cached);
  return cached.get(state) ?? [];
}

export function stateSample(keylayout: ParsedKeylayout | null, state: string): string {
  const terminator = keylayout?.terminators.find(candidate => candidate.state === state)?.output ?? "";
  return SCRIPT_SAMPLES[state] ?? (processSpecialCharacter(terminator) || stateOutputs(keylayout, state)[0] || "");
}

export function nextStateOf(
  keylayout: ParsedKeylayout | null,
  currState: string,
  layerNum: number,
  code: number,
): string | null {
  const action = keylayout?.keyMaps[layerNum]?.[code]?.action;
  const conditions = (action && keylayout?.actions[action]) || [];
  const stateName = isIdle(currState) ? "none" : currState;
  const condition = conditions.find(candidate => candidate.state === stateName);
  return condition?.next && !condition.output ? condition.next : null;
}

export function pressKey(
  keylayout: ParsedKeylayout | null,
  currState: string,
  layerNum: number,
  code: number,
): KeyPress {
  const keyData = keylayout?.keyMaps[layerNum]?.[code];
  if (!keylayout || !keyData) return { output: "", next: currState };
  const interrupted = terminatorOf(keylayout, currState);
  const conditions = keyData.action ? keylayout.actions[keyData.action] : undefined;
  if (!conditions) {
    const plain = keyData.output ?? keyData.action ?? "";
    return { output: interrupted + processSpecialCharacter(plain), next: IDLE_STATE };
  }
  const stateName = isIdle(currState) ? "none" : currState;
  const condition = conditions.find(candidate => candidate.state === stateName);
  if (condition?.next && !condition.output) return { output: "", next: condition.next };
  if (condition?.output) return { output: processSpecialCharacter(condition.output), next: IDLE_STATE };
  const plain = conditions.find(candidate => candidate.state === "none")?.output ?? "";
  return { output: interrupted + processSpecialCharacter(plain), next: IDLE_STATE };
}

export const isKeyDead = (
  keylayout: ParsedKeylayout | null,
  currState: string,
  layerNum: number,
  code: number
): boolean => {
  if (
    !keylayout ||
    !keylayout.keyMaps[layerNum] ||
    !keylayout.keyMaps[layerNum][code]
  ) {
    return false;
  }

  const keyData = keylayout.keyMaps[layerNum][code];

  if (keyData.action && keylayout.actions[keyData.action]) {
    if (currState && currState !== "default" && currState !== "") {
      return keylayout.actions[keyData.action].some(
        (condition) =>
          condition.state === currState &&
          (!condition.output || condition.output === "") &&
          condition.next
      );
    } else {
      return keylayout.actions[keyData.action].some(
        (condition) =>
          condition.state === "none" &&
          (!condition.output || condition.output === "") &&
          condition.next
      );
    }
  }

  return false;
};

export function getModifierString(indexKey: string): string | null {
  switch (indexKey) {
    case "1":
      return "shift";
    case "2":
      return "alt";
    case "3":
      return "alt + shift";
    case "4":
      return "";
    case "6":
      return "control";
    default:
      return null;
  }
}

function findKeyForState(
  keylayout: ParsedKeylayout | null,
  targetState: string | null
): KeyLocation | null {
  if (!keylayout) return null;

  for (const indexKey in keylayout.keyMaps) {
    const keyMap = keylayout.keyMaps[indexKey];
    for (const keyCode in keyMap) {
      const keyData = keyMap[keyCode];
      const action = keylayout.actions[String(keyData.action)];

      if (!action) continue;

      for (const i in action) {
        const condition = action[i];
        if (
          condition.state === "none" &&
          condition.output === null &&
          condition.next === targetState
        ) {
          return {
            keyPress: getModifierString(indexKey),
            code: "",
          };
        }
      }
    }
  }

  return null;
}

export function findDeadKeySequence(
  keylayout: ParsedKeylayout | null,
  currState: string,
  searchOutput: string
): KeySequence | null {
  if (!keylayout) return null;

  for (const indexKey in keylayout.keyMaps) {
    const keyMap = keylayout.keyMaps[indexKey];

    for (const codeKey in keyMap) {
      const keyData = keyMap[codeKey];

      if (keyData.action && keylayout.actions[keyData.action]) {
        for (const state of keylayout.actions[keyData.action]) {
          if (state.output === searchOutput) {
            const stateKeyInfo = findKeyForState(keylayout, state.state);

            return {
              keyPress: getModifierString(indexKey),
              code: getKeyOutputForLayer(keylayout, currState, Number(indexKey), Number(codeKey)),
              deadKey: {
                state: state.state,
                press: stateKeyInfo ? stateKeyInfo.keyPress : null,
                code: stateKeyInfo ? stateKeyInfo.code : null,
              },
            };
          }
        }
      }
    }
  }

  return null;
}
