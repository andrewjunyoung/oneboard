import type { CSSProperties, JSX } from "react";
import styles from "./SiteBackground.module.css";

const INSCRIPTIONS: string[] = [
  "Hello",
  "Salve",
  "Bonjour",
  "Hola",
  "こんにちは",
  "Ciao",
  "سلام",
  "你好",
  "안녕",
  "Здравствуйте",
  "Olá",
  "Сәлем",
  "สวัสดี",
  "Xin chào",
  "Γειά σου",
  "नमस्ते",
  "שָׁלוֹם",
  "Hallå",
  "Dzień dobry",
  "イランカラプテ",
  "∫ₐᵇ f(x) dx = lim(n→∞) Σᵢ₌₁ⁿ f(xᵢ*) Δx",
  "iℏ∂Ψ/∂t = ĤΨ",
  "N = N₀e⁻ᵏᵗ",
];

const SEED = 38402;
const ROW_COUNT = 9;
const GOLDEN_RATIO = 1.618;
const ROW_SIZES_REM: number[] = [1, GOLDEN_RATIO, GOLDEN_RATIO ** 2];
const SLOWEST_LOOP_SECONDS = 420;
const FASTEST_LOOP_SECONDS = 240;
const OUTER_RADIUS = 460;
const AXIS_REACH = 490;
const SQUARE_HALF_SIDE = OUTER_RADIUS / Math.SQRT2;
const RING_RADII: number[] = [OUTER_RADIUS, OUTER_RADIUS / GOLDEN_RATIO, OUTER_RADIUS / GOLDEN_RATIO ** 2];
const AXIS_ANGLES: number[] = [0, 45, 90, 135];

interface Row {
  words: string[];
  style: CSSProperties;
  reversed: boolean;
}

function seededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let mixed = state;
    mixed = Math.imul(mixed ^ (mixed >>> 15), mixed | 1);
    mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61);
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
}

const random = seededRandom(SEED);

function rotated(words: string[], offset: number): string[] {
  return [...words.slice(offset), ...words.slice(0, offset)];
}

function row(index: number): Row {
  const offset = Math.floor(random() * INSCRIPTIONS.length);
  const loopSeconds = FASTEST_LOOP_SECONDS + random() * (SLOWEST_LOOP_SECONDS - FASTEST_LOOP_SECONDS);
  return {
    words: rotated(INSCRIPTIONS, offset),
    style: {
      top: `${((index + 0.5) / ROW_COUNT) * 100}%`,
      fontSize: `${ROW_SIZES_REM[index % ROW_SIZES_REM.length]}rem`,
      animationDuration: `${loopSeconds}s`,
    },
    reversed: index % 2 === 1,
  };
}

const ROWS: Row[] = Array.from({ length: ROW_COUNT }, (_, index) => row(index));
const LOOP_COPIES: number[] = [0, 1];

function Geometry(): JSX.Element {
  return (
    <svg className={styles.geometry} viewBox="-500 -500 1000 1000">
      <circle className={styles.ticks} r={AXIS_REACH - 10} />
      {RING_RADII.map(radius => (
        <circle key={radius} r={radius} />
      ))}
      {[0, 45].map(angle => (
        <rect
          key={angle}
          x={-SQUARE_HALF_SIDE}
          y={-SQUARE_HALF_SIDE}
          width={SQUARE_HALF_SIDE * 2}
          height={SQUARE_HALF_SIDE * 2}
          transform={`rotate(${angle})`}
        />
      ))}
      {AXIS_ANGLES.map(angle => (
        <line key={angle} x1={-AXIS_REACH} x2={AXIS_REACH} transform={`rotate(${angle})`} />
      ))}
    </svg>
  );
}

export default function SiteBackground(): JSX.Element {
  return (
    <div className={styles.background} aria-hidden="true">
      <div className={styles.dawn} />
      <Geometry />
      <div className={styles.inscriptions}>
        {ROWS.map(({ words, style, reversed }, index) => (
          <div key={index} className={reversed ? styles.rowReversed : styles.row} style={style}>
            {LOOP_COPIES.map(copy =>
              words.map(word => (
                <span key={`${copy}-${word}`} className={styles.word}>
                  {word}
                </span>
              )),
            )}
          </div>
        ))}
      </div>
      <div className={styles.vignette} />
    </div>
  );
}
