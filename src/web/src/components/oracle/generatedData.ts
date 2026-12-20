import cheatsheetJson from "../../generated/cheatsheet.json?raw";
import keystrokesJson from "../../generated/keystrokes.json?raw";
import keystrokesWithoutModifiersJson from "../../generated/keystrokes_no_XYST.json?raw";
import type { CheatsheetData, OracleData } from "./oracleData";

export const CHEATSHEET: CheatsheetData = JSON.parse(cheatsheetJson);

export const KEYSTROKES: OracleData = JSON.parse(keystrokesJson);

export const KEYSTROKES_WITHOUT_MODIFIERS: OracleData = JSON.parse(keystrokesWithoutModifiersJson);
