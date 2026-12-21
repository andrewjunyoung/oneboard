import type { JSX } from "react";
import { classes } from "./classes";
import { IDLE_STATE, entryKeyOf, entryShortcut, entryStates, stateSample } from "./Keylayout";
import type { EntryKey } from "./Keylayout";
import type { ParsedKeylayout } from "./parser";
import { useLanguage, useStrings } from "../../i18n/LanguageContext";

const SCRIPT_CODES: Record<string, string> = {
  arab: "Arab",
  armn: "Armn",
  beng: "Beng",
  cans: "Cans",
  cyrl: "Cyrl",
  deva: "Deva",
  geez: "Ethi",
  geor: "Geor",
  grek: "Grek",
  hebr: "Hebr",
  hrkt: "Jpan",
  khmr: "Khmr",
  laoo: "Laoo",
  mong: "Mong",
  mymr: "Mymr",
  sinh: "Sinh",
  taml: "Taml",
  tfng: "Tfng",
  thaa: "Thaa",
  thai: "Thai",
  tibt: "Tibt",
};

const IPA_STATES: ReadonlySet<string> = new Set(["latn_tones"]);
const LATIN_CODE = "Latn";
const LATIN_SAMPLE = "a";
const EXIT_SHORTCUT = ["Esc"];

interface StatePickerProps {
  keylayout: ParsedKeylayout | null;
  state: string;
  onStateChange: (state: string) => void;
  onEntryKeyHint?: (key: EntryKey | null) => void;
}

interface Choice {
  state: string;
  label: string;
  sample: string;
  entryKey: EntryKey | null;
}

interface Section {
  title: string;
  choices: Choice[];
}

function activeEntry(entries: string[], state: string): string {
  const owners = entries.filter(entry => state === entry || state.startsWith(`${entry}_`));
  return owners.sort((a, b) => b.length - a.length)[0] ?? IDLE_STATE;
}

function readable(state: string): string {
  return state.replace(/_/g, " ");
}

export default function StatePicker({
  keylayout,
  state,
  onStateChange,
  onEntryKeyHint,
}: StatePickerProps): JSX.Element {
  const strings = useStrings().keyboard;
  const { language } = useLanguage();
  const scriptNames = new Intl.DisplayNames([language], { type: "script" });
  const entries = entryStates(keylayout);
  const active = activeEntry(entries, state);
  const extraLabels: Record<string, string> = strings.states;

  const scriptName = (code: string): string => scriptNames.of(code) ?? code;
  const choiceFor = (entry: string): Choice => ({
    state: entry,
    label: extraLabels[entry] ?? (SCRIPT_CODES[entry] ? scriptName(SCRIPT_CODES[entry]) : readable(entry)),
    sample: stateSample(keylayout, entry),
    entryKey: entryKeyOf(keylayout, entry),
  });
  const shortcutOf = (choice: Choice): string[] => (
    choice.entryKey && choice.state !== active ? entryShortcut(keylayout, choice.entryKey) : EXIT_SHORTCUT
  );
  const hintFor = (choice: Choice): EntryKey | null => (choice.state === active ? null : choice.entryKey);

  const byLabel = (a: Choice, b: Choice): number => a.label.localeCompare(b.label, language);
  const choicesWhere = (belongs: (entry: string) => boolean): Choice[] => (
    entries.filter(belongs).map(choiceFor).sort(byLabel)
  );
  const isScript = (entry: string): boolean => entry in SCRIPT_CODES;
  const isIpa = (entry: string): boolean => IPA_STATES.has(entry);
  const latin: Choice = {
    state: IDLE_STATE,
    label: scriptName(LATIN_CODE),
    sample: LATIN_SAMPLE,
    entryKey: null,
  };
  const sections: Section[] = [
    { title: strings.sections.scripts, choices: [latin, ...choicesWhere(isScript)] },
    { title: strings.sections.symbols, choices: choicesWhere(entry => !isScript(entry) && !isIpa(entry)) },
    { title: strings.sections.ipa, choices: choicesWhere(isIpa) },
  ];

  return (
    <div className="state-picker" aria-label={strings.selectState}>
      {sections.filter(section => section.choices.length > 0).map(section => (
        <div key={section.title} className="state-section" role="group" aria-label={section.title}>
          <span className="state-section-title">{section.title}</span>
          <div className="state-chips">
            {section.choices.map(choice => {
              const shortcut = shortcutOf(choice);
              return (
                <button
                  key={choice.state}
                  type="button"
                  className={classes("state-chip", choice.state === active && "state-chip-active")}
                  aria-pressed={choice.state === active}
                  aria-keyshortcuts={shortcut.join("+")}
                  onClick={() => onStateChange(choice.state === active ? IDLE_STATE : choice.state)}
                  onMouseEnter={() => onEntryKeyHint?.(hintFor(choice))}
                  onMouseLeave={() => onEntryKeyHint?.(null)}
                  onFocus={() => onEntryKeyHint?.(hintFor(choice))}
                  onBlur={() => onEntryKeyHint?.(null)}
                >
                  <span className="state-chip-sample">{choice.sample}</span>
                  {choice.label}
                  <span className="state-chip-tip" role="tooltip">
                    {shortcut.map(part => <kbd key={part}>{part}</kbd>)}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}
