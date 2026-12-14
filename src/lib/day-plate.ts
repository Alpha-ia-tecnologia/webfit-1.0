/**
 * O miolo do prato do Hoje, que troca entre calorias e macros, o anel da porção e a geometria do prato desenhado na
 * abertura (o copo cobre um pedaço da borda). Só conta, sem DOM: a web e o app desenham a partir daqui.
 */
import type { AppState, MealItem } from "../types";
import { energyRing } from "./day";
import { fmtNumber } from "./format";
import { MAX_ITEM_GRAMS, mealEntry } from "./meals";

/* ---------- geometria, num quadro de 312 × 312 ---------- */

export const DAY_PLATE = {
  size: 312,
  center: 156,
  ringRadius: 86,
  ringWidth: 8,
  /** Os alimentos ficam nesta distância do centro. */
  foodRadius: 124,
  /** Lado do desenho e do alvo do toque. */
  foodSize: 46,
  hitSize: 52,
  /** O copo, no mesmo quadro: centro e raio. */
  cup: { x: 306, y: 270, radius: 58 },
} as const;

/** Trechos livres da borda, em graus a partir do alto: antes e depois do copo. */
const BEFORE_CUP = { from: 17, to: 108 };
const AFTER_CUP = { from: 147, to: 343 };
/** Distância entre alimentos vizinhos e entre uma refeição e a seguinte. */
const FOOD_GAP = 24;
const MEAL_GAP = 34;

const groupWidth = (counts: readonly number[]) =>
  counts.reduce((sum, count) => sum + (count - 1) * FOOD_GAP, 0) + Math.max(0, counts.length - 1) * MEAL_GAP;

function spread(counts: readonly number[], arc: { from: number; to: number }): number[][] {
  const room = arc.to - arc.from;
  const width = groupWidth(counts);
  const scale = width > room ? room / width : 1;
  const slack = (room - width * scale) / (counts.length + 1);
  let at = arc.from + slack;
  return counts.map((count) => {
    const angles = Array.from({ length: count }, (_, i) => at + i * FOOD_GAP * scale);
    at += (count - 1) * FOOD_GAP * scale + MEAL_GAP * scale + slack;
    return angles;
  });
}

/**
 * Ângulo de cada alimento, o dia girando no sentido do relógio a partir do alto, sem passar embaixo do copo. As
 * refeições se dividem entre os dois trechos livres do jeito que deixa mais espaço entre elas.
 */
export function plateAngles(counts: readonly number[]): number[][] {
  if (!counts.length) return [];
  const tight = (counts_: readonly number[], arc: { from: number; to: number }) => groupWidth(counts_) / (arc.to - arc.from);
  let split = 0;
  let best = Infinity;
  for (let k = 0; k <= counts.length; k++) {
    const load = Math.max(tight(counts.slice(0, k), BEFORE_CUP), tight(counts.slice(k), AFTER_CUP));
    if (load < best) {
      best = load;
      split = k;
    }
  }
  return [...spread(counts.slice(0, split), BEFORE_CUP), ...spread(counts.slice(split), AFTER_CUP)];
}

/** Ponto da borda nesse ângulo, no quadro do prato. */
export function platePoint(degrees: number): { x: number; y: number } {
  const angle = (degrees * Math.PI) / 180;
  return {
    x: DAY_PLATE.center + DAY_PLATE.foodRadius * Math.sin(angle),
    y: DAY_PLATE.center - DAY_PLATE.foodRadius * Math.cos(angle),
  };
}

/* ---------- o miolo ---------- */

export type PlateMetric = "calories" | "meals" | "protein" | "carbs" | "fat";
type Macro = "protein" | "carbs" | "fat";
const MACRO_NAME: Record<Macro, string> = { protein: "proteína", carbs: "carboidrato", fat: "gordura" };

/** Com as calorias ocultas, a contagem de refeições toma o lugar delas. */
export const plateMetrics = (hideCalories: boolean): readonly PlateMetric[] =>
  [hideCalories ? "meals" : "calories", "protein", "carbs", "fat"];
export const nextMetric = (metrics: readonly PlateMetric[], metric: PlateMetric): PlateMetric =>
  metrics[(metrics.indexOf(metric) + 1) % metrics.length]!;

export interface PlateReadout {
  /** "faltam", em cima do número; null quando o número é o que já foi comido. */
  lead: string | null;
  number: number | null;
  /** No lugar do número, quando a meta do dia foi alcançada. */
  word: string | null;
  caption: readonly string[];
  /** Quanto do anel está pintado (0 a 100); null: sem anel. */
  percent: number | null;
  spoken: string;
}

type Amounts = Record<Macro, number> & { calories: number };
type PlateGoals = Record<Macro | "calories", number | null>;

/**
 * O que o miolo diz do assunto escolhido: hoje, quanto falta e de quanto; num dia que passou, quanto foi. Passar da
 * meta nunca vira cobrança: some o "faltam" e fica o número do dia.
 */
export function plateReadout({
  metric,
  totals,
  goals,
  meals,
  isToday,
}: {
  metric: PlateMetric;
  totals: Amounts;
  goals: PlateGoals;
  meals: { done: number; total: number };
  isToday: boolean;
}): PlateReadout {
  if (metric === "meals") {
    const unit = meals.done === 1 ? "refeição" : "refeições";
    const total = Math.max(meals.total, meals.done);
    return {
      lead: null,
      number: meals.done,
      word: null,
      caption: [unit, `de ${total}`],
      percent: total ? Math.round((meals.done / total) * 100) : null,
      spoken: `${meals.done} ${unit} de ${total}`,
    };
  }
  const unit = metric === "calories" ? "kcal" : `g de ${MACRO_NAME[metric]}`;
  const value = Math.round(totals[metric]);
  const ring = energyRing(value, goals[metric]);
  if (!ring)
    return {
      lead: null,
      number: value,
      word: null,
      caption: [metric === "calories" ? "kcal" : unit],
      percent: null,
      spoken: `${fmtNumber(value)} ${unit}, sem meta definida`,
    };
  const of = `de ${fmtNumber(goals[metric]!)}`;
  const spoken = `${fmtNumber(value)} ${unit} ${of}, ${ring.percent}% da meta`;
  if (isToday && ring.reached && metric === "calories")
    return { lead: null, number: null, word: "Meta do dia", caption: ["alcançada"], percent: 100, spoken };
  if (!isToday || ring.reached)
    return { lead: null, number: value, word: null, caption: [unit, of], percent: ring.percent, spoken };
  return { lead: "faltam", number: ring.remaining, word: null, caption: [unit, of], percent: ring.percent, spoken };
}

/* ---------- a porção ---------- */

/** O anel da porção: alcança o dobro do que está no prato, com passos maiores nas porções grandes. */
export function portionDial(grams: number): { min: number; max: number; step: number } {
  const max = Math.min(MAX_ITEM_GRAMS, Math.max(60, Math.ceil((grams * 2) / 20) * 20));
  const step = max <= 100 ? 1 : max <= 500 ? 5 : 10;
  return { min: step, max, step };
}

/** O registro com outra lista de alimentos, com totais e descrição refeitos; sem alimentos, o registro sai. */
export function withMealItems(state: AppState, entryId: string, items: MealItem[], now: string): AppState {
  const entry = state.diary.find((e) => e.id === entryId);
  if (!entry) throw new Error("Esta refeição mudou em outra aba. Abra de novo.");
  if (!items.length) return { ...state, diary: state.diary.filter((e) => e.id !== entryId) };
  const built = mealEntry({
    id: entry.id,
    userId: entry.userId,
    date: entry.date,
    time: entry.time,
    category: entry.categoryTag ?? entry.title,
    items,
    now,
    today: entry.date,
  });
  if (!built.success) throw new Error("Confira a porção e tente de novo.");
  const { calories, macros, description } = built.entry;
  const next = { ...entry, items, calories, macros, description, updatedAt: now };
  return { ...state, diary: state.diary.map((e) => (e.id === entryId ? next : e)) };
}
