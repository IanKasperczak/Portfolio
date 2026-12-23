import type { Metadata } from "next";
import type { ReactNode } from "react";
import RootDocument from "@/components/RootDocument";
import { dictionaries } from "@/lib/i18n";

export const metadata: Metadata = dictionaries.en.metadata;

/** Layout raíz de la versión en inglés ("/en"). */
export default function EnglishLayout({ children }: { children: ReactNode }) {
  return <RootDocument locale="en">{children}</RootDocument>;
}
