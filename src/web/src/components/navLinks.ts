import type { Strings } from "../i18n/translations";

interface SiteLink {
  href: string;
  label: keyof Strings["nav"];
}

export const CHINESE_HOME = "/chinese";
export const CHINESE_CHEATSHEET = "/chinese/cheatsheet";

export const SITE_LINKS: SiteLink[] = [
  {
    href: CHINESE_HOME,
    label: "chinese",
  },
];

export const ORACLE_PAGES: [href: string, label: keyof Strings["oracleTabs"]][] = [
  [CHINESE_HOME, "oracle"],
  [CHINESE_CHEATSHEET, "cheatsheet"],
];
