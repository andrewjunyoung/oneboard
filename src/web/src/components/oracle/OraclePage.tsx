import type { CSSProperties, JSX, ReactNode } from "react";
import { NavLink } from "react-router-dom";
import { useStrings } from "../../i18n/LanguageContext";
import { CHINESE_HOME, ORACLE_PAGES } from "../navLinks";
import styles from "./OraclePage.module.css";

export const SITE_TOKENS: Record<string, string> = {
  "--page": "#05060a",
  "--surface": "#0d0f16",
  "--text-1": "#f4efe4",
  "--text-2": "#a8a294",
  "--text-3": "#6f6a60",
  "--grid": "#23242c",
  "--series": "#8fa3c8",
  "--highlight": "#c9a961",
};

export function OracleTabs(): JSX.Element {
  const strings = useStrings().oracleTabs;
  return (
    <nav className={styles.tabs} aria-label={strings.label}>
      {ORACLE_PAGES.map(([href, label]) => (
        <NavLink key={href} to={href} end={href === CHINESE_HOME}>
          {strings[label]}
        </NavLink>
      ))}
    </nav>
  );
}

interface OraclePageProps {
  title: string;
  children: ReactNode;
}

export default function OraclePage({ title, children }: OraclePageProps): JSX.Element {
  return (
    <div className={styles.page} style={SITE_TOKENS as CSSProperties}>
      <main className={styles.main}>
        <OracleTabs />
        <h1>{title}</h1>
        {children}
      </main>
    </div>
  );
}
