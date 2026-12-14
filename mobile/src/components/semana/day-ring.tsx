import Svg, { Path } from "react-native-svg";
import { arcPath, thirdArcs } from "@shared/lib/charts";
import type { ConsistencyDay } from "@shared/lib/consistency";
import { useThemeColors } from "@/theme/theme";

/** Anel do dia: 32 pt, raio 13,5 e traço 2,8. */
const RING = 32;
const RING_RADIUS = 13.5;
const RING_STROKE = 2.8;
/** Água, refeição e combinado, na mesma ordem da faixa da semana do Hoje. */
const ARCS = thirdArcs(14).map((arc, i) => ({ ...arc, key: (["water", "meal", "habit"] as const)[i]! }));

/** Anel de presença do dia (água, refeição, combinado) na capa de "Sua semana"; ausência é só o trilho neutro. */
export function DayRing({ day }: { day: ConsistencyDay }) {
  const colors = useThemeColors();
  const on = { water: colors.waterDeep, meal: colors.tomato, habit: colors.text };
  const center = RING / 2;
  return (
    <Svg width={RING} height={RING} viewBox={`0 0 ${RING} ${RING}`}>
      {ARCS.map((arc) => (
        <Path
          key={arc.key}
          d={arcPath(center, center, RING_RADIUS, arc.start, arc.sweep)}
          fill="none"
          stroke={day[arc.key] ? on[arc.key] : colors.borderSoft}
          strokeWidth={RING_STROKE}
          strokeLinecap="round"
        />
      ))}
    </Svg>
  );
}
