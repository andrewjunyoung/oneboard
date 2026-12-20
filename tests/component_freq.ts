import type { ComponentStat } from "../scripts/cjk/component_db.ts";
import type { ComponentCard } from "../src/web/src/components/oracle/componentData.ts";

export function componentCards(stats: ComponentStat[]): ComponentCard[] {
  return stats.map(stat => ({
    component: stat.component,
    perMillion: stat.perMillion,
    charCount: stat.charCount,
    code: stat.code,
    alone: stat.alone,
    topChars: stat.topChars.map(top => ({
      char: top.char,
      code: top.code,
    })),
  }));
}
