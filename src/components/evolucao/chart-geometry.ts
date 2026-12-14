import { WEEKDAYS_SHORT } from "../../lib/today";

/**
 * Rótulos do eixo dos dias: nome curto do dia da semana em períodos de até
 * sete dias; nos maiores, "dd/mm" a cada sete dias contados a partir do último.
 */
export function dayLabels(dates: readonly string[]): string[] {
  if (dates.length <= 7)
    return dates.map(
      (d) => WEEKDAYS_SHORT[(new Date(`${d}T12:00:00`).getDay() + 6) % 7]!,
    );
  const last = dates.length - 1;
  return dates.map((d, i) =>
    (last - i) % 7 === 0 ? `${d.slice(8, 10)}/${d.slice(5, 7)}` : "",
  );
}
