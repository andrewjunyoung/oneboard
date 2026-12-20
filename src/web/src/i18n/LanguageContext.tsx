import { createContext, useContext, useEffect, useState } from "react";
import type { JSX, ReactNode } from "react";
import { TRANSLATIONS } from "./translations";
import type { Language, Strings } from "./translations";

const STORAGE_KEY = "oneboard-language";

interface LanguageState {
  language: Language;
  setLanguage: (language: Language) => void;
}

const LanguageContext = createContext<LanguageState>({
  language: "en",
  setLanguage: () => {},
});

const isLanguage = (value: unknown): value is Language => value === "en" || value === "zh";

function initialLanguage(): Language {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (isLanguage(stored)) return stored;
  } catch {
    return "en";
  }
  return navigator.language.startsWith("zh") ? "zh" : "en";
}

export function LanguageProvider({ children }: { children: ReactNode }): JSX.Element {
  const [language, setLanguage] = useState<Language>(initialLanguage);

  useEffect(() => {
    document.documentElement.lang = language === "zh" ? "zh-CN" : "en";
    try {
      localStorage.setItem(STORAGE_KEY, language);
    } catch {
      return;
    }
  }, [language]);

  return <LanguageContext.Provider value={{ language, setLanguage }}>{children}</LanguageContext.Provider>;
}

export const useLanguage = (): LanguageState => useContext(LanguageContext);

export const useStrings = (): Strings => TRANSLATIONS[useLanguage().language];
