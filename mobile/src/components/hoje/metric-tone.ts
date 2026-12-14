import type { PlateMetric } from "@shared/lib/day-plate";
import { useTheme } from "@/theme/theme";
import { themeMacroColor } from "@/theme/tokens";

/** A cor de cada assunto do prato: tomate para as calorias e as refeições; cada macro, a do alimento que o representa. */
export function useMetricTone(): (metric: PlateMetric) => string {
  const { scheme, colors } = useTheme();
  const macro = themeMacroColor(scheme);
  return (metric) => (metric === "calories" || metric === "meals" ? colors.tomato : macro[metric]);
}
