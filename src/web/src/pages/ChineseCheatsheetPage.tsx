import type { JSX, ReactNode } from "react";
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

type Item = [keys: string, meaning: string, example?: string];

const WIDE_MEANING = 26;

const LONG_MAIN = 2;

const LONG_SUB = 4;

const glyphCount = (text: string): number => [...text.replace(/\s/g, "")].length;

const classes = (...names: (string | false | undefined)[]): string => names.filter(Boolean).join(" ");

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
    const shape = keyboard.showShapes ? data.shapes[cap] : undefined;
    return {
      className: classes("sheet-key", !entry && "sheet-unused", entry?.tone && `sheet-${entry.tone}`),
      content: (
        <div className="sheet-face">
          <span className="sheet-cap">{cap}</span>
          <span className={classes("sheet-shape", entry?.corner && "sheet-corner")}>
            {entry?.corner ?? (entry?.radical ? "" : shape) ?? ""}
          </span>
          {entry?.radical && <span className="sheet-radical">{entry.radical}</span>}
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
  const wide = items.some(([, meaning]) => meaning.length >= WIDE_MEANING);
  return (
    <ul className={wide ? cheatsheetStyles.wide : undefined}>
      {items.map(([keys, meaning, example]) => (
        <li key={`${keys} ${meaning}`}>
          <kbd>{keys}</kbd>
          <span>{meaning}</span>
          {example && <span className={cheatsheetStyles.example}>{example}</span>}
        </li>
      ))}
    </ul>
  );
}

interface SectionProps {
  title: string;
  note?: ReactNode;
  hasKeyboard?: boolean;
  children?: ReactNode;
}

function Section({ title, note, hasKeyboard, children }: SectionProps): JSX.Element {
  const kindClass = hasKeyboard ? cheatsheetStyles.keyboardGroup : cheatsheetStyles.listGroup;
  return (
    <div className={`${cheatsheetStyles.group} ${kindClass}`}>
      <div>
        <h3>{title}</h3>
        {note && <p className={cheatsheetStyles.note}>{note}</p>}
        {children}
      </div>
    </div>
  );
}

function Sheet({ data }: { data: CheatsheetData }): JSX.Element {
  const { keyboards } = data;
  const strings = useStrings().cheatsheet;
  const { legend, meanings } = strings;
  return (
    <section className={cheatsheetStyles.learn} aria-label={strings.title}>
      <Section
        title={strings.singleKeys}
        hasKeyboard
      >
        <Board
          data={data}
          keyboard={keyboards.singleKeys}
          legend={{
            first: legend.first,
            inside: legend.inside,
            heart: legend.heart,
          }}
        />
      </Section>

      <Section
        title={strings.strokes}
        hasKeyboard
        note={strings.strokesNote}
      >
        <Board data={data} keyboard={keyboards.strokes} legend={{ stroke: legend.stroke }} />
      </Section>

      <Section title={strings.collapse} note={strings.collapseNote}>
        <Items
          items={[
            ["vv → w", meanings.twoBends, "成 rwa"],
            ["-v → 7", meanings.horizontalBend, "七 7"],
            ["v/ → p", meanings.knife, "分 8p"],
          ]}
        />
      </Section>

      <Section title={strings.multiples} note={strings.multiplesNote}>
        <Items
          items={[
            ["2", meanings.two, "元 2l, 川 /2"],
            ["3", meanings.three, "彡 /3, 品 o3, 森 m3"],
          ]}
        />
      </Section>

      <Section title={strings.positional} note={strings.positionalNote}>
        <Items
          items={[
            ["_", meanings.beside],
            ["|", meanings.aboveBelow],
          ]}
        />
      </Section>

      <Section
        title={strings.radicals}
        hasKeyboard
        note={strings.radicalsNote}
      >
        <Board data={data} keyboard={keyboards.radicals} legend={{}} />
        <Items
          items={[
            ["yn", meanings.yn, "學 ynxx, 觉 ynnl"],
          ]}
        />
      </Section>

      <Section title={strings.markers}>
        <Items
          items={[
            ["T", meanings.traditional, "貨 a7bT"],
            ["=", meanings.end, "羊 hj=, 音 2he=, 大 k="],
            ["_ | O", meanings.layout, "仑 |a vs 化 a7"],
            ["d", meanings.skipLhs, "期 d9, 物 dg, 很 dw"],
          ]}
        />
      </Section>

      <Section title={strings.typing}>
        <Items
          items={[
            [strings.prefix, meanings.prefix, "陆 wiju"],
            [strings.skip, meanings.skip, "爾 -8nsx"],
          ]}
        />
      </Section>
    </section>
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
      <KeyTreeExplorer data={KEYSTROKES} />
      <Sheet data={CHEATSHEET} />
    </OraclePage>
  );
}
