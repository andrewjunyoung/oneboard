import type { JSX } from "react";
import { Switch as SwitchPrimitive } from "radix-ui";
import { cn } from "@/lib/utils";
import { useLanguage, useStrings } from "../i18n/LanguageContext";
import { LANGUAGES } from "../i18n/translations";

const LABEL_CLASSES = cn(
  "relative z-10 grid place-items-center text-[13px] font-semibold leading-none",
  "transition-colors duration-300",
);

export default function LanguageToggle(): JSX.Element {
  const { language, setLanguage } = useLanguage();
  const strings = useStrings().nav;
  const [[english, englishLabel], [chinese, chineseLabel]] = LANGUAGES;
  return (
    <SwitchPrimitive.Root
      checked={language === chinese}
      onCheckedChange={checked => setLanguage(checked ? chinese : english)}
      aria-label={strings.language}
      className={cn(
        "group relative grid h-8 w-[72px] shrink-0 cursor-pointer grid-cols-2 rounded-full",
        "bg-white/[0.06] ring-1 ring-white/15 ring-inset backdrop-blur-md",
        "transition-[box-shadow,background-color] duration-300 hover:bg-white/10",
        "outline-none focus-visible:ring-2 focus-visible:ring-primary",
      )}
    >
      <SwitchPrimitive.Thumb
        className={cn(
          "absolute top-[3px] left-[3px] h-[26px] w-[33px] rounded-full bg-white",
          "shadow-[0_1px_2px_rgba(0,0,0,0.4),0_4px_12px_rgba(129,140,248,0.35)]",
          "transition-transform duration-300 ease-[cubic-bezier(0.34,1.4,0.64,1)]",
          "data-[state=checked]:translate-x-[33px]",
        )}
      />
      <span
        lang={english}
        className={cn(LABEL_CLASSES, "text-zinc-950 group-data-[state=checked]:text-white/55")}
      >
        {englishLabel}
      </span>
      <span
        lang={chinese}
        className={cn(LABEL_CLASSES, "text-white/55 group-data-[state=checked]:text-zinc-950")}
      >
        {chineseLabel}
      </span>
    </SwitchPrimitive.Root>
  );
}
