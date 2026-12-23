import { useDictionary } from "@/components/LocaleProvider";

/** Etiqueta para proyectos que todavía no están listos. */
export default function UpcomingBadge() {
  const t = useDictionary();
  return (
    <span className="rounded-full border border-dashed border-amber-900/30 px-2 py-0.5 text-[0.65rem] tracking-[0.12em] text-amber-900/70">
      {t.projects.upcoming}
    </span>
  );
}
