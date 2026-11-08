import type { JSX } from "react";
import { Link } from "react-router-dom";
import { ORACLE_PAGES } from "./navLinks";
import "./OracleTabs.css";

const isStaticPage = (href: string): boolean => href.endsWith(".html");

export default function OracleTabs({ active }: { active: string }): JSX.Element {
  return (
    <nav className="tabs" aria-label="Oracle pages">
      {ORACLE_PAGES.map(([href, label]) => {
        const current = href === active ? "page" : undefined;
        return isStaticPage(href)
          ? <a key={href} href={href} aria-current={current}>{label}</a>
          : <Link key={href} to={href} aria-current={current}>{label}</Link>;
      })}
    </nav>
  );
}
