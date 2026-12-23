import type { ReactNode } from "react";
import { Parkinsans, Tilt_Warp } from "next/font/google";
import type { Locale } from "@/lib/i18n";
import { THEME_SCRIPT } from "@/lib/theme";
import "@/app/globals.css";

/** Títulos: redonda y con peso, como letras de juguete. */
const display = Tilt_Warp({
  variable: "--font-tilt",
  subsets: ["latin"],
});

/**
 * Texto: sans geométrica de formas redondeadas, cálida como el diorama.
 * Sólo latina a propósito: las fuentes con CJK (Zen Maru, M PLUS) llegan en
 * cientos de fragmentos que next/font no puede filtrar por subset.
 */
const body = Parkinsans({
  variable: "--font-parkinsans",
  subsets: ["latin"],
});

/**
 * El <html> de las dos versiones del sitio (app/(es) y app/(en) tienen cada
 * una su layout raíz y usan este). El tema se resuelve con un script en el
 * <head>, antes de pintar: sin él, una visita en modo oscuro vería un
 * destello claro hasta que cargue React.
 */
export default function RootDocument({ locale, children }: { locale: Locale; children: ReactNode }) {
  return (
    <html
      lang={locale}
      data-theme="light"
      // El script cambia data-theme antes de hidratar: React tiene que aceptarlo.
      suppressHydrationWarning
      className={`${display.variable} ${body.variable} h-full antialiased`}
    >
      {/* Es el <head> del layout raíz (este componente sólo se usa desde ahí). */}
      {/* eslint-disable-next-line @next/next/no-head-element */}
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      <body className="flex min-h-full flex-col overflow-x-hidden">{children}</body>
    </html>
  );
}
