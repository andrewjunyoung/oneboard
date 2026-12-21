import type { JSX } from "react";
import { useStrings } from "../../i18n/LanguageContext";
import type { Strings } from "../../i18n/translations";
import styles from "./WaysToType.module.css";

interface Example {
  char: string;
  keys: string;
  full?: string;
}

interface Way {
  id: keyof Strings["chinese"]["ways"];
  examples: Example[];
}

const WAYS: Way[] = [
  {
    id: "skipLeft",
    examples: [
      { char: "很", keys: "dw", full: "/awd" },
      { char: "期", keys: "d9", full: "h389" },
    ],
  },
  {
    id: "skipMiddle",
    examples: [{ char: "爾", keys: "-8nsx", full: "-8nix3x" }],
  },
];

export default function WaysToType(): JSX.Element {
  const strings = useStrings().chinese;
  return (
    <div className={styles.grid}>
      {WAYS.map(({ id, examples }) => (
        <article key={id} className={styles.card}>
          <h3>{strings.ways[id].title}</h3>
          <div className={styles.examples}>
            {examples.map(({ char, keys, full }) => (
              <div key={char} className={styles.example}>
                <span className={styles.char}>{char}</span>
                <span className={styles.arrow}>→</span>
                <span className={styles.keys}>
                  {[...keys].map((keyCap, index) => <kbd key={index}>{keyCap}</kbd>)}
                </span>
                {full && <span className={styles.full}>{strings.insteadOf(full)}</span>}
              </div>
            ))}
          </div>
          <p>{strings.ways[id].text}</p>
        </article>
      ))}
    </div>
  );
}
