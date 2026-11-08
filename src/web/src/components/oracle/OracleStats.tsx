import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { CSSProperties, JSX, MouseEvent } from "react";
import OracleTabs from "../OracleTabs";
import OracleKeyboard from "./OracleKeyboard";
import { buildTree, entriesByLength, isTypeable } from "./keyTree";
import type { Measure } from "./keyTree";
import type { OracleData } from "./oracleData";
import { CHINESE_HOME } from "../navLinks";
import { SITE_TOKENS } from "../siteTokens";
import styles from "./OracleStats.module.css";

function rankByFrequency(frequencies: Record<string, number>): Map<string, number> {
  const ordered = Object.entries(frequencies)
    .filter(([, frequency]) => frequency > 0)
    .sort(([, a], [, b]) => b - a);
  return new Map(ordered.map(([char], index) => [char, index + 1]));
}

interface OracleStatsProps {
  dataUrl: string;
}

const MAX_DECOMPOSITIONS = 20;

const MEASURES: [measure: Measure, label: string][] = [
  ["weighted", "Weighted by frequency"],
  ["equal", "Every char equal"],
];

async function loadData(url: string): Promise<OracleData> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${url}: ${response.status} ${response.statusText}`);
  return response.json();
}

export default function OracleStats({ dataUrl }: OracleStatsProps): JSX.Element {
  const [data, setData] = useState<OracleData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [length, setLength] = useState<number | null>(null);
  const [query, setQuery] = useState("");
  const [path, setPath] = useState<string[]>([]);
  const [measure, setMeasure] = useState<Measure>("weighted");
  const chartRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setData(null);
    setError(null);
    loadData(dataUrl)
      .then(loaded => {
        setData(loaded);
        setLength(loaded.start);
      })
      .catch((reason: unknown) => setError(String(reason)));
  }, [dataUrl]);

  const entries = useMemo(() => (data ? entriesByLength(data) : []), [data]);
  const tree = useMemo(() => buildTree(entries, data?.frequencies ?? {}), [entries, data]);
  const keyOf = useMemo(() => new Map(entries), [entries]);
  const ranks = useMemo(() => rankByFrequency(data?.frequencies ?? {}), [data]);

  useEffect(() => {
    chartRef.current?.querySelectorAll(".col").forEach(col => {
      col.classList.toggle("on", col.getAttribute("data-len") === String(length));
    });
  }, [length, data]);

  const onChartClick = (event: MouseEvent<HTMLDivElement>): void => {
    const col = event.target instanceof Element ? event.target.closest(".col") : null;
    const picked = col?.getAttribute("data-len");
    if (picked) setLength(Number(picked));
  };

  const onQuery = (value: string): void => {
    setQuery(value);
    const typed = [...value].filter(char => !/\s/.test(char));
    const key = keyOf.get(typed[0]);
    if (typed.length === 1) setPath(isTypeable(key) ? [...key].slice(0, -1) : []);
  };

  const onPathChange = useCallback((next: string[]) => setPath(next), []);

  const page = (body: JSX.Element): JSX.Element => (
    <div className={styles.page} style={SITE_TOKENS as CSSProperties}>
      <div className={styles.main}>
        <OracleTabs active={CHINESE_HOME} />
        {body}
      </div>
    </div>
  );

  if (error) return page(<p className={styles.hint}>Couldn't load the Oracle stats: {error}</p>);
  if (!data) return page(<p className={styles.hint}>Loading…</p>);

  const typed = [...query].filter(char => !/\s/.test(char));
  const rows = length === null ? [] : data.byLength[String(length)] ?? [];

  return page(
    <>
      <section className={styles.stats} aria-label="Average keys per char">
        <div>
          <b>{data.stats.weighted.toFixed(2)}</b>
          <span>keys per char you type, weighted by how often each char is used</span>
        </div>
        <div>
          <b>{data.stats.equal.toFixed(2)}</b>
          <span>keys per char, every char equal ({data.stats.chars.toLocaleString()} chars)</span>
        </div>
      </section>

      <input
        className={styles.query}
        type="text"
        placeholder="Type or paste chars to get their keys"
        aria-label="Chars to look up"
        value={query}
        onChange={event => onQuery(event.target.value)}
      />
      <p className={styles.result}>{typed.map(char => keyOf.get(char) ?? "?").join(" ")}</p>
      <div className={styles.decompositions} aria-label="Decompositions">
        {typed.slice(0, MAX_DECOMPOSITIONS).filter(char => data.decompositions[char]).map((char, i) => (
          <div key={`${char}-${i}`}>
            <b>{char}</b>
            <code>{keyOf.get(char) ?? "?"}</code>
            <span>{data.decompositions[char]}</span>
          </div>
        ))}
      </div>

      <div
        ref={chartRef}
        className={styles.chart}
        onClick={onChartClick}
        dangerouslySetInnerHTML={{ __html: data.chart }}
      />

      <h2>
        {length} keys <span>· {rows.length.toLocaleString()} chars, most common first</span>
      </h2>
      <div className={styles.list} key={length ?? 0}>
        {rows.map(([char, key]) => (
          <div key={char} className={styles.cell}>
            <b>{char}</b>
            <code>{key}</code>
          </div>
        ))}
      </div>

      <section className={styles.usage}>
        <h2>Key usage</h2>
        {data.usageCharts.map((svg, i) => <div key={i} dangerouslySetInnerHTML={{ __html: svg }} />)}
      </section>

      <section className={styles.wide}>
        <h2>
          Key tree <span>odvorak: each key's letter, the shape it types, and the char it gives after the prefix</span>
        </h2>
        <p className={styles.hint}>
          Click a key or type to go one keystroke deeper; Backspace goes back, Escape to the start. Hold or click Shift
          for shifted keys. Solid chars are typed by that prefix; faded ones are the most common char further down.
          Colour shows how many chars lie below each key.
        </p>
        <div className={styles.seg} role="group" aria-label="Colour measure">
          {MEASURES.map(([value, label]) => (
            <button key={value} type="button" aria-pressed={measure === value} onClick={() => setMeasure(value)}>
              {label}
            </button>
          ))}
        </div>
        <OracleKeyboard
          tree={tree}
          caps={data.caps}
          shapes={data.shapes}
          ranks={ranks}
          path={path}
          measure={measure}
          onPathChange={onPathChange}
        />
      </section>
    </>,
  );
}
