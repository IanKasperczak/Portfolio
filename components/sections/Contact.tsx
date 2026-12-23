import { useDictionary, useLocale } from "@/components/LocaleProvider";
import LocalTime from "@/components/ui/LocalTime";
import Reveal from "@/components/ui/Reveal";
import SplitReveal from "@/components/ui/SplitReveal";
import { getAbout } from "@/lib/about";

/*
 * La card usa sus propios colores (--card y --card-ink en globals.css): de día
 * es oscura sobre la página clara; de noche, apenas más clara que la página.
 */
const focusRing = "focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[var(--card-ink)]/60";
const tile = "rounded-2xl bg-white/[0.06] p-6 ring-1 ring-white/10";
const tileLabel = "text-[0.7rem] font-medium tracking-[0.18em] uppercase opacity-55";

export default function Contact() {
  const about = getAbout(useLocale());
  const t = useDictionary();
  const links = about.links.filter((link) => link.href);
  const [emailUser, emailDomain] = about.email.split("@");

  return (
    <section id="contacto" className="mx-auto w-full max-w-6xl px-6 pt-16 pb-20 sm:px-10 lg:px-16">
      <div className="grid gap-12 rounded-[2rem] bg-[var(--card)] px-8 py-14 text-[var(--card-ink)] sm:px-14 sm:py-20 lg:grid-cols-[1.35fr_1fr] lg:items-end lg:gap-16">
        <div>
          <h2 className="font-display text-[clamp(2.6rem,6vw,5rem)] leading-none">
            <SplitReveal inView text={t.contact.title} />
          </h2>
          <Reveal delay={0.15}>
            <p className="mt-5 max-w-lg text-base leading-relaxed opacity-75 sm:text-lg">{about.contactNote}</p>
          </Reveal>
          <Reveal delay={0.2}>
            <a
              href={`mailto:${about.email}`}
              className={`mt-10 inline-block font-display text-[clamp(1.3rem,3.2vw,2.2rem)] leading-tight underline decoration-white/25 decoration-2 underline-offset-[0.2em] transition-colors duration-200 hover:decoration-[var(--card-ink)] ${focusRing}`}
            >
              {/* En pantallas angostas corta en la @, no en medio de una palabra. */}
              {emailUser}
              <wbr />@{emailDomain}
            </a>
          </Reveal>
          <Reveal delay={0.25}>
            <ul className="mt-8 flex flex-wrap gap-3">
              {links.map((link) => (
                <li key={link.label}>
                  <a
                    href={link.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={`inline-flex items-center gap-2 rounded-full border border-white/25 px-5 py-2.5 text-sm font-medium transition-colors duration-200 hover:bg-[var(--card-ink)] hover:text-[var(--card)] ${focusRing}`}
                  >
                    {link.label}
                    <span aria-hidden>↗</span>
                  </a>
                </li>
              ))}
            </ul>
          </Reveal>
        </div>

        {/* Columna derecha: en pantallas anchas llena el espacio que dejaba vacío el texto. */}
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-1">
          <Reveal delay={0.2}>
            <div className={tile}>
              <p className={tileLabel}>{t.contact.status}</p>
              <p className="mt-3 flex items-center gap-3 text-lg">
                <span aria-hidden className="relative flex size-2.5">
                  <span className="absolute inset-0 animate-ping rounded-full bg-emerald-400/70 motion-reduce:animate-none" />
                  <span className="relative size-2.5 rounded-full bg-emerald-400" />
                </span>
                {about.availability}
              </p>
            </div>
          </Reveal>

          <Reveal delay={0.27}>
            <div className={tile}>
              <p className={tileLabel}>{about.location.label}</p>
              <p className="mt-2 font-display text-4xl tabular-nums">
                <LocalTime timeZone={about.location.timeZone} />
              </p>
              <p className="mt-1 text-sm opacity-55">
                {t.contact.localTime} · {about.location.utcOffset}
              </p>
            </div>
          </Reveal>

          <Reveal delay={0.34} className="sm:col-span-2 lg:col-span-1">
            <a
              href={about.cvHref}
              target="_blank"
              rel="noopener noreferrer"
              className={`group flex items-center justify-between gap-6 rounded-2xl bg-[var(--card-ink)] p-6 text-[var(--card)] transition-[filter] duration-200 hover:brightness-105 ${focusRing}`}
            >
              <span>
                <span className="block font-display text-2xl">{t.contact.cv}</span>
                <span className="mt-1 block text-sm opacity-60">{about.cvDetail}</span>
              </span>
              <span
                aria-hidden
                className="grid size-11 shrink-0 place-items-center rounded-full bg-[var(--card)] text-lg text-[var(--card-ink)] transition-transform duration-200 ease-[var(--ease-out)] fine:group-hover:-translate-y-0.5 fine:group-hover:translate-x-0.5"
              >
                ↗
              </span>
            </a>
          </Reveal>
        </div>
      </div>

      <p className="mt-10 text-center text-xs text-amber-900/50">
        © {new Date().getFullYear()} {about.name}
      </p>
    </section>
  );
}
