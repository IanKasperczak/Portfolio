"use client";

import { useState } from "react";
import { LocaleProvider } from "@/components/LocaleProvider";
import ProjectPanel from "@/components/ProjectPanel";
import About from "@/components/sections/About";
import Contact from "@/components/sections/Contact";
import Hero from "@/components/sections/Hero";
import ProjectList from "@/components/sections/ProjectList";
import Preferences from "@/components/ui/Preferences";
import SectionNav, { type NavSection } from "@/components/ui/SectionNav";
import { dictionaries, type Locale, type Localized } from "@/lib/i18n";
import type { Project } from "@/lib/projects";

/** Mismos ids que las secciones. Armadas una vez: SectionNav mide cuando cambian. */
const SECTIONS: Localized<NavSection[]> = {
  es: navSections("es"),
  en: navSections("en"),
};

function navSections(locale: Locale): NavSection[] {
  const labels = dictionaries[locale].sections;
  return [
    { id: "inicio", label: labels.home },
    { id: "sobre-mi", label: labels.about },
    { id: "proyectos", label: labels.projects },
    { id: "contacto", label: labels.contact },
  ];
}

/** La página entera, en un idioma. La usan app/(es)/page.tsx y app/(en)/en/page.tsx. */
export default function HomePage({ locale }: { locale: Locale }) {
  // El panel de detalle se abre tanto desde el cuarto como desde la lista.
  const [selected, setSelected] = useState<Project | null>(null);

  return (
    <LocaleProvider locale={locale}>
      <main className="relative flex flex-1 flex-col">
        <Hero onSelectProject={setSelected} />
        <About />
        <ProjectList onSelect={setSelected} />
        <Contact />
        <SectionNav sections={SECTIONS[locale]} label={dictionaries[locale].sections.nav} />
        <ProjectPanel project={selected} onClose={() => setSelected(null)} />
      </main>
      <Preferences />
    </LocaleProvider>
  );
}
