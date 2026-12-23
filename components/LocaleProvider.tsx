"use client";

import { createContext, useContext, type ReactNode } from "react";
import { dictionaries, type Locale } from "@/lib/i18n";

const LocaleContext = createContext<Locale>("es");

/** Idioma de la página. Lo pone HomePage según la ruta ("/" o "/en"). */
export function LocaleProvider({ locale, children }: { locale: Locale; children: ReactNode }) {
  return <LocaleContext.Provider value={locale}>{children}</LocaleContext.Provider>;
}

export function useLocale(): Locale {
  return useContext(LocaleContext);
}

/** Textos de la interfaz en el idioma actual. */
export function useDictionary() {
  return dictionaries[useLocale()];
}
