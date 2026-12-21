import type { JSX } from "react";
import { DropdownMenu } from "radix-ui";
import { Check, Globe } from "lucide-react";
import { cn } from "@/lib/utils";
import { useLanguage, useStrings } from "../i18n/LanguageContext";
import { LANGUAGES, type Language } from "../i18n/translations";

export default function LanguageMenu(): JSX.Element {
  const { language, setLanguage } = useLanguage();
  const strings = useStrings().nav;
  return (
    <DropdownMenu.Root modal={false}>
      <DropdownMenu.Trigger
        aria-label={strings.language}
        className={cn(
          "grid size-8 cursor-pointer place-items-center rounded-full text-white/60",
          "transition-colors duration-200 hover:bg-white/10 hover:text-white",
          "outline-none focus-visible:ring-2 focus-visible:ring-white/40",
          "data-[state=open]:bg-white/10 data-[state=open]:text-white",
        )}
      >
        <Globe className="size-[18px]" strokeWidth={1.75} />
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          align="end"
          sideOffset={8}
          className={cn(
            "z-[1100] min-w-36 rounded-xl p-1",
            "bg-card/90 ring-1 ring-white/10 backdrop-blur-xl",
            "shadow-[0_8px_32px_rgba(0,0,0,0.5)]",
          )}
        >
          <DropdownMenu.RadioGroup value={language} onValueChange={value => setLanguage(toLanguage(value))}>
            {LANGUAGES.map(([code, label]) => (
              <DropdownMenu.RadioItem
                key={code}
                value={code}
                lang={code}
                className={cn(
                  "flex cursor-pointer items-center justify-between gap-6 rounded-lg px-3 py-2",
                  "text-sm font-medium text-white/80 outline-none select-none",
                  "data-[highlighted]:bg-white/10 data-[highlighted]:text-white",
                )}
              >
                {label}
                <DropdownMenu.ItemIndicator>
                  <Check className="size-4" strokeWidth={2} />
                </DropdownMenu.ItemIndicator>
              </DropdownMenu.RadioItem>
            ))}
          </DropdownMenu.RadioGroup>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}

function toLanguage(value: string): Language {
  return LANGUAGES.find(([code]) => code === value)?.[0] ?? "en";
}
