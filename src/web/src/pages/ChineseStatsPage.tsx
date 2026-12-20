import { useEffect, useRef, useState } from "react";
import type { JSX, MouseEvent } from "react";
import OraclePage from "../components/oracle/OraclePage";
import type { OracleData } from "../components/oracle/oracleData";
import { METHODS, SHARE_BY_LENGTH } from "../components/oracle/comparisonData";
import { useStrings } from "../i18n/LanguageContext";
import pageStyles from "../components/oracle/OraclePage.module.css";
import statsStyles from "../components/oracle/OracleStats.module.css";
import comparisonStyles from "../components/oracle/Comparison.module.css";

const LIVE_METHOD = "oracle";

interface ChineseStatsPageProps {
  data: OracleData;
}

export default function ChineseStatsPage({ data }: ChineseStatsPageProps): JSX.Element {
  const strings = useStrings().stats;
  const [length, setLength] = useState(data.start);
  const chartRef = useRef<HTMLDivElement>(null);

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

  const rows = data.byLength[String(length)] ?? [];
  const averages = METHODS.map(method => (
    method.name === LIVE_METHOD ? { ...method, average: data.stats.weighted.toFixed(3) } : method
  ));

  return (
    <OraclePage title={strings.title}>
      <section id="keystrokes" className={pageStyles.section}>
        <h2>{strings.keystrokes}</h2>
        <div className={statsStyles.main}>
          <section className={statsStyles.stats} aria-label={strings.averageKeys}>
            {averages.map(method => (
              <div key={method.name}>
                <b>{method.average}</b>
                <span>
                  {strings.methods[method.name]}: {strings.measures[method.measure]}
                </span>
              </div>
            ))}
          </section>
          <div className={comparisonStyles.comparison}>
            <h3>{strings.shareTitle}</h3>
            <table>
              <thead>
                <tr>
                  <th>{strings.keyLength}</th>
                  {METHODS.map(method => <th key={method.name}>{strings.methods[method.name]}</th>)}
                </tr>
              </thead>
              <tbody>
                {SHARE_BY_LENGTH.map(([keyCount, ...shares]) => (
                  <tr key={keyCount}>
                    <td>{strings.keyCount(keyCount)}</td>
                    {shares.map((share, i) => <td key={METHODS[i].name}>{share}</td>)}
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <td>{strings.averageKeys}</td>
                  {averages.map(method => <td key={method.name}>{method.average}</td>)}
                </tr>
              </tfoot>
            </table>
          </div>
          <div
            ref={chartRef}
            className={statsStyles.chart}
            onClick={onChartClick}
            dangerouslySetInnerHTML={{ __html: data.chart }}
          />

          <h2>
            {strings.keyCount(length)} <span>{strings.lengthDetail(rows.length.toLocaleString())}</span>
          </h2>
          <div className={statsStyles.list} key={length}>
            {rows.map(([char, key]) => (
              <div key={char} className={statsStyles.cell}>
                <b>{char}</b>
                <code>{key}</code>
              </div>
            ))}
          </div>

          <section className={statsStyles.usage}>
            <h2>{strings.keyUsage}</h2>
            {data.usageCharts.map((svg, i) => <div key={i} dangerouslySetInnerHTML={{ __html: svg }} />)}
          </section>
        </div>
      </section>
    </OraclePage>
  );
}
