export interface ModifierKey {
  code: string | null;
  modifiers: string | null;
}

export interface KeyMapEntry {
  action: string | null;
  output: string | null;
}

export interface ActionCondition {
  next: string | null;
  output: string | null;
  state: string | null;
}

export interface Terminator {
  state: string | null;
  output: string | null;
}

export interface ParsedKeylayout {
  name?: string | null;
  group?: string | null;
  id?: string | null;
  layouts: unknown[];
  keyMapSets: Record<string, (string | null)[]>;
  keyMaps: Record<string, Record<string, KeyMapEntry>>;
  actions: Record<string, ActionCondition[]>;
  modifiers: Record<string, ModifierKey[]>;
  terminators: Terminator[];
}

function parseKeylayoutXML(xmlDoc: Document): ParsedKeylayout {
  const keylayout: ParsedKeylayout = {
    layouts: [],
    keyMapSets: {},
    keyMaps: {},
    actions: {},
    modifiers: {},
    terminators: [],
  };

  const keyboard = xmlDoc.getElementsByTagName("keyboard")[0];
  if (keyboard) {
    keylayout.name = keyboard.getAttribute("name");
    keylayout.group = keyboard.getAttribute("group");
    keylayout.id = keyboard.getAttribute("id");
  }

  const modifierMaps = xmlDoc.getElementsByTagName("modifierMap");
  for (const map of modifierMaps) {
    const id = String(map.getAttribute("id"));
    keylayout.modifiers[id] = [];
    const keys = map.getElementsByTagName("key");
    for (const key of keys) {
      keylayout.modifiers[id].push({
        code: key.getAttribute("code"),
        modifiers: key.getAttribute("modifiers"),
      });
    }
  }

  const keyMapSets = xmlDoc.getElementsByTagName("keyMapSet");
  for (const set of keyMapSets) {
    const id = String(set.getAttribute("id"));
    keylayout.keyMapSets[id] = [];
    const keyMaps = set.getElementsByTagName("keyMap");
    for (const map of keyMaps) {
      const index = map.getAttribute("index");
      keylayout.keyMapSets[id].push(index);
      keylayout.keyMaps[String(index)] = {};
      const keys = map.getElementsByTagName("key");
      for (const key of keys) {
        keylayout.keyMaps[String(index)][String(key.getAttribute("code"))] = {
          action: key.getAttribute("action"),
          output: key.getAttribute("output"),
        };
      }
    }
  }

  const actions = xmlDoc.getElementsByTagName("action");
  for (const action of actions) {
    const id = String(action.getAttribute("id"));
    keylayout.actions[id] = [];
    const whens = action.getElementsByTagName("when");
    for (const when of whens) {
      keylayout.actions[id].push({
        next: when.getAttribute("next"),
        output: when.getAttribute("output"),
        state: when.getAttribute("state"),
      });
    }
  }

  const terminators = xmlDoc.getElementsByTagName("terminators")[0];
  if (terminators) {
    const whens = terminators.getElementsByTagName("when");
    for (const when of whens) {
      keylayout.terminators.push({
        state: when.getAttribute("state"),
        output: when.getAttribute("output"),
      });
    }
  }

  return keylayout;
}


export async function loadKeylayoutFile(filePath: string): Promise<ParsedKeylayout | null> {
  try {
    const response = await fetch(filePath);
    if (!response.ok) {
      throw new Error(`Failed to load file: ${response.statusText}`);
    }

    const xmlText = await response.text();

    const parser = new DOMParser();
    const xmlDoc = parser.parseFromString(xmlText, "text/xml");

    if (xmlDoc.getElementsByTagName("parsererror").length > 0) {
      throw new Error("Error parsing XML");
    }

    const keylayoutObject = parseKeylayoutXML(xmlDoc);

    return keylayoutObject;
  } catch (error) {
    console.error("Error loading keylayout file:", error);
    return null;
  }
}

