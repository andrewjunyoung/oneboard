import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { CHINESE_HOME, ORACLE_PAGES, SITE_LINKS } from "../src/web/src/components/navLinks.ts";
import { SITE_TOKENS } from "../src/web/src/components/siteTokens.ts";
import { htmlEscape } from "../src/cjk/text.ts";

const COMPONENTS = join(resolve(fileURLToPath(import.meta.url), "../.."), "src/web/src/components");
const NAV_BAR_CSS = readFileSync(join(COMPONENTS, "NavBar.css"), "utf-8");
const ORACLE_TABS_CSS = readFileSync(join(COMPONENTS, "OracleTabs.css"), "utf-8");

const cssVars = (tokens: Record<string, string>): string =>
  Object.entries(tokens).map(([name, value]) => `${name}:${value}`).join(";");

const BASE_CSS = [
  `:root{color-scheme:dark;${cssVars(SITE_TOKENS)}}`,
  "*{box-sizing:border-box}",
  "body{margin:0;padding:88px 16px 48px;background:var(--page);color:var(--text-1);" +
    "font:14px 'Inter',system-ui,sans-serif;-webkit-font-smoothing:antialiased;-moz-osx-font-smoothing:grayscale}",
  "main{margin:0 auto}",
  "h1{color:var(--accent);font-weight:700}",
  "a{color:var(--series)}",
].join("\n");

export function siteHead(title: string): string {
  return [
    '<meta charset="utf-8">',
    '<meta name="viewport" content="width=device-width, initial-scale=1">',
    '<link rel="icon" type="image/svg+xml" href="/vite.svg">',
    `<title>${htmlEscape(title)} · Oneboard</title>`,
    `<style>\n${NAV_BAR_CSS}\n${ORACLE_TABS_CSS}\n${BASE_CSS}\n</style>`,
  ].join("\n");
}

function siteBar(): string {
  const links = SITE_LINKS.map(({ href, label }) => {
    const current = href === CHINESE_HOME ? ' aria-current="page"' : "";
    return `<a href="${href}" class="nav-link"${current}>${htmlEscape(label)}</a>`;
  });
  return '<nav class="nav-bar"><div class="nav-left">' +
    '<div class="nav-logo"><a href="/">Oneβóard</a></div>' +
    `<div class="nav-links">${links.join("")}</div></div></nav>`;
}

function oracleTabs(active: string): string {
  const tabs = ORACLE_PAGES.map(([href, label]) => {
    const current = href === `/oracle/${active}` ? ' aria-current="page"' : "";
    return `<a href="${href}"${current}>${htmlEscape(label)}</a>`;
  });
  return `<nav class="tabs" aria-label="Oracle pages">${tabs.join("")}</nav>`;
}

export function siteHeader(active: string): string {
  return `${siteBar()}\n${oracleTabs(active)}`;
}
