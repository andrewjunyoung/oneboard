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
          text = noneStateAction.next;
          const terminator = keylayout.terminators.find(
            (term) => term.state === text
          );
          const terminatorOutput = terminator ? terminator.output : "";

          return SCRIPT_SAMPLES[text] ?? terminatorOutput;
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
