/**
 * Idiomas del sitio. Español en "/" e inglés en "/en": cada uno tiene su
 * propio layout raíz (app/(es) y app/(en)), así el <html lang> es el correcto
 * y las dos versiones se generan estáticas.
 */

export const LOCALES = ["es", "en"] as const;
export type Locale = (typeof LOCALES)[number];

/** Un texto (o lo que sea) en cada idioma. */
export type Localized<T = string> = Record<Locale, T>;

/** Ruta de inicio de cada idioma. */
export const LOCALE_HOME: Localized = { es: "/", en: "/en" };

/** Textos de la interfaz. El contenido (bio, proyectos) vive en lib/about.ts y lib/projects.ts. */
export const dictionaries = {
  es: {
    metadata: {
      title: "Ian Kasperczak — Portfolio",
      description: "Portfolio de Ian Kasperczak: un cuarto en miniatura donde cada objeto es un proyecto.",
    },
    sections: {
      home: "Inicio",
      about: "Sobre mí",
      projects: "Proyectos",
      contact: "Contacto",
      nav: "Secciones de la página",
    },
    hero: {
      label: "Presentación",
      build: "Desarrollo",
      intro: "Este es mi cuarto en miniatura y cada objeto es un proyecto.",
      hintPointer: "Mové el mouse y pasá por encima de los objetos.",
      hintTouch: "Tocá un objeto para ver de qué se trata.",
      cta: "Conoceme",
      roomHint: (count: number) => `${count} proyectos · tocá uno para abrirlo`,
    },
    about: {
      stack: "Con qué trabajo",
    },
    projects: {
      subtitle: "Lo que está en el cuarto, y algo más, en versión lista.",
      upcoming: "Próximamente",
      close: "Cerrar",
    },
    contact: {
      title: "¿Hablamos?",
      status: "Estado",
      localTime: "Hora local",
      cv: "Mi CV",
    },
    preferences: {
      label: "Preferencias",
      darkMode: "Modo oscuro",
      language: "Idioma",
      languageNames: { es: "Español", en: "English" },
    },
  },
  en: {
    metadata: {
      title: "Ian Kasperczak — Portfolio",
      description: "Ian Kasperczak's portfolio: a miniature room where every object is a project.",
    },
    sections: {
      home: "Home",
      about: "About me",
      projects: "Projects",
      contact: "Contact",
      nav: "Page sections",
    },
    hero: {
      label: "Introduction",
      build: "I build",
      intro: "This is my room in miniature, and every object in it is a project.",
      hintPointer: "Move your mouse around and hover over the objects.",
      hintTouch: "Tap an object to see what it is.",
      cta: "Get to know me",
      roomHint: (count: number) => `${count} projects · pick one to open it`,
    },
    about: {
      stack: "What I work with",
    },
    projects: {
      subtitle: "Everything in the room, and a bit more, as a list.",
      upcoming: "Coming soon",
      close: "Close",
    },
    contact: {
      title: "Let's talk",
      status: "Status",
      localTime: "Local time",
      cv: "My CV",
    },
    preferences: {
      label: "Preferences",
      darkMode: "Dark mode",
      language: "Language",
      languageNames: { es: "Español", en: "English" },
    },
  },
} satisfies Localized<unknown>;

export type Dictionary = (typeof dictionaries)["es"];
