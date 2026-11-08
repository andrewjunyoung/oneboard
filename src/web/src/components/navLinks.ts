export interface SiteLink {
  href: string;
  label: string;
  isRoute: boolean;
}

export const CHINESE_HOME = "/chinese";

export const SITE_LINKS: SiteLink[] = [
  {
    href: "/demo",
    label: "Demo",
    isRoute: true,
  },
  {
    href: CHINESE_HOME,
    label: "Chinese",
    isRoute: true,
  },
];

export const ORACLE_PAGES: [href: string, label: string][] = [
  [CHINESE_HOME, "Stats"],
  ["/oracle/cheatsheet.html", "Cheatsheet"],
  ["/oracle/comparison.html", "Comparison"],
  ["/oracle/components.html", "Components"],
];
