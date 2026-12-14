/**
 * Evolução ao toque: um gráfico grande que muda de assunto (peso, calorias, água, proteína, sono) e de forma (barras,
 * curva, calendário), o dia escolhido com o dedo, a meta arrastável e o que foi comido naquele dia. Só conta e
 * geometria, sem DOM: a web e o app desenham a partir daqui.
 */
import type { PhosphorName } from "../design/phosphor";
import { measurementSchema, type AppState, type DiaryEntry, type Draft, type Profile } from "../types";
import { canShowProjection } from "./anamnese-flow";
import { monthWindow, PACE_KG_WEEK, weightProjection } from "./body-metrics";
import { consistencyCalendar } from "./consistency";
import { dayNumber, shiftDate } from "./dates";
import { mealCategoryOf, QUICK_WEIGHT_METHOD } from "./diary-day";
import { dailyTargets, totalsFor, withMeasurements } from "./domain";
import { proteinBand, weightTrend, type TrendPoint } from "./evolution";
import { mealArt, slotArt, type FoodArt } from "./food-art";
import { fmtDayMonth, fmtNumber, fmtShortDate, plural } from "./format";
import { matchMeals, mealSchedule } from "./meal-schedule";
import { insightPrivacy } from "./progress-insights";
import { bodyNumbers, isCalmProfile } from "./space";
import { dayWellbeing, type MoodLevel } from "./wellbeing-trend";
import { MOOD_LABELS } from "./day";

export type StageMetric = "weight" | "calories" | "meals" | "water" | "protein" | "sleep";
export type StageRange = "7d" | "28d" | "tudo";

export interface StageSpec {
  title: string;
  icon: PhosphorName;
  unit: string;
  /** "72,4 quilos", "1,75 litros": a unidade por extenso, para o leitor de tela. */
  spokenUnit: string;
  decimals: number;
}
export const STAGE: Record<StageMetric, StageSpec> = {
  weight: { title: "Peso", icon: "scales", unit: "kg", spokenUnit: "quilos", decimals: 1 },
  calories: { title: "Calorias", icon: "fireSimple", unit: "kcal", spokenUnit: "calorias", decimals: 0 },
  meals: { title: "Refeições", icon: "forkKnife", unit: "refeições", spokenUnit: "refeições", decimals: 0 },
  water: { title: "Água", icon: "drop", unit: "L", spokenUnit: "litros", decimals: 2 },
  protein: { title: "Proteína", icon: "egg", unit: "g", spokenUnit: "gramas de proteína", decimals: 0 },
  sleep: { title: "Sono", icon: "moon", unit: "h", spokenUnit: "horas de sono", decimals: 1 },
};
export const STAGE_RANGES: readonly { key: StageRange; label: string; spoken: string; days: number | null }[] = [
  { key: "7d", label: "7 d", spoken: "Últimos 7 dias", days: 7 },
  { key: "28d", label: "28 d", spoken: "Últimos 28 dias", days: 28 },
  { key: "tudo", label: "tudo", spoken: "Desde o começo", days: null },
];

/** Os assuntos do gráfico. Calorias ocultas viram refeições; perfil calmo não vê proteína. */
export function stageMetrics(profile: Profile, today: string): StageMetric[] {
  const metrics: StageMetric[] = ["weight", profile.hideCalories ? "meals" : "calories", "water"];
  if (!isCalmProfile(profile, today)) metrics.push("protein");
  return [...metrics, "sleep"];
}

/* ---------- valores ---------- */

const round2 = (n: number) => Math.round(n * 100) / 100;
const round1 = (n: number) => Math.round(n * 10) / 10;
const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));
const average = (values: readonly number[]) => values.reduce((a, b) => a + b, 0) / values.length;

function entriesByDate(diary: readonly DiaryEntry[]): Map<string, DiaryEntry[]> {
  const days = new Map<string, DiaryEntry[]>();
  for (const entry of diary) {
    const day = days.get(entry.date);
    if (day) day.push(entry);
    else days.set(entry.date, [entry]);
  }
  return days;
}

/** O valor de cada dia com registro (água em litros). O peso não passa por aqui: ele tem a própria curva. */
export function stageValues(state: Pick<AppState, "diary">, metric: StageMetric): Map<string, number> {
  const values = new Map<string, number>();
  if (metric === "weight") return values;
  for (const [date, entries] of entriesByDate(state.diary)) {
    if (metric === "sleep") {
      const { sleep } = dayWellbeing(entries, date);
      if (sleep) values.set(date, sleep);
      continue;
    }
    const totals = totalsFor(entries, date);
    const value = metric === "water" ? round2(totals.water / 1000) : totals[metric];
    if (value > 0) values.set(date, value);
  }
  return values;
}

/** Até esta quantidade de dias, uma barra por dia; depois, uma por semana e, com mais de um ano, uma por 4 semanas. */
const MAX_DAY_BARS = 56;
const MAX_WEEK_BARS = 52;
const WEEK = 7;
const MIN_DAYS = 7;

export interface StageSlot {
  from: string;
  to: string;
  /** O valor do dia ou a média dos dias com registro; null sem registro. */
  value: number | null;
}

/** As barras do período, a última terminando hoje. */
export function stageSlots(values: ReadonlyMap<string, number>, range: StageRange, today: string): StageSlot[] {
  const fixed = STAGE_RANGES.find((r) => r.key === range)!.days;
  const first = [...values.keys()].reduce((a, date) => (date < a ? date : a), today);
  const days = fixed ?? Math.max(MIN_DAYS, dayNumber(today) - dayNumber(first) + 1);
  const size = days <= MAX_DAY_BARS ? 1 : days <= MAX_WEEK_BARS * WEEK ? WEEK : WEEK * 4;
  const count = Math.ceil(days / size);
  return Array.from({ length: count }, (_, i) => {
    const to = shiftDate(today, -(count - 1 - i) * size);
    const from = shiftDate(to, -(size - 1));
    const recorded = Array.from({ length: size }, (_, d) => values.get(shiftDate(from, d))).filter(
      (v): v is number => v !== undefined,
    );
    return { from, to, value: recorded.length ? average(recorded) : null };
  });
}

export interface StageScale {
  /** Meta do período, só onde a privacidade deixa ver (água sem restrição; calorias fora do perfil calmo). */
  goal: number | null;
  /** Faixa de referência da proteína, só com os números do corpo completos. */
  band: { min: number; max: number } | null;
}

/** A meta de um dia nas unidades do gráfico. */
export function stageScale(state: AppState, metric: StageMetric, date: string, today: string): StageScale {
  const profile = state.profile;
  if (!profile) return { goal: null, band: null };
  const privacy = insightPrivacy(profile, today);
  if (metric === "water" && !privacy.fluidRestriction) {
    const ml = dailyTargets(state, date).water;
    return { goal: ml ? round2(ml / 1000) : null, band: null };
  }
  if (metric === "calories" && !privacy.calm && !privacy.hideCalories)
    return { goal: dailyTargets(state, date).calories ?? null, band: null };
  if (metric === "protein" && bodyNumbers(profile, today) === "full")
    return { goal: null, band: proteinBand(profile.weight) };
  return { goal: null, band: null };
}

/** Média dos dias com registro no período ("média 1.520"); null sem registro. */
export function stageAverage(slots: readonly StageSlot[]): number | null {
  const values = slots.flatMap((slot) => (slot.value === null ? [] : [slot.value]));
  return values.length ? average(values) : null;
}

export const stageNumber = (metric: StageMetric, value: number): string =>
  value.toLocaleString("pt-BR", {
    minimumFractionDigits: metric === "weight" ? 1 : 0,
    maximumFractionDigits: STAGE[metric].decimals,
  });

/* ---------- o dia escolhido ---------- */

/** "hoje", "ontem", "qua, 9 set"; numa barra de semana, "3 a 9 ago". */
export function stageWhen({ from, to }: Pick<StageSlot, "from" | "to">, today: string): string {
  if (from !== to) {
    const start = fmtDayMonth(from);
    const end = fmtDayMonth(to);
    return start.slice(-3) === end.slice(-3) ? `${start.split(" ")[0]} a ${end}` : `${start} a ${end}`;
  }
  if (to === today) return "hoje";
  if (to === shiftDate(today, -1)) return "ontem";
  const text = fmtShortDate(to);
  return text.charAt(0).toLowerCase() + text.slice(1);
}

export interface StageReadout {
  /** "72,4", "1.210"; travessão sem registro. */
  value: string;
  /** Entre duas pesagens, o número vem da curva ("≈"). */
  isEstimate: boolean;
  unit: string;
  when: string;
  note: { icon: PhosphorName | null; text: string } | null;
  mood: MoodLevel | null;
  spoken: string;
}

export function stageReadout({
  state,
  metric,
  slot,
  today,
}: {
  state: AppState;
  metric: Exclude<StageMetric, "weight">;
  slot: StageSlot;
  today: string;
}): StageReadout {
  const spec = STAGE[metric];
  const when = stageWhen(slot, today);
  const isDay = slot.from === slot.to;
  const { goal, band } = stageScale(state, metric, slot.to, today);
  const mood = metric === "sleep" && isDay ? dayWellbeing(state.diary.filter((e) => e.date === slot.to), slot.to).mood : null;
  const value = slot.value;
  const number = value === null ? "—" : stageNumber(metric, value);
  const isOneMeal = metric === "meals" && number === "1";
  const unit = isOneMeal ? "refeição" : spec.unit;
  const base = { value: number, isEstimate: false, unit, when, mood };
  if (value === null)
    return { ...base, note: { icon: null, text: "sem registro" }, spoken: `${when}: sem registro` };
  const said = `${when}: ${isDay ? "" : "média de "}${number} ${isOneMeal ? unit : spec.spokenUnit}`;
  if (mood !== null) {
    const label = MOOD_LABELS[mood - 1]!;
    return { ...base, note: { icon: null, text: label.toLowerCase() }, spoken: `${said}, humor ${label.toLowerCase()}` };
  }
  if (goal !== null) {
    const of = stageNumber(metric, goal);
    // Só a água comemora chegar à meta: passar das calorias não é vitória nem erro.
    const isReached = metric === "water" && value >= goal;
    return {
      ...base,
      note: { icon: isReached ? "check" : null, text: `de ${of}` },
      spoken: `${said}, de ${of}${isReached ? ", meta alcançada" : ""}`,
    };
  }
  if (band)
    return {
      ...base,
      note: { icon: null, text: `${fmtNumber(band.min)}–${fmtNumber(band.max)}` },
      spoken: `${said}, referência de ${fmtNumber(band.min)} a ${fmtNumber(band.max)}`,
    };
  return { ...base, note: null, spoken: said };
}

/** O peso num dia: pesado nesse dia, na curva entre duas pesagens ou o último que a pessoa registrou. */
export function weightAt(
  points: readonly TrendPoint[],
  date: string,
): { weight: number; kind: "weighed" | "between" | "after"; from: string } | null {
  const before = points.filter((p) => p.date <= date).at(-1);
  if (!before) return null;
  if (before.date === date) return { weight: before.weight, kind: "weighed", from: date };
  const next = points.find((p) => p.date > date);
  if (!next) return { weight: before.weight, kind: "after", from: before.date };
  const share = (dayNumber(date) - dayNumber(before.date)) / (dayNumber(next.date) - dayNumber(before.date));
  return { weight: round1(before.trend + (next.trend - before.trend) * share), kind: "between", from: before.date };
}

/** Dose aplicada num dia, para o rótulo do gráfico: "2,5 mg". */
export type DoseAt = (date: string) => string | null;

/** O peso escolhido no gráfico. Perfil calmo não recebe a variação nem a dose. */
export function weightReadout({
  points,
  date,
  today,
  calm,
  doseAt = () => null,
}: {
  points: readonly TrendPoint[];
  date: string;
  today: string;
  calm: boolean;
  doseAt?: DoseAt;
}): StageReadout | null {
  const at = weightAt(points, date);
  if (!at) return null;
  const { unit, spokenUnit } = STAGE.weight;
  const when = stageWhen({ from: date, to: date }, today);
  const number = stageNumber("weight", at.weight);
  const weighed = at.kind === "after" ? `pesado ${stageWhen({ from: at.from, to: at.from }, today)}` : null;
  const start = points[0]!;
  const change = round1(at.weight - start.weight);
  const dose = calm ? null : doseAt(date);
  const moved =
    calm || date === start.date || points.length < 2
      ? null
      : {
          icon: (change < 0 ? "trendDown" : change > 0 ? "trendUp" : "minus") as PhosphorName,
          text: stageNumber("weight", Math.abs(change)),
        };
  const spoken = [
    `${when}: ${at.kind === "between" ? "cerca de " : ""}${number} ${spokenUnit}`,
    at.kind === "between" ? "entre duas pesagens" : weighed,
    moved && change !== 0
      ? `${moved.text} quilos a ${change < 0 ? "menos" : "mais"} desde ${fmtDayMonth(start.date)}`
      : null,
    dose ? `aplicação de ${dose}` : null,
  ];
  return {
    value: number,
    isEstimate: at.kind === "between",
    unit,
    when: weighed ?? when,
    note: dose ? { icon: "syringe", text: dose } : moved,
    mood: null,
    spoken: spoken.filter(Boolean).join(", "),
  };
}

/* ---------- geometria do gráfico ---------- */

export const STAGE_PAD = 16;
/** Parte do gráfico usada pela curva quando há meta: o resto é o caminho até ela. */
const PAST_SHARE = 0.62;
const TOP_PAD = 18;
const BAR_TOP = 18;
const BAR_HEADROOM = 1.12;
const EMPTY_BAR = 3;

/** Uma marca do gráfico: a mesma (pela data) passa de barra a ponto e a dia do calendário. */
export interface StageMark {
  key: string;
  x: number;
  y: number;
  width: number;
  height: number;
  radius: number;
  opacity: number;
  shape: "bar" | "dot" | "cell";
}

export interface BarStage {
  marks: StageMark[];
  goalY: number | null;
  band: { top: number; bottom: number } | null;
  /** Centro de cada barra, na ordem dos períodos. */
  centers: number[];
}

const BAR_OPACITY = 0.4;
const EMPTY_OPACITY = 0.15;

/** Barras dos dias, com a linha da meta ou a faixa de referência. */
export function barStage({
  slots,
  scale,
  width,
  height,
  selected,
}: {
  slots: readonly StageSlot[];
  scale: StageScale;
  width: number;
  height: number;
  selected: number;
}): BarStage {
  const inner = width - STAGE_PAD * 2;
  const step = inner / slots.length;
  const bar = Math.max(3, Math.min(34, step - (step > 9 ? 8 : 2)));
  const top = Math.max(
    ...slots.map((slot) => slot.value ?? 0),
    scale.goal ?? 0,
    scale.band?.max ?? 0,
    Number.EPSILON,
  );
  const room = height - BAR_TOP;
  const tall = (value: number) => (value / (top * BAR_HEADROOM)) * room;
  const centers = slots.map((_, i) => STAGE_PAD + (i + 0.5) * step);
  return {
    centers,
    goalY: scale.goal === null ? null : height - tall(scale.goal),
    band: scale.band ? { top: height - tall(scale.band.max), bottom: height - tall(scale.band.min) } : null,
    marks: slots.map((slot, i) => {
      const barHeight = slot.value === null ? EMPTY_BAR : Math.max(EMPTY_BAR, tall(slot.value));
      const isOn = i === selected;
      return {
        key: slot.to,
        x: centers[i]! - bar / 2,
        y: height - barHeight,
        width: bar,
        height: barHeight,
        radius: Math.min(8, bar / 2),
        opacity: slot.value === null ? (isOn ? 0.5 : EMPTY_OPACITY) : isOn ? 1 : BAR_OPACITY,
        shape: "bar",
      };
    }),
  };
}

/** A barra mais perto do dedo. */
export const barAt = (x: number, width: number, count: number): number =>
  clamp(Math.floor(((x - STAGE_PAD) / Math.max(1, width - STAGE_PAD * 2)) * count), 0, count - 1);

export interface StageCell {
  date: string;
  value: number | null;
  isFuture: boolean;
}
const COLUMNS = 7;
/** Altura da linha com as iniciais dos dias, acima dos círculos. */
export const CALENDAR_HEAD = 22;
const CELL = 42;
const MIN_LEVEL = 0.22;

/** Os dias das últimas 4 semanas, de segunda a domingo, com o valor de cada um. */
export function stageCells(
  state: Pick<AppState, "diary" | "habits">,
  values: ReadonlyMap<string, number>,
  today: string,
): StageCell[] {
  return consistencyCalendar(state, today)
    .rows.flat()
    .map(({ date, isFuture }) => ({ date, value: values.get(date) ?? null, isFuture }));
}

/** Os dias como círculos: quanto mais perto da meta (ou do maior dia), mais cheia a cor. */
export function cellStage({
  cells,
  scale,
  width,
  height,
}: {
  cells: readonly StageCell[];
  scale: StageScale;
  width: number;
  height: number;
}): StageMark[] {
  const step = (width - STAGE_PAD * 2) / COLUMNS;
  const row = (height - CALENDAR_HEAD) / Math.ceil(cells.length / COLUMNS);
  const size = Math.min(CELL, step - 4, row - 8);
  const full = scale.goal ?? scale.band?.min ?? Math.max(...cells.map((c) => c.value ?? 0), Number.EPSILON);
  return cells.map((cell, i) => ({
    key: cell.date,
    x: STAGE_PAD + (i % COLUMNS) * step + (step - size) / 2,
    y: CALENDAR_HEAD + Math.floor(i / COLUMNS) * row + (row - size) / 2,
    width: size,
    height: size,
    radius: size / 2,
    opacity: cell.isFuture ? 0 : cell.value === null ? 0.08 : MIN_LEVEL + (1 - MIN_LEVEL) * clamp(cell.value / full, 0, 1),
    shape: "cell",
  }));
}

/** O dia sob o dedo no calendário; um dia que ainda não chegou vira o último que chegou. */
export function cellAt(x: number, y: number, width: number, height: number, cells: readonly StageCell[]): number {
  const rows = Math.ceil(cells.length / COLUMNS);
  const column = clamp(Math.floor(((x - STAGE_PAD) / Math.max(1, width - STAGE_PAD * 2)) * COLUMNS), 0, COLUMNS - 1);
  const row = clamp(Math.floor(((y - CALENDAR_HEAD) / Math.max(1, height - CALENDAR_HEAD)) * rows), 0, rows - 1);
  const last = cells.filter((cell) => !cell.isFuture).length - 1;
  return Math.min(row * COLUMNS + column, Math.max(0, last));
}

export interface WeightStage {
  marks: StageMark[];
  line: string;
  area: string;
  /** Fim da curva, de onde sai o caminho até a meta. */
  end: { x: number; y: number };
  goalY: number | null;
  /** Caminho no ritmo de 0,25 a 0,5 kg por semana; null sem peso desejado ou quando o perfil pede acompanhamento. */
  cone: string | null;
  /** Centro do rótulo "dez – mar", embaixo do encontro com a meta. */
  coneX: number;
  /** Onde a data escolhida cai na curva. */
  knob: { x: number; y: number };
  /** Aplicações registradas, na base do gráfico. */
  doses: { date: string; x: number }[];
}

/** Semanas que põem o caminho no meio do espaço livre: mais longe, ele só se aproxima da borda. */
const HALF_WAY_WEEKS = 24;
const along = (weeks: number) => weeks / (weeks + HALF_WAY_WEEKS);
/** A curva ocupa ao menos esta parte da altura, mesmo com a meta muito longe. */
const MIN_CURVE_SHARE = 0.34;
const GOAL_MARGIN = 26;
const MIN_WEIGHT_SPAN = 2;

export function weightDays(points: readonly TrendPoint[], range: StageRange, today: string): { start: string; days: number } {
  const fixed = STAGE_RANGES.find((r) => r.key === range)!.days;
  const first = points[0]?.date ?? today;
  const days = fixed ?? Math.max(MIN_DAYS, dayNumber(today) - dayNumber(first) + 1);
  return { start: shiftDate(today, -(days - 1)), days };
}

/**
 * A curva do peso em px. Com meta, a curva usa a esquerda e o caminho até a meta, a direita; a meta muito longe para
 * na borda, para a curva não virar uma reta.
 */
export function weightStage({
  points,
  start,
  days,
  date,
  goal,
  eta,
  doses = [],
  width,
  height,
}: {
  points: readonly TrendPoint[];
  start: string;
  days: number;
  /** Dia escolhido. */
  date: string;
  goal: number | null;
  eta: GoalWindow | null;
  doses?: readonly string[];
  width: number;
  height: number;
}): WeightStage {
  const right = goal === null ? width - STAGE_PAD : width * PAST_SHARE;
  const step = (right - STAGE_PAD) / Math.max(1, days - 1);
  const end = shiftDate(start, days - 1);
  const x = (day: string) => STAGE_PAD + (dayNumber(day) - dayNumber(start)) * step;
  const visible = points.filter((p) => p.date >= start && p.date <= end);
  // O período curto pode começar entre duas pesagens: a curva entra pela esquerda já no valor daquele dia.
  const entry = visible[0]?.date === start ? null : trendAt(points, start);
  const exit = points.at(-1);
  const curve = [
    ...(entry === null ? [] : [{ date: start, trend: entry }]),
    ...visible,
    ...(exit && exit.date < end ? [{ date: end, trend: exit.trend }] : []),
  ];
  const values = [...curve.map((p) => p.trend), ...visible.map((p) => p.weight)];
  const low = Math.min(...values);
  const high = Math.max(...values);
  const spread = Math.max(MIN_WEIGHT_SPAN, high - low);
  const middle = (low + high) / 2;
  const room = height - TOP_PAD * 2;
  const goalGap = goal === null ? 0 : Math.max(0, middle - spread / 2 - goal, goal - middle - spread / 2);
  const share = Math.max(MIN_CURVE_SHARE, spread / (spread + goalGap));
  const perKg = (room * (goal === null ? 1 : Math.min(share, 1))) / spread;
  const isBelow = goal === null || goal <= middle;
  // A meta abaixo empurra a curva para o alto; acima, para baixo.
  const anchor = goalGap === 0 ? height / 2 : isBelow ? TOP_PAD + (spread / 2) * perKg : height - TOP_PAD - (spread / 2) * perKg;
  const y = (kg: number) => anchor - (kg - middle) * perKg;
  const at = curve.map((p) => ({ x: x(p.date), y: y(p.trend) }));
  const line = at.map((p, i) => `${i ? "L" : "M"}${round1(p.x)} ${round1(p.y)}`).join("");
  const last = at.at(-1) ?? { x: STAGE_PAD, y: height / 2 };
  const goalY = goal === null ? null : clamp(y(goal), GOAL_MARGIN, height - GOAL_MARGIN);
  const free = width - STAGE_PAD - last.x;
  const coneAt = eta ? [last.x + free * along(eta.weeks.fast), last.x + free * along(eta.weeks.slow)] : null;
  return {
    marks: visible.map((p) => ({
      key: p.date,
      x: x(p.date) - DOT / 2,
      y: y(p.weight) - DOT / 2,
      width: DOT,
      height: DOT,
      radius: DOT / 2,
      opacity: 1,
      shape: "dot",
    })),
    line,
    area: at.length ? `${line}L${round1(last.x)} ${height}L${round1(at[0]!.x)} ${height}Z` : "",
    end: last,
    goalY,
    cone:
      coneAt && goalY !== null
        ? `M${round1(last.x)} ${round1(last.y)}L${round1(coneAt[0]!)} ${round1(goalY)}L${round1(coneAt[1]!)} ${round1(goalY)}Z`
        : null,
    coneX: coneAt ? (coneAt[0]! + coneAt[1]!) / 2 : 0,
    knob: { x: x(date), y: y(trendAt(points, date) ?? middle) },
    doses: doses.filter((day) => day >= start && day <= end).map((day) => ({ date: day, x: x(day) })),
  };
}
const DOT = 10;

/** A tendência num dia: na curva entre pesagens e reta depois da última; null antes da primeira. */
function trendAt(points: readonly TrendPoint[], date: string): number | null {
  const at = weightAt(points, date);
  if (!at) return null;
  if (at.kind === "between") return at.weight;
  return points.find((p) => p.date === at.from)!.trend;
}

/** O dia sob o dedo na curva. */
export function weightDateAt(x: number, width: number, start: string, days: number, hasGoal: boolean): string {
  const right = hasGoal ? width * PAST_SHARE : width - STAGE_PAD;
  const index = Math.round(((x - STAGE_PAD) / Math.max(1, right - STAGE_PAD)) * (days - 1));
  return shiftDate(start, clamp(index, 0, days - 1));
}

/* ---------- meta de peso ---------- */

const UNDERWEIGHT_BMI = 18.5;
const MIN_GAP_KG = 0.5;
const MAX_GAIN_KG = 40;
export const GOAL_STEP_KG = 0.1;
/** Quanto o dedo anda para a meta mudar 1 kg. */
export const GOAL_PX_PER_KG = 13;

/**
 * Até onde a meta pode ir: sempre do lado do objetivo da pessoa e nunca abaixo da faixa de referência da altura.
 * null quando a tela não oferece meta: perfil calmo, números ocultos, outro objetivo ou sem espaço para mudar.
 */
export function goalRange(profile: Profile, today: string): { min: number; max: number } | null {
  if (bodyNumbers(profile, today) !== "full") return null;
  const floor = Math.ceil(UNDERWEIGHT_BMI * (profile.height / 100) ** 2 * 10) / 10;
  const range =
    profile.goal === "perder"
      ? { min: floor, max: round1(profile.weight - MIN_GAP_KG) }
      : profile.goal === "ganhar"
        ? { min: Math.max(floor, round1(profile.weight + MIN_GAP_KG)), max: round1(profile.weight + MAX_GAIN_KG) }
        : null;
  return range && range.max > range.min ? range : null;
}
export const clampGoal = (kg: number, range: { min: number; max: number }): number =>
  round1(clamp(kg, range.min, range.max));

/** Primeira posição da meta para quem ainda não tem uma: 2 kg na direção do objetivo. */
export const firstGoal = (profile: Profile, range: { min: number; max: number }): number =>
  clampGoal(profile.weight + (profile.goal === "ganhar" ? 2 : -2), range);

export interface GoalWindow {
  /** "dez – mar" ou "mais de 2 anos": nunca uma data. */
  label: string;
  spoken: string;
  weeks: { fast: number; slow: number };
}

/** Quando a meta chegaria, no ritmo de 0,25 a 0,5 kg por semana; null quando o perfil pede acompanhamento. */
export function goalWindow(profile: Profile, target: number, today: string): GoalWindow | null {
  if (!canShowProjection(profile as unknown as Draft, today)) return null;
  const projection = weightProjection({
    current: profile.weight,
    target,
    height: profile.height,
    goal: profile.goal,
    today,
  });
  if (!projection || projection.kind === "underweight") return null;
  const gap = Math.abs(profile.weight - target);
  const weeks = { fast: gap / PACE_KG_WEEK.max, slow: gap / PACE_KG_WEEK.min };
  if (projection.kind === "long") return { label: "mais de 2 anos", spoken: "em mais de dois anos", weeks };
  return {
    label: monthWindow(projection.fromMonth!, projection.toMonth!),
    spoken: projection.title.charAt(0).toLowerCase() + projection.title.slice(1),
    weeks,
  };
}

/** Troca só o peso desejado e registra o perfil do dia, como as outras metas. */
export function withTargetWeight(state: AppState, targetWeight: number | null, today: string): AppState {
  if (!state.profile) return state;
  const profile = { ...state.profile, targetWeight };
  return {
    ...state,
    profile,
    draft: state.draft ? { ...state.draft, targetWeight } : null,
    goalHistory: [...state.goalHistory.filter((h) => h.date !== today), { date: today, profile }],
  };
}

/* ---------- fita métrica ---------- */

export type TapeKey = "waist" | "hip";
/**
 * Guarda cintura e quadril no dia de hoje. Com medição de hoje, só completa o que mudou; sem ela, cria uma com o peso
 * que a pessoa conferiu na folha.
 */
export function withTape(
  state: AppState,
  tape: Partial<Record<TapeKey, number>> & { weight: number },
  { id, today }: { id: string; today: string },
): AppState {
  const existing = state.measurements.find((m) => m.date === today);
  const last = [...state.measurements].sort((a, b) => a.date.localeCompare(b.date)).at(-1);
  const saved = measurementSchema.safeParse({
    waist: null,
    hip: null,
    bodyFat: null,
    id,
    date: today,
    height: last?.height ?? state.profile?.height,
    method: QUICK_WEIGHT_METHOD,
    ...existing,
    ...tape,
  });
  if (!saved.success) throw new Error("Confira as medidas e tente de novo.");
  return withMeasurements(state, [...state.measurements.filter((m) => m.date !== today), saved.data], today);
}

/* ---------- o que foi comido ---------- */

export interface StageDish {
  category: string;
  /** Vazio: prato sem nada. Refeição escrita só em palavras leva o desenho do tipo dela. */
  arts: FoodArt[];
  calories: number;
  isEmpty: boolean;
  spoken: string;
}
const DISH_ARTS = 4;

/** Os pratos de um dia: as três refeições principais sempre, e os lanches quando há registro. */
export function stageDishes(
  state: Pick<AppState, "diary" | "profile">,
  date: string,
  { hideCalories = false }: { hideCalories?: boolean } = {},
): StageDish[] {
  if (!state.profile) return [];
  const meals = state.diary
    .filter((e) => e.type === "refeicao" && e.date === date)
    .sort((a, b) => a.time.localeCompare(b.time));
  const schedule = mealSchedule(state.profile);
  const categories = meals.map(mealCategoryOf);
  const taken = new Map<string, DiaryEntry[]>();
  const planned = schedule.map((m) => m.category);
  const matched = matchMeals(planned, categories);
  meals.forEach((meal, i) => {
    const slot = matched.indexOf(i);
    const category = slot >= 0 ? planned[slot]! : categories[i]!;
    taken.set(category, [...(taken.get(category) ?? []), meal]);
  });
  const main = schedule.filter((m) => !m.isSnack || taken.has(m.category)).map((m) => ({ category: m.category, time: m.time }));
  const extra = [...taken.keys()]
    .filter((category) => !planned.includes(category))
    .map((category) => ({ category, time: taken.get(category)![0]!.time }));
  return [...main, ...extra]
    .sort((a, b) => a.time.localeCompare(b.time))
    .map(({ category }) => {
      const entries = taken.get(category) ?? [];
      const calories = Math.round(entries.reduce((sum, e) => sum + (e.calories ?? 0), 0));
      const drawn = mealArt(entries, DISH_ARTS);
      return {
        category,
        arts: entries.length ? (drawn.length ? drawn : [slotArt(category)]) : [],
        calories,
        isEmpty: entries.length === 0,
        spoken: !entries.length
          ? `${category}, sem registro`
          : hideCalories
            ? `${category}, ${plural(entries.length, "registro", "registros")}`
            : `${category}, ${fmtNumber(calories)} kcal`,
      };
    });
}

/** O dia cujos pratos aparecem: o próprio, ou o último com refeição numa barra de semana. */
export function dishDate(state: Pick<AppState, "diary">, slot: Pick<StageSlot, "from" | "to">): string {
  if (slot.from === slot.to) return slot.to;
  return state.diary.reduce(
    (best, e) => (e.type === "refeicao" && e.date >= slot.from && e.date <= slot.to && e.date > best ? e.date : best),
    "",
  ) || slot.to;
}

export const stageTrend = (state: Pick<AppState, "measurements">): TrendPoint[] => weightTrend(state.measurements);
