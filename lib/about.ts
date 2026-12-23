import type { Locale, Localized } from "./i18n";

/**
 * Contenido de "Sobre mí" y contacto, en español y en inglés. Lo que no
 * depende del idioma (mail, links, zona horaria) está una sola vez.
 */

export type AboutFact = { label: string; value: string; href?: string };
export type StackGroup = { label: string; items: string[] };
export type ContactLink = { label: string; href: string };

const shared = {
  name: "Ian Kasperczak",
  email: "iankasperczak@gmail.com",

  /** Los que tienen href vacío no se muestran. */
  links: [
    { label: "LinkedIn", href: "https://www.linkedin.com/in/ian-kasperczak/" },
    { label: "GitHub", href: "https://github.com/IanKasperczak" },
  ] satisfies ContactLink[],

  cvHref: "/cv/Ian-Kasperczak-CV.pdf",

  /** Para mostrar la hora local en el contacto. Rosario usa la zona de Córdoba. */
  location: { label: "Rosario, Argentina", timeZone: "America/Argentina/Cordoba", utcOffset: "GMT−3" },
};

const text: Localized<{
  /** Título del hero, una línea por elemento. */
  greeting: string[];
  /** Rotan en el hero, después de "Desarrollo…" / "I build…". Salen de los proyectos del cuarto. */
  roles: string[];
  bio: string[];
  facts: AboutFact[];
  /** Lo que usó en proyectos y en la facultad (sale del CV). */
  stack: StackGroup[];
  /** Bajada de la sección de contacto. */
  contactNote: string;
  /** Estado que se muestra en el contacto. */
  availability: string;
  /** El CV está en español: en inglés se aclara. */
  cvDetail: string;
}> = {
  es: {
    greeting: ["Hola,", "soy Ian."],
    roles: ["herramientas con IA", "bots de automatización", "aplicaciones web"],
    bio: [
      "Estoy en cuarto año de Ingeniería en Sistemas de la Información en la UTN Rosario. Lo que más me gusta es construir cosas a medida con IA: herramientas que resuelvan un problema concreto y que además den gusto usar.",
      "Cada proyecto lo tomo como una prueba: llevar lo que veo en las cátedras, como análisis de sistemas, bases de datos o arquitectura, a algo que funcione de verdad, y acercarme lo más posible a un acabado profesional. Me importa tanto que haga lo que tiene que hacer como que se vea bien. La IA es parte de mi forma de trabajar: me deja avanzar rápido, pero leo y entiendo todo lo que entra al código.",
      "Con amigos de la facultad armamos Lince, donde hacemos webs y automatizaciones para negocios. Ahora busco mi primer trabajo estable como desarrollador, en un equipo donde pueda seguir creciendo como ingeniero.",
    ],
    facts: [
      { label: "Estudio", value: "Ing. en Sistemas · UTN FRRo" },
      { label: "Cursando", value: "4.º año" },
      { label: "Desde", value: "Rosario, Santa Fe" },
      { label: "Ahora mismo", value: "Construyendo Lince", href: "https://lince-automate.com.ar" },
      { label: "Fuera del código", value: "Dibujo y diseño" },
      { label: "Idiomas", value: "Español nativo · Inglés B2" },
    ],
    stack: [
      { label: "Lenguajes", items: ["TypeScript", "JavaScript", "Python", "C"] },
      { label: "Frontend", items: ["React", "Next.js", "Tailwind CSS", "Vite", "Material UI"] },
      { label: "Backend", items: ["Node.js", "Express", "FastAPI", "APIs REST", "RAG"] },
      { label: "Datos", items: ["PostgreSQL", "Sequelize", "Supabase"] },
      { label: "Herramientas", items: ["Git", "GitHub", "Vercel", "Vitest", "Jest"] },
    ],
    contactNote:
      "Estoy buscando mi primer trabajo como desarrollador. Si tenés una propuesta, una pregunta sobre algún proyecto o simplemente querés charlar, escribime.",
    availability: "Buscando mi primer trabajo",
    cvDetail: "PDF · 1 página",
  },
  en: {
    greeting: ["Hi,", "I'm Ian."],
    roles: ["AI-powered tools", "automation bots", "web apps"],
    bio: [
      "I'm in my fourth year of Information Systems Engineering at UTN Rosario, Argentina. What I enjoy most is building custom things with AI: tools that solve a concrete problem and are also a pleasure to use.",
      "I treat every project as a test: taking what I learn in class, like systems analysis, databases or software architecture, and turning it into something that actually works, as close to a professional finish as I can get. I care as much about it doing its job as about it looking good. AI is part of how I work: it lets me move fast, but I read and understand everything that goes into the code.",
      "With friends from university we started Lince, where we build websites and automations for businesses. Now I'm looking for my first full-time job as a developer, on a team where I can keep growing as an engineer.",
    ],
    facts: [
      { label: "Studying", value: "Information Systems Eng. · UTN FRRo" },
      { label: "Year", value: "4th year" },
      { label: "Based in", value: "Rosario, Argentina" },
      { label: "Right now", value: "Building Lince", href: "https://lince-automate.com.ar" },
      { label: "Outside of code", value: "Drawing and design" },
      { label: "Languages", value: "Spanish (native) · English (B2)" },
    ],
    stack: [
      { label: "Languages", items: ["TypeScript", "JavaScript", "Python", "C"] },
      { label: "Frontend", items: ["React", "Next.js", "Tailwind CSS", "Vite", "Material UI"] },
      { label: "Backend", items: ["Node.js", "Express", "FastAPI", "REST APIs", "RAG"] },
      { label: "Data", items: ["PostgreSQL", "Sequelize", "Supabase"] },
      { label: "Tools", items: ["Git", "GitHub", "Vercel", "Vitest", "Jest"] },
    ],
    contactNote:
      "I'm looking for my first job as a developer. If you have an opportunity, a question about one of my projects, or just want to chat, send me an email.",
    availability: "Looking for my first job",
    cvDetail: "PDF · 1 page · in Spanish",
  },
};

const ABOUT = {
  es: { ...shared, ...text.es },
  en: { ...shared, ...text.en },
};

export type About = (typeof ABOUT)["es"];

export function getAbout(locale: Locale): About {
  return ABOUT[locale];
}
