/**
 * O dia da dieta numa barra só: quanto a pessoa gasta, a meta e a parte de cada refeição. Números da tabela de alimentos
 * e do perfil, nunca do texto do modelo. Funções puras, usadas por web e app.
 */
import type { Goals } from "../types";
import { mealWord } from "./diary-day";
import { SLOT_CATEGORY, type DietPlanV2 } from "./diet-plan";
import { foodArt, type FoodArt } from "./food-art";
import { fmtNumber } from "./format";
import { macroEstimate, resolvePlanned } from "./taco-match";

export interface EnergyPart {
  /** Posição da refeição no plano. */
  index: number;
  category: string;
  calories: number;
  protein: number;
  art: FoodArt | null;
}
export interface PlanEnergy {
  parts: EnergyPart[];
  total: number;
  goal: number;
  /** Gasto estimado; null sem estimativa ou quando a meta é igual ou maior. */
  spent: number | null;
  /** O fim da barra: o maior entre gasto, meta e soma das refeições. */
  scale: number;
}

/** null sem meta ou quando alguma refeição não tem conta confiável: uma barra incompleta enganaria. */
export function planEnergy(
  plan: DietPlanV2,
  goals: Pick<Goals, "calories" | "expenditure">,
  allergyDetails = "",
): PlanEnergy | null {
  if (goals.calories === null) return null;
  const parts = plan.refeicoes.map((meal, index): EnergyPart | null => {
    const resolved = resolvePlanned(meal.itens, { allergyDetails });
    const { kcal, protein } = macroEstimate(resolved);
    if (!kcal) return null;
    const art = resolved.flatMap(({ food, status }) => (food && status === "ok" ? (foodArt(food) ?? []) : []))[0] ?? null;
    return { index, category: SLOT_CATEGORY[meal.slot], calories: Math.round(kcal), protein: protein ?? 0, art };
  });
  if (!parts.length || parts.some((part) => part === null)) return null;
  const known = parts as EnergyPart[];
  const total = known.reduce((sum, part) => sum + part.calories, 0);
  const spent = goals.expenditure !== null && goals.expenditure > goals.calories ? goals.expenditure : null;
  return { parts: known, total, goal: goals.calories, spent, scale: Math.max(spent ?? 0, goals.calories, total) };
}

/** A refeição tocada, embaixo do número: "almoço, 38 g de proteína". */
export const partLine = (part: EnergyPart): string => `${mealWord(part.category)}, ${fmtNumber(part.protein)} g de proteína`;
export const partLabel = (part: EnergyPart): string =>
  `${part.category}: ${fmtNumber(part.calories)} kcal, ${fmtNumber(part.protein)} g de proteína`;
