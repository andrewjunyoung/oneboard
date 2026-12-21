import type { JSX } from "react";
import strokesJson from "./demoStrokes.json?raw";
import styles from "./ComponentDemo.module.css";

interface Part {
  component: string;
  keyCap: string;
  tone: string;
}

const CHARACTER = "合";
const STRUCTURE = "⿱";
const GLYPH_BOX = "0 0 1024 1024";
const GLYPH_FLIP = "scale(1, -1) translate(0, -900)";

const PARTS: Part[] = [
  { component: "人", keyCap: "a", tone: styles.first },
  { component: "一", keyCap: "-", tone: styles.second },
  { component: "口", keyCap: "o", tone: styles.third },
];

const STROKES: string[][] = JSON.parse(strokesJson);

export default function ComponentDemo(): JSX.Element {
  return (
    <div className={styles.step}>
      <svg className={styles.glyph} viewBox={GLYPH_BOX} role="img" aria-label={CHARACTER}>
        <g transform={GLYPH_FLIP}>
          {PARTS.map(({ component, tone }, index) => (
            <g key={component} className={tone}>
              {STROKES[index].map(path => (
                <path key={path} d={path} />
              ))}
            </g>
          ))}
        </g>
      </svg>
      <span className={styles.arrow}>→</span>
      <span className={styles.shape}>
        {PARTS.map(({ component, tone }, index) => (
          <span key={component}>
            {index < PARTS.length - 1 && STRUCTURE}
            <span className={tone}>{component}</span>
          </span>
        ))}
      </span>
      <span className={styles.arrow}>→</span>
      <span className={styles.keys}>
        {PARTS.map(({ keyCap, tone }) => (
          <kbd key={keyCap} className={tone}>
            {keyCap}
          </kbd>
        ))}
      </span>
    </div>
  );
}
