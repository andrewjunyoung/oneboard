import { ChevronDown } from "lucide-react";
import DownloadButton from "../components/DownloadButton";
import KeyboardDemo from "../components/keyboard/KeyboardDemo";
import { useStrings } from "../i18n/LanguageContext";
import styles from "./HomePage.module.css";

const INSTALLER = "Oneboard Installer-1.0.0-arm64.dmg";
const DEMO_ID = "demo";

function scrollToDemo(): void {
  document.getElementById(DEMO_ID)?.scrollIntoView({ behavior: "smooth" });
}

function HomePage() {
  const strings = useStrings().home;
  return (
    <div className={styles.container}>
      <section className={styles.content}>
        <div className={styles.contentWrapper}>
          <h1 className={styles.mainHeading}>Oneboard</h1>
          <p className={styles.tagline}>
            {strings.taglineBefore}
            <span className={styles.highlight}>{strings.taglineHighlight}</span>
            {strings.taglineAfter}
          </p>

          <div className={styles.features}>
            {strings.features.map(feature => (
              <div key={feature} className={styles.feature}>
                <span className={styles.featureIcon}>✓</span>
                <span className={styles.featureText}>{feature}</span>
              </div>
            ))}
          </div>

          <DownloadButton file={INSTALLER} label={strings.download} />
        </div>
        <button type="button" className={styles.scrollCue} onClick={scrollToDemo}>
          {strings.tryDemo}
          <ChevronDown className={styles.scrollCueIcon} strokeWidth={1.75} />
        </button>
      </section>
      <KeyboardDemo />
    </div>
  );
}

export default HomePage;
