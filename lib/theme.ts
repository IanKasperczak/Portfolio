/**
 * Tema claro / oscuro. Por defecto sigue al sistema; si la persona elige uno
 * con el interruptor, se guarda en localStorage. Si elige el mismo que tiene
 * el sistema, se borra lo guardado y vuelve a seguirlo (así no queda "pegada"
 * a un tema que ya no es una elección).
 *
 * El tema activo vive en <html data-theme="light|dark">: lo leen el CSS
 * (variant `dark:` y variables en globals.css) y la escena 3D (ThemeSync).
 */

export type Theme = "light" | "dark";

export const THEME_STORAGE_KEY = "theme";
export const DARK_QUERY = "(prefers-color-scheme: dark)";

/** Corre en el <head> antes de pintar. Mismo criterio que `resolveTheme`. */
export const THEME_SCRIPT = `(function(){try{var t=localStorage.getItem("${THEME_STORAGE_KEY}");var d=t?t==="dark":matchMedia("${DARK_QUERY}").matches;document.documentElement.dataset.theme=d?"dark":"light"}catch(e){}})()`;

function readStored(): Theme | null {
  try {
    const value = localStorage.getItem(THEME_STORAGE_KEY);
    return value === "light" || value === "dark" ? value : null;
  } catch {
    return null;
  }
}

export function systemTheme(): Theme {
  return window.matchMedia(DARK_QUERY).matches ? "dark" : "light";
}

/** El elegido, o el del sistema si no eligió ninguno. */
export function resolveTheme(): Theme {
  return readStored() ?? systemTheme();
}

export function currentTheme(): Theme {
  return document.documentElement.dataset.theme === "dark" ? "dark" : "light";
}

/** Aplica un tema. Con `remember`, lo guarda como elección (o la borra si coincide con el sistema). */
export function applyTheme(theme: Theme, { remember = false } = {}) {
  if (remember) {
    try {
      if (theme === systemTheme()) localStorage.removeItem(THEME_STORAGE_KEY);
      else localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // Sin storage (modo privado estricto): el cambio vale sólo para esta visita.
    }
  }
  document.documentElement.dataset.theme = theme;
}

/** Hay elección guardada: el sistema ya no manda. */
export function hasStoredTheme() {
  return readStored() !== null;
}
