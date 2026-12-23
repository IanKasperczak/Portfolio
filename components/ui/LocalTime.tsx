"use client";

import { useEffect, useState } from "react";

/**
 * Hora actual en `timeZone`, actualizada cada minuto. En el servidor (y hasta
 * que hidrata) muestra "--:--": la hora del servidor no es la del visitante y
 * React avisaría que el HTML no coincide.
 */
export default function LocalTime({ timeZone }: { timeZone: string }) {
  const [time, setTime] = useState<string | null>(null);

  useEffect(() => {
    const format = new Intl.DateTimeFormat("es-AR", { timeZone, hour: "2-digit", minute: "2-digit", hour12: false });
    const update = () => setTime(format.format(new Date()));
    update();
    // Se sincroniza con el cambio de minuto, no cada 60 s desde que cargó.
    let interval = 0;
    const timeout = window.setTimeout(() => {
      update();
      interval = window.setInterval(update, 60_000);
    }, 60_000 - (Date.now() % 60_000));
    return () => {
      window.clearTimeout(timeout);
      window.clearInterval(interval);
    };
  }, [timeZone]);

  return <time suppressHydrationWarning>{time ?? "--:--"}</time>;
}
