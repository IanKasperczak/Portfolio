"use client";

import { useEffect, useSyncExternalStore, type MouseEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useDictionary, useLocale } from "@/components/LocaleProvider";
import { LOCALE_HOME, LOCALES, type Locale } from "@/lib/i18n";
import { applyTheme, currentTheme, DARK_QUERY, hasStoredTheme, systemTheme } from "@/lib/theme";

/*
 * Dos interruptores arriba a la derecha: idioma y tema. Cada uno es una
 * pastilla con dos opciones y una perilla que se desliza a la elegida.
 */

const pill =
  "relative flex h-9 items-center rounded-full bg-[var(--surface)] p-1 shadow-sm ring-1 ring-amber-900/15 backdrop-blur-sm";
const knob =
  "pointer-events-none absolute top-1 left-1 h-7 w-9 rounded-full bg-amber-950 shadow-sm transition-transform duration-200 ease-[var(--ease-out)] motion-reduce:transition-none";
const option =
  "relative z-10 grid h-7 w-9 place-items-center rounded-full text-xs font-medium transition-colors duration-200";
const focusRing = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-900/50";

/* -------------------------------------------------------------------------- */
/*  Tema                                                                       */
/* -------------------------------------------------------------------------- */

function subscribeTheme(onChange: () => void) {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  return () => observer.disconnect();
}

function SunIcon() {
  return (
    <svg viewBox="0 0 16 16" className="size-4" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round">
      <circle cx="8" cy="8" r="2.75" />
      <path d="M8 1.5v1.2M8 13.3v1.2M1.5 8h1.2M13.3 8h1.2M3.4 3.4l.85.85M11.75 11.75l.85.85M3.4 12.6l.85-.85M11.75 4.25l.85-.85" />
    </svg>
  );
}

function MoonIcon() {
  return (
    <svg viewBox="0 0 16 16" className="size-4" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round">
      <path d="M13.2 9.6A5.5 5.5 0 0 1 6.4 2.8a5.5 5.5 0 1 0 6.8 6.8Z" />
    </svg>
  );
}

function ThemeSwitch() {
  const t = useDictionary();
  // En el servidor no se sabe el tema: "light". La perilla igual arranca en su
  // lugar porque la posiciona el CSS (variant dark:), no este estado.
  const dark = useSyncExternalStore(subscribeTheme, () => currentTheme() === "dark", () => false);

  // Mientras no haya elegido uno, sigue al sistema también en vivo.
  useEffect(() => {
    const media = window.matchMedia(DARK_QUERY);
    const follow = () => {
      if (!hasStoredTheme()) applyTheme(systemTheme());
    };
    media.addEventListener("change", follow);
    return () => media.removeEventListener("change", follow);
  }, []);

  const toggle = () => {
    const next = currentTheme() === "dark" ? "light" : "dark";
    const swap = () => applyTheme(next, { remember: true });
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    // Fundido de toda la página entre los dos temas. El cuarto 3D hace su
    // propia transición, más lenta, como un atardecer.
    if (!reduce && typeof document.startViewTransition === "function") document.startViewTransition(swap);
    else swap();
  };

  return (
    <button
      type="button"
      role="switch"
      aria-checked={dark}
      aria-label={t.preferences.darkMode}
      onClick={toggle}
      className={`${pill} cursor-pointer ${focusRing}`}
    >
      <span aria-hidden className={`${knob} dark:translate-x-9`} />
      <span aria-hidden className={`${option} text-[var(--background)] dark:text-amber-900/70`}>
        <SunIcon />
      </span>
      <span aria-hidden className={`${option} text-amber-900/70 dark:text-[var(--background)]`}>
        <MoonIcon />
      </span>
    </button>
  );
}

/* -------------------------------------------------------------------------- */
/*  Idioma                                                                     */
/* -------------------------------------------------------------------------- */

/** Ids de las secciones (iguales en los dos idiomas), en orden. */
const SECTION_IDS = ["inicio", "sobre-mi", "proyectos", "contacto"];

/** La sección que se está leyendo: al cambiar de idioma se vuelve a ella. */
function currentSectionId(): string | null {
  let current: string | null = null;
  for (const id of SECTION_IDS) {
    const element = document.getElementById(id);
    if (element && element.getBoundingClientRect().top <= window.innerHeight * 0.4) current = id;
  }
  return current === "inicio" ? null : current;
}

function LanguageSwitch() {
  const locale = useLocale();
  const t = useDictionary();
  const router = useRouter();

  // Cada idioma tiene su propio layout raíz: el cambio recarga la página.
  // Se lleva la sección actual para no volver al principio.
  const handleClick = (event: MouseEvent<HTMLAnchorElement>, target: Locale) => {
    if (target === locale) {
      event.preventDefault();
      return;
    }
    const section = currentSectionId();
    if (section) {
      event.preventDefault();
      router.push(`${LOCALE_HOME[target]}#${section}`);
    }
  };

  return (
    <nav aria-label={t.preferences.language} className={pill}>
      <span aria-hidden className={`${knob} ${locale === "en" ? "translate-x-9" : ""}`} />
      {LOCALES.map((target) => {
        const active = target === locale;
        return (
          <Link
            key={target}
            href={LOCALE_HOME[target]}
            hrefLang={target}
            lang={target}
            aria-label={t.preferences.languageNames[target]}
            aria-current={active ? "true" : undefined}
            onClick={(event) => handleClick(event, target)}
            className={`${option} uppercase ${focusRing} ${
              active ? "text-[var(--background)]" : "text-amber-900/70 hover:text-amber-950"
            }`}
          >
            {target}
          </Link>
        );
      })}
    </nav>
  );
}

export default function Preferences() {
  return (
    <div className="fixed top-4 right-4 z-30 flex items-center gap-2 sm:top-5 sm:right-6">
      <LanguageSwitch />
      <ThemeSwitch />
    </div>
  );
}
