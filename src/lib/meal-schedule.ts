/**
 * Refeições do dia com horário: café da manhã, almoço e jantar sempre; o lanche da manhã e o da
 * tarde só quando a pessoa liga cada um. Módulo folha, usado por Hoje, Diário, lembretes e anamnese.
 */
export interface MealTimes {
  breakfastTime: string;
  lunchTime: string;
  dinnerTime: string;
  /** Vazio: a pessoa não faz (ou não ligou) este lanche. */
  morningSnackTime?: string;
  afternoonSnackTime?: string;
}

export const MORNING_SNACK = "Lanche da manhã";
export const AFTERNOON_SNACK = "Lanche da tarde";
/** Tipo dos registros feitos antes de separar manhã e tarde: continua valendo, sem adivinhar o período. */
export const GENERIC_SNACK = "Lanche";

export interface ScheduledMeal {
  category: string;
  time: string;
  isSnack: boolean;
}

/** As refeições que a pessoa faz, na ordem do dia. */
export function mealSchedule(times: MealTimes): ScheduledMeal[] {
  return [
    { category: "Café da manhã", time: times.breakfastTime, isSnack: false },
    { category: MORNING_SNACK, time: times.morningSnackTime ?? "", isSnack: true },
    { category: "Almoço", time: times.lunchTime, isSnack: false },
    { category: AFTERNOON_SNACK, time: times.afternoonSnackTime ?? "", isSnack: true },
    { category: "Jantar", time: times.dinnerTime, isSnack: false },
  ].filter((meal) => !meal.isSnack || meal.time !== "");
}

const isPeriodSnack = (category: string) => category === MORNING_SNACK || category === AFTERNOON_SNACK;

/**
 * Qual registro cumpre cada refeição planejada (posição em `logged`, ou null). Cada registro vale
 * uma vez e casa primeiro com o próprio tipo; um "Lanche" antigo cumpre o primeiro lanche em aberto.
 */
export function matchMeals(planned: readonly string[], logged: readonly string[]): (number | null)[] {
  const used = new Set<number>();
  const take = (category: string) => {
    const index = logged.findIndex((c, i) => c === category && !used.has(i));
    if (index < 0) return null;
    used.add(index);
    return index;
  };
  const exact = planned.map(take);
  return exact.map((index, i) => index ?? (isPeriodSnack(planned[i]!) ? take(GENERIC_SNACK) : null));
}
