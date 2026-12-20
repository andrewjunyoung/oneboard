import type { Strings } from "../i18n/translations";

interface SiteLink {
  href: string;
  label: keyof Strings["nav"];
}

export const CHINESE_HOME = "/chinese";
export const CHINESE_STATS = "/chinese/stats";
export const CHINESE_CHEATSHEET = "/chinese/cheatsheet";

export const SITE_LINKS: SiteLink[] = [
  {
    href: "/demo",
    label: "demo",
  },
  {
    href: CHINESE_HOME,
    label: "chinese",
  },
];

export const ORACLE_PAGES: [href: string, label: keyof Strings["oracleTabs"]][] = [
  [CHINESE_HOME, "oracle"],
  [CHINESE_STATS, "stats"],
  [CHINESE_CHEATSHEET, "cheatsheet"],
];
