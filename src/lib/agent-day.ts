/**
 * Os desenhos do agente, só com os registros locais: os anéis do dia no cabeçalho e a semana em sete barras que se
 * tocam. Sem DOM: a web e o app desenham a partir daqui.
 */
import type { AppState, Profile } from "../types";
import { weekRange } from "./block-charts";
import { shiftDate } from "./dates";
import { isCalmOn } from "./day";
import { dailyTargets, totalsFor } from "./domain";
import {
  STAGE,
  stageAverage,
  stageMetrics,
  stageReadout,
  stageScale,
  stageSlots,
  stageValues,
  type StageMetric,
  type StageReadout,
} from "./evolution-stage";
import { fmtNumber } from "./format";
import type { PhosphorName } from "../design/phosphor";

/** Perfil calmo não recebe calorias nem proteína do agente: as refeições contam no lugar delas. */
const countsMeals = (profile: Profile, date: string) => profile.hideCalories || isCalmOn(profile, date);

/* ---------- os anéis do dia ---------- */

export type RingMetric = "calories" | "meals" | "water" | "protein";
export interface DayRing {
  metric: RingMetric;
  icon: PhosphorName;
  /** Quanto do anel está pintado (0 a 100); null: sem meta, só a trilha. */
  percent: number | null;
  /** "Água: 1,75 de 2,5 L": o aviso do toque e o nome para o leitor de tela. */
  label: string;
}

const percentOf = (value: number, goal: number | null) =>
  goal && goal > 0 ? Math.min(100, Math.round((value / goal) * 100)) : null;

/** Como o dia vai, nos anéis do cabeçalho: energia (ou refeições), água e proteína. */
export function dayRings(state: AppState, today: string): DayRing[] {
  const profile = state.profile;
  if (!profile) return [];
  const totals = totalsFor(state.diary, today);
  const goals = dailyTargets(state, today);
  const ring = (metric: RingMetric, value: number, goal: number | null, label: string): DayRing => ({
    metric,
    icon: STAGE[metric].icon,
    percent: percentOf(value, goal),
    label,
  });
  const of = (goal: number | null, text: (n: number) => string) => (goal ? ` de ${text(goal)}` : "");
  const meals = Math.max(profile.mealsPerDay, totals.meals);
  const liters = (ml: number) => fmtNumber(ml / 1000, 2);
  // Com restrição de líquidos a quantidade é do profissional: o app não mostra meta.
  const water = profile.fluidRestriction === "sim" ? null : goals.water;
  const energy = countsMeals(profile, today)
    ? ring("meals", totals.meals, meals, `Refeições: ${fmtNumber(totals.meals)} de ${fmtNumber(meals)}`)
    : ring(
        "calories",
        totals.calories,
        goals.calories,
        `Calorias: ${fmtNumber(Math.round(totals.calories))}${of(goals.calories, fmtNumber)} kcal`,
      );
  const rings = [energy, ring("water", totals.water, water, `Água: ${liters(totals.water)}${of(water, liters)} L`)];
  if (!isCalmOn(profile, today))
    rings.push(
      ring(
        "protein",
        totals.protein,
        goals.protein,
        `Proteína: ${fmtNumber(Math.round(totals.protein))}${of(goals.protein, fmtNumber)} g`,
      ),
    );
  return rings;
}

/* ---------- a semana ---------- */

export type WeekMetric = Exclude<StageMetric, "weight">;
const WEEK_DAYS = 7;

/** Os assuntos da semana que têm registro; sem nenhum, fica o primeiro (refeições ou calorias). */
export function weekMetrics(state: AppState, endDate: string): WeekMetric[] {
  const profile = state.profile;
  if (!profile) return [];
  const start = shiftDate(endDate, -(WEEK_DAYS - 1));
  const metrics = stageMetrics(profile, endDate)
    .filter((metric): metric is WeekMetric => metric !== "weight")
    .map((metric) => (metric === "calories" && countsMeals(profile, endDate) ? "meals" : metric));
  const recorded = metrics.filter((metric) =>
    [...stageValues(state, metric).keys()].some((date) => date >= start && date <= endDate),
  );
  return recorded.length ? recorded : metrics.slice(0, 1);
}

const MENTIONS: readonly [RegExp, WeekMetric][] = [
  [/[áa]gua|hidrat/i, "water"],
  [/prote[íi]na/i, "protein"],
  [/sono|dormi/i, "sleep"],
];
/** A semana abre no assunto que o agente citou ("Só faltou água na quinta"). */
export function weekOpening(said: string, metrics: readonly WeekMetric[]): WeekMetric {
  const found = MENTIONS.find(([pattern, metric]) => pattern.test(said) && metrics.includes(metric));
  return found?.[1] ?? metrics[0]!;
}

export interface WeekBar {
  date: string;
  /** Altura da barra (0 a 100); 0 sem registro. */
  percent: number;
  readout: StageReadout;
}
export interface WeekView {
  /** "17 a 23 de setembro". */
  range: string;
  bars: WeekBar[];
  /** Média dos dias com registro; null numa semana em branco. */
  average: StageReadout | null;
}

/** Os 7 dias que terminam em `endDate` (a data da mensagem, não hoje), num assunto só. */
export function weekView(state: AppState, metric: WeekMetric, endDate: string, today: string): WeekView {
  const slots = stageSlots(stageValues(state, metric), "7d", endDate);
  const readoutOf = (slot: (typeof slots)[number]) => stageReadout({ state, metric, slot, today });
  const { goal, band } = stageScale(state, metric, endDate, today);
  const tallest = Math.max(0, ...slots.map((slot) => slot.value ?? 0));
  const full = goal ?? band?.max ?? (metric === "meals" ? Math.max(state.profile?.mealsPerDay ?? 0, tallest) : tallest);
  const average = stageAverage(slots);
  const start = slots[0]!.from;
  return {
    range: weekRange(start, endDate),
    bars: slots.map((slot) => ({
      date: slot.to,
      percent: slot.value === null || !full ? 0 : Math.max(4, Math.min(100, Math.round((slot.value / full) * 100))),
      readout: readoutOf(slot),
    })),
    average: average === null ? null : { ...readoutOf({ from: start, to: endDate, value: average }), when: "em média" },
  };
}
