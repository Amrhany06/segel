"use client";

import React, { createContext, useContext, useState, useEffect, ReactNode } from "react";
import { t, Lang, TranslationKey } from "@/lib/i18n";

interface LangContextValue {
  lang: Lang;
  setLang: (l: Lang) => void;
  t: (key: TranslationKey) => string;
  isRTL: boolean;
}

const LangContext = createContext<LangContextValue>({
  lang: "en",
  setLang: () => {},
  t: (k) => k,
  isRTL: false,
});

export function LangProvider({ children }: { children: ReactNode }) {
  const [lang, setLang] = useState<Lang>(() => {
    if (typeof window !== "undefined") {
      const saved = localStorage.getItem("segel_lang") as Lang | null;
      if (saved === "ar" || saved === "en") return saved;
    }
    return "en";
  });

  const isRTL = lang === "ar";

  useEffect(() => {
    if (typeof document !== "undefined") {
      document.documentElement.dir = isRTL ? "rtl" : "ltr";
      document.documentElement.lang = lang;
    }
    if (typeof window !== "undefined") {
      try { localStorage.setItem("segel_lang", lang); } catch { /* ignore */ }
    }
  }, [lang, isRTL]);

  const translate = (key: TranslationKey) => t(key, lang);

  return (
    <LangContext.Provider value={{ lang, setLang, t: translate, isRTL }}>
      <div dir={isRTL ? "rtl" : "ltr"} lang={lang} className="min-h-screen">
        {children}
      </div>
    </LangContext.Provider>
  );
}

export function useLang() {
  return useContext(LangContext);
}
