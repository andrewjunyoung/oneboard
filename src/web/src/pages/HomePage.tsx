import DownloadButton from "../components/DownloadButton";
import { useStrings } from "../i18n/LanguageContext";
import styles from "./HomePage.module.css";

const INSTALLER = "Oneboard Installer-1.0.0-arm64.dmg";

function HomePage() {
  const strings = useStrings().home;
  const greetings = [
    { text: "Hello", language: "English" },
    { text: "Bonjour", language: "French" },
    { text: "Hola", language: "Spanish" },
    { text: "こんにちは", language: "Japanese" },
    { text: "Ciao", language: "Italian" },
    { text: "سلام", language: "Arabic" },
    { text: "你好", language: "Chinese" },
    { text: "안녕", language: "Korean" },
    { text: "Здравствуйте", language: "Russian" },
    { text: "Olá", language: "Portuguese" },
    { text: "Сәлем", language: "Kazakh" },
    { text: "สวัสดี", language: "Thai" },
    { text: "Xin chào", language: "Vietnamese" },
    { text: "Γειά σου", language: "Greek" },
    { text: "नमस्ते", language: "Hindi" },
    { text: "שָׁלוֹם", language: "Hebrew" },
    { text: "Hallå", language: "Swedish" },
    { text: "Dzień dobry", language: "Polish" },
    { text: "イランカラプテ", language: "Ainu" },
    { text: "ðə kwɪk braʊn foks dʒʌmpt", language: "Calculus" },
    { text: "∫ₐᵇ f(x) dx = lim(n→∞) Σᵢ₌₁ⁿ f(xᵢ*) Δx", language: "Math" },
    { text: "iℏ∂Ψ/∂t = ĤΨ", language: "Physics" },
    { text: "N = N₀e⁻ᵏᵗ", language: "Chemistry" },
  ];

  const getRandomSymbolStyle = () => {
    const size = 30 + Math.random() * 70;
    const left = Math.random() * 100;
    const top = Math.random() * 100;
    const rotate = Math.random() * 20 - 10;
    const delay = Math.random() * 10;

    return {
      fontSize: `${size}px`,
      left: `${left}%`,
      top: `${top}%`,
      transform: `rotate(${rotate}deg)`,
      animationDelay: `${delay}s`,
    };
  };

  return (
    <div className={styles.container}>
      <div className={styles.backgroundGradient}>
        <div className={styles.greetingBackground}>
          {greetings.map((greeting, i) => (
            <div key={i} className={styles.greeting} style={getRandomSymbolStyle()}>
              {greeting.text}
            </div>
          ))}
        </div>
      </div>

      <div className={styles.floatingCircles}>
        {[...Array(15)].map((_, i) => (
          <div
            key={i}
            className={styles.circle}
            style={{
              left: `${Math.random() * 100}%`,
              top: `${Math.random() * 100}%`,
              animationDelay: `${Math.random() * 5}s`,
              animationDuration: `${5 + Math.random() * 15}s`,
            }}
          ></div>
        ))}
      </div>

      <div className={styles.spotlight}></div>

      <div className={styles.content}>
        <div className={styles.contentWrapper}>
          <h1 className={styles.mainHeading}>Oneβóard</h1>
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
      </div>
    </div>
  );
}

export default HomePage;
