import type { CSSProperties, JSX } from "react";
import { OracleTabs, SITE_TOKENS } from "../components/oracle/OraclePage";
import DownloadButton from "../components/DownloadButton";
import { useStrings } from "../i18n/LanguageContext";
import styles from "./ChinesePage.module.css";

const DICTIONARY = "CjkvDict";

export default function ChinesePage(): JSX.Element {
  const strings = useStrings().chinese;
  return (
    <div className={styles.container}>
      <div className={styles.floatingElements}>
        {["汉", "字", "输", "入", "法", "快", "速", "准", "确"].map(
          (char, i) => (
            <div
              key={i}
              className={styles.floatingChar}
              style={{
                left: `${10 + i * 10}%`,
                top: `${Math.random() * 100}%`,
                animationDelay: `${i * 2}s`,
              }}
            >
              {char}
            </div>
          )
        )}
      </div>

      <div className={styles.tabs} style={SITE_TOKENS as CSSProperties}>
        <OracleTabs />
      </div>

      <section className={styles.hero}>
        <div className={styles.heroContent}>
          <div>
            <h1 className={styles.heroTitle}>
              {strings.heroTitle[0]}
              <br/>
              {strings.heroTitle[1]}
            </h1>
          </div>

          <div className={styles.painPoint}>
            <h3>{strings.painTitle}</h3>
            <p>{strings.painText}</p>
          </div>

          <div className={styles.features}>
            {strings.features.map(({ icon, title, text }) => (
              <div key={icon} className={styles.feature}>
                <div className={styles.featureIcon}>{icon}</div>
                <h3>{title}</h3>
                <p>{text}</p>
              </div>
            ))}
          </div>

          <div className={styles.typingDemo}>
            <h3 className={styles.demoTitle}>{strings.demoTitle}</h3>
            <div className={styles.demoStep}>
              <span className={styles.demoChar}>会</span>
              <span className={styles.demoArrow}>→</span>
              <span style={{ color: "#a1a1aa" }}>⿱人⿱二厶</span>
              <span className={styles.demoArrow}>→</span>
              <span className={styles.demoKeys}>a=q</span>
            </div>
            <div className={styles.demoExplanation}>
              {strings.demoExplanation}
            </div>
          </div>
        </div>
      </section>

      <section className={styles.ctaSection}>
        <h2 className={styles.ctaTitle}>
          {strings.ctaTitle}
        </h2>

        <DownloadButton file={DICTIONARY} label={strings.download} />
      </section>
    </div>
  );
}
