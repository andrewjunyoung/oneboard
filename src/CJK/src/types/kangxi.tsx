import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { lines } from "../text";
import type { KangxiRadical } from "./types.tsx";

const KANGXI_PATH = fileURLToPath(new URL("../../../../data/kangxi_radicals.txt", import.meta.url));

export const loadKangxiRadicals = (path: string = KANGXI_PATH): KangxiRadical[] =>
  lines(readFileSync(path, "utf-8")).map(l => l.trim()).filter(Boolean);

export const KANGXI_RADICALS: KangxiRadical[] = loadKangxiRadicals();
