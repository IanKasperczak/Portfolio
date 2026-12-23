import type { WobbleSettings } from "@/components/Scene3D/interaction";
import type { Locale, Localized } from "./i18n";

/**
 * Proyectos del portfolio. Los que tienen `room` aparecen además como un
 * objeto del diorama 3D (modelo en /public/models, fuente editable en
 * blender/diorama.blend); los demás sólo en la lista.
 *
 * Los textos están en español y en inglés; `getProjects(locale)` devuelve
 * cada proyecto ya con los de un idioma.
 */

export type ProjectLink = { label: string; href: string };

/** Cómo aparece el proyecto dentro del cuarto. */
export type RoomPlacement = {
  /** Modelo .glb servido desde /public/models. Su origen está en la base. */
  model: string;
  /** Posición de la base del modelo dentro del cuarto. El piso es y = 0. */
  position: [number, number, number];
  /** Caja aproximada que ocupa el modelo (ancho / alto / profundidad), en unidades de escena. */
  size: [number, number, number];
  /** Cómo se tambalea cuando se mueve el cuarto. Sin definir usa DEFAULT_WOBBLE. */
  wobble?: WobbleSettings;
};

export type Project = {
  id: string;
  name: string;
  /** Contexto corto: de dónde sale el proyecto. */
  context: string;
  /** Proyecto que todavía no está listo para mostrar. */
  upcoming?: boolean;
  description: string;
  tech: string[];
  links: ProjectLink[];
  /** Color del brillo y del marcador del objeto en el cuarto. */
  accent: string;
  room?: RoomPlacement;
};

export type RoomProject = Project & { room: RoomPlacement };

/** Un proyecto tal como se escribe acá: lo que cambia con el idioma, por idioma. */
type ProjectSource = Omit<Project, "name" | "context" | "description" | "tech" | "links"> & {
  name: string | Localized;
  context: Localized;
  description: Localized;
  tech: string[] | Localized<string[]>;
  links: { href: string; label: string | Localized }[];
};

const LIVE_APP: Localized = { es: "Ver la app", en: "Live app" };

const sources: ProjectSource[] = [
  {
    id: "study-ai",
    name: "Study AI",
    context: { es: "Proyecto personal", en: "Personal project" },
    description: {
      es: "Una app para estudiar con IA. Subís tus apuntes (PDF, DOCX, TXT) y los ordena sola en temas y subtemas. Después te arma resúmenes, explicaciones simples y quizzes, y tiene un chat que responde sobre tu propio material con RAG.",
      en: "An app for studying with AI. You upload your notes (PDF, DOCX, TXT) and it sorts them into topics and subtopics on its own. Then it puts together summaries, simple explanations and quizzes, and it has a chat that answers questions about your own material using RAG.",
    },
    tech: ["Next.js", "TypeScript", "Tailwind CSS", "Python", "FastAPI", "RAG"],
    links: [
      { label: LIVE_APP, href: "https://study-ai-hazel.vercel.app/" },
      { label: { es: "Código", en: "Code" }, href: "https://github.com/IanKasperczak/study-ai" },
    ],
    accent: "#ffb27a",
    room: {
      model: "/models/books.glb",
      position: [-2.45, 0, 0.55],
      size: [1.6, 1.1, 1.5],
      // Pila de libros: se bambolea un poco, sin perder la compostura.
      wobble: { stiffness: 150, damping: 5, response: 0.035 },
    },
  },
  {
    id: "gimnasio",
    name: { es: "Sistema para un gimnasio", en: "Gym management system" },
    context: {
      es: "TP de Desarrollo de Software · UTN",
      en: "Software Development course project · UTN",
    },
    description: {
      es: "Trabajo integrador en equipo de tres. Los clientes reservan turnos en clases con cupo, y el gimnasio gestiona membresías, rutinas y asistencia. Cada rol (administrador, profesor, cliente) entra con su cuenta y sus permisos.",
      en: "A final course project built by a team of three. Members book spots in classes with limited capacity, and the gym manages memberships, workout plans and attendance. Each role (admin, trainer, member) signs in with its own account and permissions.",
    },
    tech: ["React", "TypeScript", "Material UI", "Node.js", "Express", "PostgreSQL", "Sequelize"],
    links: [
      { label: LIVE_APP, href: "https://trabajo-dsw-frontend.vercel.app/" },
      { label: "Frontend", href: "https://github.com/IanKasperczak/Trabajo-Desarrollo-Frontend" },
      { label: "Backend", href: "https://github.com/Campesianoo/Trabajo-Desarrollo" },
    ],
    accent: "#8fe0cd",
    room: {
      model: "/models/laptop.glb",
      // Apoyada sobre el escritorio, cuya superficie está a y = 1.7.
      position: [0.25, 1.7, -3.0],
      size: [1.8, 1.0, 1.6],
      // Notebook: rígida y plana, casi no se mueve.
      wobble: { stiffness: 300, damping: 14, response: 0.015 },
    },
  },
  {
    id: "lince",
    name: "Lince",
    context: {
      es: "Con amigos de la facultad · 2026 – hoy",
      en: "With friends from university · 2026 – present",
    },
    description: {
      es: "Un proyecto que armamos entre estudiantes. Analizamos cómo trabaja cada negocio y le hacemos webs, apps y automatizaciones a medida para sacarle de encima las tareas manuales.",
      en: "A project we started as students. We look at how each business works and build custom websites, apps and automations to take manual tasks off their plate.",
    },
    tech: {
      es: ["Análisis de procesos", "Aplicaciones web", "APIs REST", "Automatización"],
      en: ["Process analysis", "Web applications", "REST APIs", "Automation"],
    },
    links: [{ label: "lince-automate.com.ar", href: "https://lince-automate.com.ar" }],
    accent: "#e9a15e",
    // Todavía sin objeto propio en el cuarto.
  },
  {
    id: "bot",
    name: "Alcancía",
    context: { es: "Proyecto personal", en: "Personal project" },
    description: {
      es: "Un bot de Telegram para llevar los gastos escribiéndole como a un amigo. Compara tus meses con la inflación real del INDEC, para saber si gastaste más o si solo subieron los precios. La IA entiende lo que le decís, y las cuentas las hace el código.",
      en: "A Telegram bot for tracking expenses by texting it like a friend. It compares your months using Argentina's official inflation data, so you know whether you spent more or prices just went up. The AI understands what you say, and the code does the math. It speaks Spanish.",
    },
    tech: {
      es: ["TypeScript", "Node.js", "PostgreSQL", "IA con herramientas", "Telegram"],
      en: ["TypeScript", "Node.js", "PostgreSQL", "AI tool use", "Telegram"],
    },
    links: [
      {
        label: { es: "Probar la demo", en: "Try the demo" },
        href: "https://t.me/SoyAlcanciaBot?start=demo",
      },
    ],
    accent: "#ffd978",
    room: {
      model: "/models/robot.glb",
      position: [1.95, 0, 1.45],
      size: [1.1, 1.75, 1.3],
      // Robot: alto y liviano, el que más se tambalea.
      wobble: { stiffness: 95, damping: 3.6, response: 0.05 },
    },
  },
];

function pick<T>(value: T | Localized<T>, locale: Locale): T {
  // Un Localized es un objeto con las claves de los idiomas; un string o un array no.
  return typeof value === "object" && value !== null && !Array.isArray(value) && locale in value
    ? (value as Localized<T>)[locale]
    : (value as T);
}

function localize(source: ProjectSource, locale: Locale): Project {
  return {
    ...source,
    name: pick(source.name, locale),
    context: source.context[locale],
    description: source.description[locale],
    tech: pick(source.tech, locale),
    links: source.links.map((link) => ({ href: link.href, label: pick(link.label, locale) })),
  };
}

// Armados una sola vez: las listas son estables entre renders.
const PROJECTS: Localized<Project[]> = {
  es: sources.map((source) => localize(source, "es")),
  en: sources.map((source) => localize(source, "en")),
};

const ROOM_PROJECTS: Localized<RoomProject[]> = {
  es: PROJECTS.es.filter((project): project is RoomProject => Boolean(project.room)),
  en: PROJECTS.en.filter((project): project is RoomProject => Boolean(project.room)),
};

export function getProjects(locale: Locale): Project[] {
  return PROJECTS[locale];
}

/** Los que tienen objeto en el cuarto. */
export function getRoomProjects(locale: Locale): RoomProject[] {
  return ROOM_PROJECTS[locale];
}

/** Modelos de los objetos del cuarto, para precargarlos. */
export const ROOM_MODELS = ROOM_PROJECTS.es.map((project) => project.room.model);
