import type { CSSProperties, JSX } from "react";
import { OracleTabs, SITE_TOKENS } from "../components/oracle/OraclePage";
import SingleKeyDemo from "../components/oracle/SingleKeyDemo";
import ComponentDemo from "../components/oracle/ComponentDemo";
import WaysToType from "../components/oracle/WaysToType";
import { KeystrokeBreakdown, MethodComparison } from "../components/oracle/OracleStats";
import { METHODS } from "../components/oracle/comparisonData";
import type { OracleData } from "../components/oracle/oracleData";
import DownloadButton from "../components/DownloadButton";
import { useStrings } from "../i18n/LanguageContext";
import styles from "./ChinesePage.module.css";

const DICTIONARY = "CjkvDict";
const BASELINE_METHOD = "pinyin";

interface ChinesePageProps {
  data: OracleData;
}

export default function ChinesePage({ data }: ChinesePageProps): JSX.Element {
  const strings = useStrings().chinese;
  const pinyinAverage = Number(METHODS.find(method => method.name === BASELINE_METHOD)?.average);
  const keysSaved = Math.round((1 - data.stats.weighted / pinyinAverage) * 100);
  const tokens = SITE_TOKENS as CSSProperties;

  return (
    <div className={styles.container}>
      <div className={styles.tabs} style={tokens}>
        <OracleTabs />
      </div>

      <section className={styles.hero}>
        <h1 className={styles.heroTitle}>
          {strings.heroTitle[0]}
          <span className={styles.heroPunchline}>{strings.heroTitle[1]}</span>
        </h1>
      </section>

      <section className={styles.features}>
        {strings.features.map(({ icon, title, text }) => (
          <div key={icon} className={styles.feature}>
            <div className={styles.featureIcon}>{icon}</div>
            <h3>{title}</h3>
            <p>{text}</p>
          </div>
        ))}
      </section>

      <div className={styles.firstDownload}>
        <DownloadButton file={DICTIONARY} label={strings.download} />
      </div>

      <section id="stats" className={styles.stats} style={tokens}>
        <h2 className={styles.sectionTitle}>{strings.proofTitle(keysSaved)}</h2>
        <MethodComparison data={data} />
      </section>

      <section id="how-it-works">
        <h2 className={styles.sectionTitle}>{strings.demoTitle}</h2>
        <div className={styles.typingDemo}>
          <h3 className={styles.demoTitle}>{strings.singleKeyTitle}</h3>
          <SingleKeyDemo />
        </div>
        <div className={styles.typingDemo}>
          <ComponentDemo />
          <div className={styles.demoExplanation}>{strings.demoExplanation}</div>
        </div>
        <WaysToType />
      </section>

      <section className={styles.stats} style={tokens}>
        <h2 className={styles.sectionTitle}>{strings.detailTitle}</h2>
        <KeystrokeBreakdown data={data} />
      </section>

      <section className={styles.ctaSection}>
        <h2 className={styles.ctaTitle}>{strings.ctaTitle}</h2>
        <DownloadButton file={DICTIONARY} label={strings.download} />
      </section>
    </div>
  );
}
