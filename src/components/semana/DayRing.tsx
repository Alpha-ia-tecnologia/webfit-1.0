import { arcPath, thirdArcs } from "../../lib/charts";
import type { ConsistencyDay } from "../../lib/consistency";

const RING_CENTER = 18;
const RING_RADIUS = 15.5;
/** Mesma ordem e folga do anel da semana (Hoje/Diário): água, refeição, combinado. */
const PRESENCE = ["water", "meal", "habit"] as const;
const ARCS = thirdArcs(14).map((arc) => arcPath(RING_CENTER, RING_CENTER, RING_RADIUS, arc.start, arc.sweep));

/** Anel de presença do dia (água, refeição, combinado) nos slides de "Sua semana". */
export function DayRing({ day }: { day: ConsistencyDay }) {
  return (
    <svg viewBox="0 0 36 36" aria-hidden="true" focusable="false">
      {PRESENCE.map((key, i) => (
        <path key={key} className={`consist-arc is-${key} ${day[key] ? "on" : ""}`} d={ARCS[i]} />
      ))}
    </svg>
  );
}
