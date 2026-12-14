import type { AppState } from "../types";
import { shiftDate } from "./domain";
import { weightTrend, type TrendPoint } from "./evolution";
import { bodyNumbers } from "./space";

/**
 * Dados do gráfico de peso que o agente pode pedir no chat (as barras da semana saem de agent-day.ts). O modelo só
 * escolhe a métrica; os valores saem dos registros locais da pessoa, com as mesmas regras da Evolução.
 */

/** Oito semanas contando hoje. */
const WEIGHT_WINDOW_DAYS = 56;

export interface WeightBlock {
  points: TrendPoint[];
  start: string;
  end: string;
  hasData: boolean;
}

/**
 * O peso das últimas 8 semanas; null quando os números do corpo não estão completos (perfil calmo, inclusive menor de
 * idade, ou "Ocultar números do corpo").
 */
export function weightBlock(state: AppState, today: string): WeightBlock | null {
  if (!state.profile || bodyNumbers(state.profile, today) !== "full") return null;
  // A tendência corre sobre todas as pesagens (como na Evolução); a tela recorta a janela.
  const points = weightTrend(state.measurements);
  const start = shiftDate(today, -(WEIGHT_WINDOW_DAYS - 1));
  return { points, start, end: today, hasData: points.some((p) => p.date >= start) };
}

const monthName = (date: string) =>
  new Date(`${date}T12:00:00`).toLocaleDateString("pt-BR", { month: "long" });
const dayOf = (date: string) => Number(date.slice(8, 10));

/** "17 a 23 de setembro"; entre meses, "28 de agosto a 3 de setembro". */
export function weekRange(start: string, end: string): string {
  const endText = `${dayOf(end)} de ${monthName(end)}`;
  return start.slice(0, 7) === end.slice(0, 7)
    ? `${dayOf(start)} a ${endText}`
    : `${dayOf(start)} de ${monthName(start)} a ${endText}`;
}
