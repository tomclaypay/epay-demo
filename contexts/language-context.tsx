"use client";

import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import {
  translations,
  type Language,
  type TranslationKey,
} from "@/lib/translations";
import { Toaster } from "@/components/ui/sonner";

interface LanguageContextType {
  language: Language;
  setLanguage: (lang: Language) => void;
  /** values thay các chỗ {tên} trong câu. */
  t: (key: TranslationKey, values?: Record<string, string>) => string;
}

const LanguageContext = createContext<LanguageContextType | undefined>(
  undefined
);

export function LanguageProvider({ children }: { children: ReactNode }) {
  const [language, setLanguage] = useState<Language>("vi");

  useEffect(() => {
    document.documentElement.lang = language;
  }, [language]);

  const t = (key: TranslationKey, values: Record<string, string> = {}) =>
    (translations[language][key] || key).replace(
      /\{(\w+)\}/g,
      (slot, name) => values[name] ?? slot
    );

  return (
    <LanguageContext.Provider value={{ language, setLanguage, t }}>
      {children}
      <Toaster theme="light" position="top-center" />
    </LanguageContext.Provider>
  );
}

export function useLanguage() {
  const context = useContext(LanguageContext);
  if (context === undefined) {
    throw new Error("useLanguage must be used within a LanguageProvider");
  }
  return context;
}
