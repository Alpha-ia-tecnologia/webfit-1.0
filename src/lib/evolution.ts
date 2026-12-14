/**
 * Lógica da tela Evolução, compartilhada pelo web e pelo app (sem DOM):
 * tendência do peso, ritmo, gráfico de peso em pixels reais,
 * barras dos dias e a linha de partida da primeira visita.
 */
import { dayNumber } from "./dates";
import { shiftDate } from "./domain";
import { fmtShortDate } from "./format";
import { planReminders } from "./reminder-plan";
import { isCalmProfile, memberSince } from "./space";
import type { AppState, Measurement } from "../types";

/** Constante de tempo da tendência: cada pesagem puxa a linha sem seguir cada oscilação do dia. */
const TREND_TAU_DAYS = 10;
/** Janela do ritmo semanal. */
const PACE_WINDOW_DAYS = 28;
/** Menor intervalo entre pesagens para calcular ritmo. */
const PACE_MIN_SPAN_DAYS = 7;
/** Folga acima do maior valor das barras. */
const BAR_HEADROOM = 1.1;
const PROTEIN_G_PER_KG = { min: 1.2, max: 1.6 } as const;
const FIRST_DAYS_GOAL = 3;
/** Janela da linha de partida: registros das últimas duas semanas. */
const START_WINDOW_DAYS = 14;

const round1 = (n: number) => Math.round(n * 10) / 10;
const round2 = (n: number) => Math.round(n * 100) / 100;

/** "6 ago": dia e mês curtos, sem ponto de abreviação. */
export function fmtDayMonth(date: string): string {
  const d = new Date(`${date}T12:00:00`);
  return `${d.getDate()} ${d.toLocaleDateString("pt-BR", { month: "short" }).replace(".", "")}`;
}

export interface TrendPoint {
  id: string;
  date: string;
  weight: number;
  /** Peso de tendência (média exponencial ponderada pelo tempo entre pesagens). */
  trend: number;
}

/** Pesagens em ordem de data com a linha de tendência. */
export function weightTrend(
  measurements: readonly Pick<Measurement, "id" | "date" | "weight">[],
): TrendPoint[] {
  const sorted = [...measurements].sort((a, b) => a.date.localeCompare(b.date));
  let previous: TrendPoint | null = null;
  return sorted.map((m) => {
    const trend: number =
      previous === null
        ? m.weight
        : round2(
            previous.trend +
              (1 - Math.exp(-(dayNumber(m.date) - dayNumber(previous.date)) / TREND_TAU_DAYS)) *
                (m.weight - previous.trend),
          );
    previous = { id: m.id, date: m.date, weight: m.weight, trend };
    return previous;
  });
}

/** kg por semana pela regressão da tendência nas últimas 4 semanas; null com pouco histórico. */
export function pacePerWeek(
  points: readonly TrendPoint[],
  today: string,
  windowDays = PACE_WINDOW_DAYS,
): number | null {
  const recent = points.filter((p) => p.date > shiftDate(today, -windowDays));
  if (recent.length < 2) return null;
  const xs = recent.map((p) => dayNumber(p.date));
  if (xs[xs.length - 1]! - xs[0]! < PACE_MIN_SPAN_DAYS) return null;
  const meanX = xs.reduce((a, b) => a + b, 0) / xs.length;
  const meanY = recent.reduce((a, p) => a + p.trend, 0) / recent.length;
  let num = 0;
  let den = 0;
  recent.forEach((p, i) => {
    num += (xs[i]! - meanX) * (p.trend - meanY);
    den += (xs[i]! - meanX) ** 2;
  });
  return den === 0 ? null : round1((num / den) * 7);
}

/** Intervalo sugerido entre pesagens: o mesmo do lembrete "Atualizar medidas". */
export const WEIGH_IN_INTERVAL_DAYS = 7;

export interface NextWeighIn {
  date: string;
  /** "overdue": passou do intervalo e a pesagem é sugerida para hoje. */
  status: "future" | "today" | "overdue";
  label: string;
}

/** "Seg, 29 set" → "seg, 29 set" (no meio da frase). */
const inSentence = (date: string) => {
  const text = fmtShortDate(date);
  return text.charAt(0).toLowerCase() + text.slice(1);
};

/**
 * "Próxima pesagem": pela agenda do lembrete de medidas, quando ativo, ou pela última pesagem
 * mais 7 dias. Atrasada vira "Pesagem sugerida hoje" (sem cobrança). Perfil calmo (sensível ou
 * menor de idade) não recebe.
 */
export function nextWeighIn(
  state: AppState,
  today: string,
  now = new Date(),
): NextWeighIn | null {
  if (!state.profile || isCalmProfile(state.profile, today) || !state.measurements.length) return null;
  const last = state.measurements.reduce((a, m) => (m.date > a ? m.date : a), "");
  const due = shiftDate(last, WEIGH_IN_INTERVAL_DAYS);
  if (due < today) return { date: today, status: "overdue", label: "Pesagem sugerida hoje" };
  if (due === today) return { date: today, status: "today", label: "Próxima pesagem hoje" };
  const reminder = planReminders(state, now).find((r) => r.type === "medicao");
  const date = reminder && reminder.date > today ? reminder.date : due;
  return { date, status: "future", label: `Próxima pesagem: ${inSentence(date)}` };
}

export interface WeightDot extends TrendPoint {
  x: number;
  y: number;
  trendY: number;
}
export interface WeightChartModel {
  plot: { left: number; right: number; top: number; bottom: number };
  dots: WeightDot[];
  trendPath: string;
  targetY: number | null;
  yTicks: { y: number; label: string }[];
  xTicks: { x: number; label: string }[];
}

const CHART_PAD = { left: 10, right: 38, top: 18, bottom: 26 } as const;
const Y_TICK_COUNT = 3;
/** Passos "redondos" do eixo do peso, em kg. */
const NICE_STEPS = [0.5, 1, 2, 5, 10, 20, 50] as const;
const X_TICK_COUNT = 4;
/**
 * Espaço mínimo (px) entre duas datas do eixo: a primeira fica alinhada à esquerda ("6 ago", ~34 px em 12 px) e a
 * segunda centrada; abaixo disso, "6 ago20 ago" se encostam a 320 px. O número de datas cai com a largura.
 */
export const MIN_TICK_SPACING_PX = 56;

/**
 * Gráfico de peso em pixels reais (o web e o app passam a largura medida): pontos das
 * pesagens do período, linha de tendência, linha da meta e rótulos de eixo legíveis.
 */
export function weightChartModel({
  points,
  start,
  end,
  target,
  width,
  height,
  today = end,
}: {
  points: readonly TrendPoint[];
  start: string;
  end: string;
  target: number | null;
  width: number;
  height: number;
  today?: string;
}): WeightChartModel {
  const left = CHART_PAD.left;
  const right = Math.max(CHART_PAD.left + 1, width - CHART_PAD.right);
  const days = Math.max(1, dayNumber(end) - dayNumber(start));
  const x = (date: string) =>
    round1(left + ((dayNumber(date) - dayNumber(start)) / days) * (right - left));
  const plot = {
    left,
    right,
    top: CHART_PAD.top,
    bottom: Math.max(CHART_PAD.top + 1, height - CHART_PAD.bottom),
  };
  const xTickCount = Math.max(
    2,
    Math.min(X_TICK_COUNT, Math.floor((right - left) / MIN_TICK_SPACING_PX) + 1),
  );
  const inRange = points.filter((p) => p.date >= start && p.date <= end);
  const data = inRange.flatMap((p) => [p.weight, p.trend]);
  const values = target === null ? data : [...data, target];
  const rawMin = values.length ? Math.min(...values) : 0;
  const rawMax = values.length ? Math.max(...values) : 1;
  const pad = Math.max(0.5, (rawMax - rawMin) * 0.08);
  const min = rawMin - pad;
  // Três marcas em passos redondos (ex.: 70, 75, 80); a escala cresce para caber a última.
  const step =
    NICE_STEPS.find((s) => s * (Y_TICK_COUNT - 0.5) >= rawMax + pad - min) ??
    NICE_STEPS[NICE_STEPS.length - 1];
  const firstTick = Math.ceil(min / step) * step;
  const tickValues = Array.from({ length: Y_TICK_COUNT }, (_, i) => firstTick + i * step);
  const max = Math.max(rawMax + pad, tickValues[tickValues.length - 1]! + step * 0.25);
  const span = max - min;
  const y = (v: number) => round1(plot.bottom - ((v - min) / span) * (plot.bottom - plot.top));
  const dots = inRange.map((p) => ({ ...p, x: x(p.date), y: y(p.weight), trendY: y(p.trend) }));
  const trendPath = dots.map((d, i) => `${i ? "L" : "M"}${d.x},${d.trendY}`).join(" ");
  const decimals = step < 1 ? 1 : 0;
  const yTicks = tickValues.map((value) => ({
    y: y(value),
    label: value.toLocaleString("pt-BR", {
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
    }),
  }));
  return {
    plot,
    dots,
    trendPath,
    targetY: target === null ? null : y(target),
    yTicks,
    xTicks: Array.from({ length: xTickCount }, (_, i) => {
      const date = shiftDate(start, Math.round((days * i) / (xTickCount - 1)));
      return { x: x(date), label: date === today ? "hoje" : fmtDayMonth(date) };
    }),
  };
}

export interface DayPoint {
  date: string;
  label: string;
  value: number;
  goal: number | null;
}
export interface DayBar extends DayPoint {
  heightPct: number;
  hasRecord: boolean;
  isToday: boolean;
}

/** Barras dos dias em porcentagem da altura (HTML e View), com média dos dias registrados; a meta entra na escala. */
export function dayBars(
  points: readonly DayPoint[],
  today: string,
): { bars: DayBar[]; average: number | null } {
  const top = Math.max(1, ...points.flatMap((p) => [p.value, p.goal ?? 0])) * BAR_HEADROOM;
  const recorded = points.filter((p) => p.value > 0);
  return {
    bars: points.map((p) => ({
      ...p,
      heightPct: round1((p.value / top) * 100),
      hasRecord: p.value > 0,
      isToday: p.date === today,
    })),
    average: recorded.length
      ? Math.round(recorded.reduce((sum, p) => sum + p.value, 0) / recorded.length)
      : null,
  };
}

/** Faixa de referência de proteína (1,2 a 1,6 g por kg), só para perfis não sensíveis. */
export function proteinBand(weight: number): { min: number; max: number } {
  return {
    min: Math.round(weight * PROTEIN_G_PER_KG.min),
    max: Math.round(weight * PROTEIN_G_PER_KG.max),
  };
}

export interface StartItem {
  key: "pesagem" | "refeicoes" | "agua";
  label: string;
  done: number;
  total: number;
}

/** "Sua linha de partida": primeiros registros que dão vida aos gráficos (sem pesagem para perfil calmo). */
export function startChecklist(state: AppState, today: string): StartItem[] {
  const since = shiftDate(today, -(START_WINDOW_DAYS - 1));
  const daysWith = (type: "refeicao" | "agua") =>
    new Set(
      state.diary
        .filter((e) => e.type === type && e.date >= since && e.date <= today)
        .map((e) => e.date),
    ).size;
  const calm = state.profile ? isCalmProfile(state.profile, today) : false;
  const items: StartItem[] = [];
  if (!calm)
    items.push({
      key: "pesagem",
      label: "Registrar a segunda pesagem",
      done: Math.min(2, state.measurements.length),
      total: 2,
    });
  items.push(
    {
      key: "refeicoes",
      label: "Registrar refeições em 3 dias",
      done: Math.min(FIRST_DAYS_GOAL, daysWith("refeicao")),
      total: FIRST_DAYS_GOAL,
    },
    {
      key: "agua",
      label: "Registrar água em 3 dias",
      done: Math.min(FIRST_DAYS_GOAL, daysWith("agua")),
      total: FIRST_DAYS_GOAL,
    },
  );
  return items;
}

const WEEK = 7;

/**
 * Subtítulo do cabeçalho da Evolução (EVOL-01): "Qui, 24 set · 7 semanas de registros". Conta as
 * semanas desde o primeiro registro (metas, medidas ou diário); na primeira semana, "primeira semana
 * de registros"; sem nenhum registro, só a data. Informativo: sem sequência, nada que zera.
 */
export function evolutionSubtitle(state: AppState, today: string): string {
  const day = fmtShortDate(today);
  const since = memberSince(state);
  if (!since || since > today) return day;
  const weeks = Math.floor((dayNumber(today) - dayNumber(since)) / WEEK);
  const span =
    weeks < 1
      ? "primeira semana de registros"
      : `${weeks} ${weeks === 1 ? "semana" : "semanas"} de registros`;
  return `${day} · ${span}`;
}
