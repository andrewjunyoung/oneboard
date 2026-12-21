import type { JSX, ReactNode } from "react";
import { classes } from "../components/keyboard/classes";
import KeyboardView from "../components/keyboard/KeyboardView";
import type { KeyFace } from "../components/keyboard/KeyboardView";
import { NO_MODIFIERS } from "../components/keyboard/useModifiers";
import type { CheatsheetData, KeyboardData } from "../components/oracle/oracleData";
import { CHEATSHEET, KEYSTROKES } from "../components/oracle/generatedData";
import KeyTreeExplorer from "../components/oracle/KeyTreeExplorer";
import OraclePage from "../components/oracle/OraclePage";
import "../components/keyboard/Keyboard.css";
import "../components/oracle/CheatsheetKeyboard.css";
import cheatsheetStyles from "../components/oracle/Cheatsheet.module.css";
import { useStrings } from "../i18n/LanguageContext";
import type { Strings } from "../i18n/translations";

type Item = [keys: string, meaning: string, example: string];

const LONG_MAIN = 2;

const LONG_SUB = 4;

const glyphCount = (text: string): number => [...text.replace(/\s/g, "")].length;

interface BoardProps {
  data: CheatsheetData;
  keyboard: KeyboardData;
  legend: Record<string, string>;
}

function Board({ data, keyboard, legend }: BoardProps): JSX.Element {
  const face = (code: number): KeyFace => {
    const cap = data.caps[code]?.base ?? "";
    if (!cap) return { content: null };
    const entry = keyboard.keys[cap];
    return {
      className: classes("sheet-key", !entry && "sheet-unused", entry?.tone && `sheet-${entry.tone}`),
      content: (
        <div className="key-face">
          <span className="key-cap">{cap}</span>
          {entry?.corner && <span className="key-shape sheet-corner">{entry.corner}</span>}
          {entry && (
            <span className={classes("sheet-main", glyphCount(entry.main) > LONG_MAIN && "sheet-long")}>
              {entry.main}
            </span>
          )}
          {entry?.sub && (
            <span className={classes("sheet-sub", glyphCount(entry.sub) > LONG_SUB && "sheet-long-sub")}>
              {entry.sub}
            </span>
          )}
        </div>
      ),
    };
  };

  return (
    <>
      <p className="sheet-legend">
        {Object.entries(legend).map(([tone, label]) => (
          <span key={tone}>
            <i className={`sheet-${tone}`} />
            {label}
          </span>
        ))}
      </p>
      <div className="sheet-board">
        <KeyboardView face={face} modifiers={NO_MODIFIERS} showFunctionRow={false} />
      </div>
    </>
  );
}

function Items({ items }: { items: Item[] }): JSX.Element {
  return (
    <ul className={cheatsheetStyles.wide}>
      {items.map(([keys, meaning, example]) => (
        <li key={keys}>
          <kbd>{keys}</kbd>
          <span>{meaning}</span>
          <span className={cheatsheetStyles.example}>{example}</span>
        </li>
      ))}
    </ul>
  );
}

interface SectionProps {
  title: string;
  hasKeyboard?: boolean;
  children?: ReactNode;
}

function Section({ title, hasKeyboard, children }: SectionProps): JSX.Element {
  const kindClass = hasKeyboard ? cheatsheetStyles.keyboardGroup : cheatsheetStyles.listGroup;
  return (
    <div className={`${cheatsheetStyles.group} ${kindClass}`}>
      <div>
        <h3>{title}</h3>
        {children}
      </div>
    </div>
  );
}

function Sheet({ data }: { data: CheatsheetData }): JSX.Element {
  const { keyboards } = data;
  const strings = useStrings().cheatsheet;
  const { keys, radicals, build, shortcuts } = strings;
  return (
    <section className={cheatsheetStyles.learn} aria-label={strings.title}>
      <Section title={keys.title} hasKeyboard>
        <Board data={data} keyboard={keyboards.strokes} legend={{ stroke: keys.strokeLegend }} />
      </Section>

      <Section title={radicals.title} hasKeyboard>
        <Board data={data} keyboard={keyboards.radicals} legend={{}} />
      </Section>

      <Section title={build.title}>
        <Items
          items={[
            ["3", build.triple, "品 o3, 森 m3"],
            ["=", build.end, "羊 hj=, 口 o="],
            ["O", build.layout, "开 -h=, 井 O-h="],
          ]}
        />
      </Section>

      <Section title={shortcuts.title} />
    </section>
  );
}

function Advanced(): JSX.Element {
  const strings = useStrings().cheatsheet;
  const { advanced, skips, alone, traditional } = strings;
  return (
    <details className={`${cheatsheetStyles.learn} ${cheatsheetStyles.advanced}`}>
      <summary>{advanced.title}</summary>
      <Section title={skips.title}>
        <Items
          items={[
            ["d", skips.left, "很 dw, 期 d9"],
            ["s", skips.middle, "爾 -8nsx"],
          ]}
        />
      </Section>

      <Section title={alone.title}>
        <Items items={[["_ |", alone.rule, "亻 a_, 艹 h|"]]} />
      </Section>

      <Section title={traditional.title}>
        <Items
          items={[
            ["T", traditional.marker, "货 a7b, 貨 a7bT"],
            ["yn", traditional.yn, "觉 ynnl, 學 ynxxvi-"],
          ]}
        />
      </Section>
    </details>
  );
}

function Blurb({ paragraphs }: { paragraphs: Strings["cheatsheet"]["blurb"] }): JSX.Element {
  return (
    <div className={cheatsheetStyles.blurb}>
      {paragraphs.map(paragraph => <p key={paragraph}>{paragraph}</p>)}
    </div>
  );
}

export default function ChineseCheatsheetPage(): JSX.Element {
  const strings = useStrings().cheatsheet;
  return (
    <OraclePage title={strings.title}>
      <Blurb paragraphs={strings.blurb} />
      <Sheet data={CHEATSHEET} />
      <KeyTreeExplorer data={KEYSTROKES} />
      <Advanced />
    </OraclePage>
  );
}
