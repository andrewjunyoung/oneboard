import type { JSX } from "react";
import OracleStats from "../components/oracle/OracleStats";
import styles from "./ChinesePage.module.css";

const downloadableName = "CjkvDict";
const downloadable = `/${downloadableName}`;

interface ChinesePageProps {
  dataUrl: string;
}

export default function ChinesePage({ dataUrl }: ChinesePageProps): JSX.Element {
  const handleDownload = () => {
    fetch(downloadable)
      .then((response) => response.blob())
      .then((blob) => {
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = downloadableName;
        document.body.appendChild(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(url);
      });
  };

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

      <section className={styles.hero}>
        <div className={styles.heroContent}>
          <div>
            <h1 className={styles.heroTitle}>
              Type Chinese Characters
              <br/>
              at the Speed of Thought
            </h1>
          </div>

          <div className={styles.painPoint}>
            <h3>You know the feeling...</h3>
            <p>
              Thinking in Chinese but typing at 15 WPM. Scrolling through
              endless character suggestions. Breaking your flow every few
              seconds. Your thoughts move faster than your fingers can follow.
            </p>
          </div>

          <div className={styles.features}>
            <div className={styles.feature}>
              <div className={styles.featureIcon}>⚡</div>
              <h3>FAST</h3>
              <p>50% faster than pinyin, shuangpin, and wubi</p>
            </div>
            <div className={styles.feature}>
              <div className={styles.featureIcon}>🎯</div>
              <h3>UNAMBIGUOUS</h3>
              <p>No character selection</p>
            </div>
            <div className={styles.feature}>
              <div className={styles.featureIcon}>🚀</div>
              <h3>EASY</h3>
              <p>No practice or drills needed</p>
            </div>
          </div>

          <div className={styles.typingDemo}>
            <h3 className={styles.demoTitle}>See How It Works</h3>
            <div className={styles.demoStep}>
              <span className={styles.demoChar}>会</span>
              <span className={styles.demoArrow}>→</span>
              <span style={{ color: "#a1a1aa" }}>⿱人⿱二厶</span>
              <span className={styles.demoArrow}>→</span>
              <span className={styles.demoKeys}>a=q</span>
            </div>
            <div className={styles.demoExplanation}>
              Character → Strokes → Keys → Done
            </div>
          </div>
        </div>
      </section>

      <section className={styles.oracleSection}>
        <OracleStats dataUrl={dataUrl} />
      </section>

      <section className="content">
        <h2 className={styles.ctaTitle}>
          Ready to Transform Your Chinese Typing?
        </h2>

        <button className="download-button">Download App</button>
      </section>
    </div>
  );
}
