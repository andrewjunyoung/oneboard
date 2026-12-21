import type { JSX } from "react";
import styles from "./ComponentDemo.module.css";

interface SingleKeyChar {
  char: string;
  keyCap: string;
}

const CHARS: SingleKeyChar[] = [
  { char: "的", keyCap: "w" },
  { char: "是", keyCap: "s" },
  { char: "不", keyCap: "r" },
];

export default function SingleKeyDemo(): JSX.Element {
  return (
    <div className={styles.step}>
      {CHARS.map(({ char, keyCap }) => (
        <span key={char} className={styles.pair}>
          <span className={styles.char}>{char}</span>
          <span className={styles.arrow}>→</span>
          <span className={styles.keys}>
            <kbd>{keyCap}</kbd>
          </span>
        </span>
      ))}
    </div>
  );
}
