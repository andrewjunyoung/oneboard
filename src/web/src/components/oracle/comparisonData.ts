import type { Strings } from "../../i18n/translations";

interface InputMethod {
  name: keyof Strings["stats"]["methods"];
  average: string;
  measure: keyof Strings["stats"]["measures"];
}

export const METHODS: InputMethod[] = [
  {
    name: "pinyin",
    average: "2.978",
    measure: "perSyllable",
  },
  {
    name: "wubi",
    average: "2.325",
    measure: "perChar",
  },
  {
    name: "huma",
    average: "2.128",
    measure: "perChar",
  },
  {
    name: "oracle",
    average: "2.003",
    measure: "perChar",
  },
];

type ShareRow = [keyCount: number, ...shares: string[]];

export const SHARE_BY_LENGTH: ShareRow[] = [
  [1, "0.2%", "19.4%", "19.4%", "29.0%"],
  [2, "34.4%", "38.1%", "50.0%", "45.2%"],
  [3, "39.6%", "33.1%", "29.0%", "22.7%"],
  [4, "19.4%", "9.4%", "1.6%", "3.0%"],
  [5, "6.3%", "—", "—", "0.2%"],
  [6, "0.2%", "—", "—", "0.0%"],
];
