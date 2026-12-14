/**
 * Porções da dieta na medida da meta. O agente escolhe os alimentos; as gramas saem daqui, pela tabela
 * (TACO e complementos da TBCA), até o dia somar perto da meta de calorias e de proteína do app (que já
 * considera gasto, objetivo, IMC e caneta). Funções puras, sem IA, usadas no servidor e nos dois apps.
 */
import type { FoodItem } from "../types";
import { foodCategoryOf } from "./food-categories";
import { describePortion, measuresFor, qtyFor, type HouseholdMeasure } from "./household-measures";
import type { DietItem, DietPlanV2 } from "./diet-plan";
import { KCAL_PER_G } from "./goal-rules";
import { MAX_ITEM_GRAMS } from "./meals";
import { matchTaco, resolvePlanned, TACO_COVERAGE, type ResolvedItem } from "./taco-match";

export interface PortionTargets {
  calories: number;
  protein: number;
}
export interface PlanTotals {
  calories: number;
  protein: number;
}

export const FIT_RULES = {
  /** Diferença que não mexe em nada: o plano já está na meta. */
  tolerance: 0.04,
  /** Quanto cada grupo pode encolher ou crescer sobre a porção sugerida pelo agente. */
  protein: { min: 0.6, max: 2 },
  energy: { min: 0.4, max: 2.5 },
  /** Carnes, peixes, ovos e laticínios magros: 28% ou mais das calorias vêm da proteína. */
  proteinShare: 0.28,
  /** Arroz, pães, raízes, feijões e afins; abaixo disso (folhas, legumes) a porção não muda. */
  energyMinKcal: 45,
  /** Azeite, manteiga e castanhas: porção pequena e fixa. */
  energyMaxKcal: 550,
  /** Porção máxima de um item do grupo da proteína e do grupo da energia. */
  maxGrams: { protein: 250, energy: 300 },
  /** Ovos: três no máximo por refeição, sempre inteiros. */
  maxEggGrams: 150,
  /** Alimento fora da tabela entra na conta como comida mista, para o dia não ficar acima da meta. */
  unknown: { calories: 1, protein: 0.03 },
  gramsStep: 10,
  rounds: 12,
} as const;

type Group = "protein" | "energy" | "fixed";

function groupOf(food: FoodItem): Group {
  const { caloriesPer100g: calories, proteinPer100g: protein } = food;
  if (calories <= 0) return "fixed";
  const key = foodCategoryOf(food).key;
  if (key === "gorduras" || key === "doces" || key === "bebidas" || key === "frutas") return "fixed";
  if ((protein * KCAL_PER_G.protein) / calories >= FIT_RULES.proteinShare && protein >= 3)
    return "protein";
  return calories >= FIT_RULES.energyMinKcal && calories <= FIT_RULES.energyMaxKcal ? "energy" : "fixed";
}

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

const isEgg = (food: FoodItem) => foodCategoryOf(food).key === "ovos";
/** Passo da medida: ovo só inteiro; as demais, o passo da tabela (½ filé, 1 colher). */
const stepOf = (food: FoodItem, measure: HouseholdMeasure) => (isEgg(food) ? 1 : measure.step);

/** Gramas que cabem numa medida que dá para servir: "4 colheres de sopa", "1½ filé" ou dezenas de gramas. */
export function servablePortion(food: FoodItem, grams: number): { gramas: number; medidaCaseira: string } {
  const measure = measuresFor(food)[0] ?? null;
  if (!measure) {
    const step = FIT_RULES.gramsStep;
    return { gramas: clamp(Math.round(grams / step) * step, step, MAX_ITEM_GRAMS), medidaCaseira: "" };
  }
  const unit = stepOf(food, measure);
  const qty = Math.max(unit, Math.round(qtyFor(grams, measure) / unit) * unit);
  return { gramas: Math.round(qty * measure.grams), medidaCaseira: describePortion(qty, measure) };
}

/** Um passo a mais ou a menos na medida do alimento. */
function nudge(food: FoodItem, grams: number, direction: 1 | -1): number {
  const measure = measuresFor(food)[0] ?? null;
  const step = measure ? stepOf(food, measure) * measure.grams : FIT_RULES.gramsStep;
  return grams + direction * step;
}

interface Row {
  entry: ResolvedItem;
  food: FoodItem | null;
  group: Group;
  base: number;
  grams: number;
}

const rowKcal = (row: Row, grams = row.grams) =>
  row.food ? (row.food.caloriesPer100g * grams) / 100 : grams * FIT_RULES.unknown.calories;
const rowProtein = (row: Row, grams = row.grams) =>
  row.food ? (row.food.proteinPer100g * grams) / 100 : grams * FIT_RULES.unknown.protein;

function rowOf(entry: ResolvedItem): Row {
  const grams = entry.item.gramas ?? 0;
  const food = entry.status === "ok" ? entry.food : null;
  return { entry, food, group: food && grams > 0 ? groupOf(food) : "fixed", base: grams, grams };
}

const totalsOf = (rows: readonly Row[]): PlanTotals => ({
  calories: rows.reduce((sum, row) => sum + rowKcal(row), 0),
  protein: rows.reduce((sum, row) => sum + rowProtein(row), 0),
});

const limitsOf = (row: Row) => {
  const group = row.group as "protein" | "energy";
  const rule = FIT_RULES[group];
  const most = row.food && isEgg(row.food) ? FIT_RULES.maxEggGrams : FIT_RULES.maxGrams[group];
  return {
    min: row.base * rule.min,
    max: Math.max(row.base, Math.min(row.base * rule.max, most)),
  };
};

/**
 * Multiplicador do grupo que fecha a falta, com cada item preso aos próprios limites: o que um ovo não
 * pode crescer, o frango cresce. A soma só aumenta com o multiplicador, então basta uma busca binária.
 */
function scaleGroup(
  rows: readonly Row[],
  group: "protein" | "energy",
  missing: number,
  valueOf: (row: Row, grams: number) => number,
): void {
  const members = rows.filter((row) => row.group === group);
  const gramsAt = (row: Row, factor: number) => {
    const { min, max } = limitsOf(row);
    return clamp(row.base * factor, min, max);
  };
  let low: number = FIT_RULES[group].min;
  let high: number = FIT_RULES[group].max;
  for (let step = 0; step < FIT_RULES.rounds; step++) {
    const middle = (low + high) / 2;
    const sum = members.reduce((total, row) => total + valueOf(row, gramsAt(row, middle)), 0);
    if (sum < missing) low = middle;
    else high = middle;
  }
  for (const row of members) row.grams = gramsAt(row, (low + high) / 2);
}

const isNear = (value: number, target: number) =>
  Math.abs(value - target) <= target * FIT_RULES.tolerance;

/** Depois de arredondar para medidas inteiras, anda um passo de cada vez no grupo até a falta parar de cair. */
function settle(
  rows: readonly Row[],
  group: "protein" | "energy",
  gapOf: () => number,
  valueOf: (row: Row, grams: number) => number,
): void {
  const members = rows.filter((row) => row.group === group && row.food);
  for (let round = 0; round < FIT_RULES.rounds; round++) {
    const gap = gapOf();
    const best = members
      .map((row) => {
        const grams = nudge(row.food!, row.grams, gap > 0 ? 1 : -1);
        const { min, max } = limitsOf(row);
        const left = Math.abs(gap - (valueOf(row, grams) - valueOf(row, row.grams)));
        return { row, grams, left, isAllowed: grams > 0 && grams >= min && grams <= max };
      })
      .filter((option) => option.isAllowed && option.left < Math.abs(gap))
      .sort((a, b) => a.left - b.left)[0];
    if (!best) return;
    best.row.grams = best.grams;
  }
}

/** Cada porção nas gramas novas; a que não mudou fica com a medida escrita pelo agente. */
function withPortions(plan: DietPlanV2, rows: readonly Row[]): DietPlanV2 {
  let index = 0;
  return {
    ...plan,
    refeicoes: plan.refeicoes.map((meal) => ({
      ...meal,
      itens: meal.itens.map((item): DietItem => {
        const row = rows[index++];
        if (!row?.food || row.group === "fixed" || row.grams === row.base) return item;
        return { ...item, ...servablePortion(row.food, row.grams) };
      }),
    })),
  };
}

/**
 * Plano com as porções na meta do dia: primeiro a proteína (carnes, ovos, laticínios), depois a energia
 * (arroz, pães, raízes, feijões). Frutas, verduras, gorduras e bebidas ficam como o agente sugeriu. Sem
 * gramas, com poucos alimentos na tabela ou já perto da meta, devolve o mesmo plano.
 */
export function fitPortions(
  plan: DietPlanV2,
  targets: PortionTargets | null,
  allergyDetails = "",
): DietPlanV2 {
  if (!targets || targets.calories <= 0 || targets.protein <= 0) return plan;
  const rows = resolvePlanned(plan.refeicoes.flatMap((meal) => meal.itens), { allergyDetails }).map(rowOf);
  const known = rows.filter((row) => row.food && row.base > 0).length;
  if (!rows.length || known / rows.length < TACO_COVERAGE) return plan;
  const before = totalsOf(rows);
  if (isNear(before.calories, targets.calories) && before.protein >= targets.protein * (1 - FIT_RULES.tolerance))
    return plan;
  for (let round = 0; round < FIT_RULES.rounds; round++) {
    const others = totalsOf(rows.filter((row) => row.group !== "protein")).protein;
    scaleGroup(rows, "protein", targets.protein - others, rowProtein);
    const rest = totalsOf(rows.filter((row) => row.group !== "energy")).calories;
    scaleGroup(rows, "energy", targets.calories - rest, rowKcal);
  }
  for (const row of rows)
    if (row.food && row.group !== "fixed") row.grams = servablePortion(row.food, row.grams).gramas;
  settle(rows, "protein", () => targets.protein - totalsOf(rows).protein, rowProtein);
  settle(rows, "energy", () => targets.calories - totalsOf(rows).calories, rowKcal);
  return withPortions(plan, rows);
}

/** Soma do dia pela tabela; null sem gramas ou com poucos alimentos reconhecidos. */
export function planTotals(plan: DietPlanV2, allergyDetails = ""): PlanTotals | null {
  const rows = resolvePlanned(plan.refeicoes.flatMap((meal) => meal.itens), { allergyDetails }).map(rowOf);
  const known = rows.filter((row) => row.food && row.base > 0).length;
  if (!rows.length || known / rows.length < TACO_COVERAGE) return null;
  const totals = totalsOf(rows);
  return { calories: Math.round(totals.calories), protein: Math.round(totals.protein) };
}

/**
 * Porção da troca do dia que vale o mesmo que o item original: a mesma proteína entre carnes, ovos e
 * laticínios; as mesmas calorias nos demais. null quando falta a gramagem ou um dos dois na tabela.
 */
export function equivalentPortion(
  item: Pick<DietItem, "alimento" | "gramas">,
  pick: string,
): { gramas: number; medidaCaseira: string } | null {
  const from = matchTaco(item.alimento);
  const to = matchTaco(pick);
  if (!item.gramas || !from || !to || from.caloriesPer100g <= 0 || to.caloriesPer100g <= 0) return null;
  const isProtein = groupOf(from) === "protein" && groupOf(to) === "protein";
  const ratio = isProtein ? from.proteinPer100g / to.proteinPer100g : from.caloriesPer100g / to.caloriesPer100g;
  // Trocas muito diferentes (folha por pão) não são equivalentes: fica a porção de costume.
  if (!Number.isFinite(ratio) || ratio < 0.25 || ratio > 4) return null;
  const most = isEgg(to) ? FIT_RULES.maxEggGrams : FIT_RULES.maxGrams[isProtein ? "protein" : "energy"];
  return servablePortion(to, clamp(item.gramas * ratio, 5, most));
}
