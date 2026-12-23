import type { Metadata } from "next";
import type { ReactNode } from "react";
import RootDocument from "@/components/RootDocument";
import { dictionaries } from "@/lib/i18n";

export const metadata: Metadata = dictionaries.es.metadata;

/** Layout raíz de la versión en español ("/"). */
export default function SpanishLayout({ children }: { children: ReactNode }) {
  return <RootDocument locale="es">{children}</RootDocument>;
}
