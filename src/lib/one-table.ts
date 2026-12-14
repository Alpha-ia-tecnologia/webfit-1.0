/**
 * A mesa única do Hoje: o fio do dia, os alimentos de costume em volta do prato, a borda que gira, os sete pratos da
 * semana e o efeito da meta. Só conta, geometria e frases curtas, sem DOM e sem a tabela de alimentos: a web e o app
 * desenham a partir daqui.
 */
import type { AppState, ChatAskItem, DiaryEntry, FoodItem, MealItem, Profile } from "../types";
import { askNames, askPortion } from "./chat-ask";
import { shiftDate, weekdayOf, WEEKDAYS } from "./dates";
import { isCalmOn, MOOD_LABELS } from "./day";
import { mealCategoryOf, presenceFraction, weekPresence } from "./diary-day";
import { dailyTargets, goalsFor, totalsFor } from "./domain";
import { foodArt, mealArt, slotArt, type FoodArt } from "./food-art";
import { friendlyName } from "./food-search";
import { fmtMl, fmtNumber } from "./format";
import { calorieFloorFor } from "./goal-rules";
import { dishesFrom, frequentFoods, recentMeals } from "./meals";
import { bodyNumbers, canAdjustGoals } from "./space";

const lower = (text: string) => text.charAt(0).toLowerCase() + text.slice(1);

/** O que a mesa mostra: o prato do dia ou uma das formas em que ele se transforma. */
export type TableMode = "mesa" | "ideias" | "semana" | "peso" | "meta";

/* ---------- o fio do dia ---------- */

export interface ThreadItem {
  key: string;
  kind: "refeicao" | "agua" | "bem_estar";
  /** Desenho da refeição; água e bem-estar levam ícone. */
  art: FoodArt | null;
  /** Os registros deste ponto: goles seguidos de água viram um só. */
  ids: string[];
  /** O que o balão conta ao toque. */
  text: string;
}

/** Os registros do dia em ordem, um desenho por refeição e um por vez que a pessoa bebeu água. */
export function dayThread(diary: readonly DiaryEntry[], date: string): ThreadItem[] {
  const entries = diary
    .filter((e) => e.date === date && (e.type === "refeicao" || e.type === "agua" || e.type === "bem_estar"))
    .sort((a, b) => `${a.time}${a.createdAt}`.localeCompare(`${b.time}${b.createdAt}`));
  const items: (ThreadItem & { ml: number })[] = [];
  for (const entry of entries) {
    const last = items.at(-1);
    if (entry.type === "agua") {
      const ml = entry.amountMl ?? 0;
      if (last?.kind === "agua") {
        last.ml += ml;
        last.ids.push(entry.id);
        last.text = `${fmtMl(last.ml)} de água.`;
      } else items.push({ key: entry.id, kind: "agua", art: null, ids: [entry.id], ml, text: `${fmtMl(ml)} de água, ${entry.time}.` });
      continue;
    }
    if (entry.type === "bem_estar") {
      const mood = entry.rating ? MOOD_LABELS[entry.rating - 1] : null;
      items.push({ key: entry.id, kind: "bem_estar", art: null, ids: [entry.id], ml: 0, text: `${mood ?? "Bem-estar"}, ${entry.time}.` });
      continue;
    }
    const category = mealCategoryOf(entry);
    const what = entry.items?.length ? lower(askNames(entry.items)) : entry.description.trim();
    items.push({
      key: entry.id,
      kind: "refeicao",
      art: mealArt([entry], 1)[0] ?? slotArt(category),
      ids: [entry.id],
      ml: 0,
      text: `${category}, ${entry.time}${what ? `: ${what}` : ""}.`,
    });
  }
  return items.map(({ key, kind, art, ids, text }) => ({ key, kind, art, ids, text }));
}

/* ---------- geometria, num quadro de 284 × 284 ---------- */

export const TABLE_PLATE = {
  size: 284,
  center: 142,
  rim: 134,
  rimWidth: 7,
  /** Linha fina do fundo do prato. */
  well: 108,
  knob: 15,
  hit: 26,
  food: 56,
  /** Distância dos alimentos ao centro. */
  foodRadius: 80,
} as const;
/** A volta não fecha: no máximo da porção, a ponta para pouco antes do começo. */
const RIM_REACH = 0.94;
/** Um pulo maior que isto é o dedo cruzando o começo da volta, não a porção mudando. */
const RIM_JUMP = 0.6;

export const rimLength = 2 * Math.PI * TABLE_PLATE.rim;
/** Quanto da volta inteira a porção pinta. */
export const rimReach = (share: number): number => Math.max(0, Math.min(1, share)) * RIM_REACH;
/** Traço da borda para uma parte (0 a 1) da porção. */
export const rimDash = (share: number): string => `${rimReach(share) * rimLength} ${rimLength}`;
/** Borda do dia: a volta inteira é a meta. */
export const dayRimDash = (percent: number): string => `${(Math.max(0, Math.min(100, percent)) / 100) * rimLength} ${rimLength}`;

export function rimPoint(share: number): { x: number; y: number } {
  const angle = share * RIM_REACH * 2 * Math.PI;
  return {
    x: TABLE_PLATE.center + TABLE_PLATE.rim * Math.sin(angle),
    y: TABLE_PLATE.center - TABLE_PLATE.rim * Math.cos(angle),
  };
}
/** A parte da volta sob o dedo (`dx`, `dy` a partir do centro); a de antes quando ele cruza o começo. */
export function rimShareAt(dx: number, dy: number, now: number): number {
  const turn = Math.atan2(dx, -dy);
  const share = Math.min(1, (turn < 0 ? turn + 2 * Math.PI : turn) / (2 * Math.PI) / RIM_REACH);
  return Math.abs(share - now) > RIM_JUMP ? now : share;
}

export interface DialRange {
  min: number;
  max: number;
  step: number;
}
/** Valor da volta no passo certo, dentro dos limites. */
export function dialValue(share: number, { min, max, step }: DialRange): number {
  const raw = Math.round((min + share * (max - min)) / step) * step;
  return Math.round(Math.max(min, Math.min(max, raw)) * 100) / 100;
}
export const dialShare = (value: number, { min, max }: DialRange): number =>
  max > min ? Math.max(0, Math.min(1, (value - min) / (max - min))) : 0;

/** Onde cada alimento fica no prato: um no centro (um pouco acima, com a porção embaixo), os outros em roda. */
export function foodSpots(count: number): { x: number; y: number }[] {
  const { center, foodRadius } = TABLE_PLATE;
  if (count === 1) return [{ x: center, y: center - 34 }];
  const start = count === 2 ? Math.PI / 2 : 0;
  return Array.from({ length: count }, (_, i) => {
    const angle = -Math.PI / 2 + start + (i * 2 * Math.PI) / count;
    return { x: center + foodRadius * Math.cos(angle), y: center + foodRadius * Math.sin(angle) };
  });
}
/** O desenho cresce com a porção; com muitos alimentos no prato, todos encolhem para não se encostar. */
export const foodGrow = (share: number, count: number): number =>
  (0.72 + 0.5 * Math.max(0, Math.min(1, share))) * (count > 8 ? 0.6 : count > 6 ? 0.74 : count > 4 ? 0.9 : 1);

/* ---------- os alimentos em volta ---------- */

export interface TableOrb {
  key: string;
  food: FoodItem;
  grams: number;
  art: FoodArt;
  name: string;
}
/** Lugares em volta do prato, em % da mesa; o último é o da busca. */
export const ORB_SPOTS: readonly { x: number; y: number }[] = [
  { x: 11, y: 16 },
  { x: 50, y: 7 },
  { x: 89, y: 16 },
  { x: 8, y: 56 },
  { x: 35, y: 92 },
  { x: 56, y: 93 },
];
export const ORB_LIMIT = ORB_SPOTS.length - 1;
const ORB_POOL = 24;

/** O que a pessoa costuma comer nesta refeição; o que falta vem de `starters`. Nunca dois com o mesmo desenho. */
export function tableOrbs(
  diary: readonly DiaryEntry[],
  category: string,
  today: string,
  starters: readonly { food: FoodItem; grams: number }[] = [],
): TableOrb[] {
  const orbs: TableOrb[] = [];
  for (const { food, grams } of [...frequentFoods(diary, category, today, ORB_POOL), ...starters]) {
    const art = foodArt(food);
    if (!art || orbs.some((orb) => orb.art === art)) continue;
    orbs.push({ key: food.id, food, grams, art, name: friendlyName(food.name).label });
    if (orbs.length === ORB_LIMIT) break;
  }
  return orbs;
}

/* ---------- a porção ---------- */

/** "2" e "unidades", "½" e "concha", "150" e "g": o número grande e a medida embaixo. */
export function portionParts(item: ChatAskItem): { number: string; unit: string; spoken: string } {
  const spoken = askPortion(item).replace(/^≈ /, "");
  const at = spoken.indexOf(" ");
  return at < 0 ? { number: spoken, unit: "", spoken } : { number: spoken.slice(0, at), unit: spoken.slice(at + 1), spoken };
}

/** A medida no miolo do prato: com mais comida em roda, só a primeira palavra cabe ("colheres"). */
export const plateUnit = (unit: string, count: number): string => (count > 1 ? unit.split(" ")[0]! : unit);

/* ---------- ideias ---------- */

export interface TableIdea {
  key: string;
  name: string;
  category: string;
  arts: FoodArt[];
  items: MealItem[];
  kcal: number;
  protein: number;
}
const IDEA_ARTS = 4;
export const IDEA_LIMIT = 6;

export function ideaOf(key: string, category: string, items: readonly MealItem[], title?: string): TableIdea {
  const sum = (per: (food: FoodItem) => number) =>
    Math.round(items.reduce((total, { food, grams }) => total + (per(food) * grams) / 100, 0));
  const arts = [...new Set(items.flatMap(({ food }) => foodArt(food) ?? []))].slice(0, IDEA_ARTS);
  return {
    key,
    category,
    name: title ?? askNames(items),
    arts: arts.length ? arts : [slotArt(category)],
    items: [...items],
    kcal: sum((food) => food.caloriesPer100g),
    protein: sum((food) => food.proteinPer100g),
  };
}
const sameDish = (a: TableIdea, b: TableIdea) =>
  a.items.map((i) => i.food.id).sort().join() === b.items.map((i) => i.food.id).sort().join();
/** Pratos para passar com o dedo: os do plano primeiro, depois os da própria pessoa. */
export function tableIdeas(
  state: Pick<AppState, "savedMeals" | "diary">,
  category: string,
  today: string,
  planned: readonly TableIdea[] = [],
): TableIdea[] {
  const own = dishesFrom(state.savedMeals, recentMeals(state.diary), today)
    .filter((dish) => dish.items.length > 0)
    .map((dish) => ideaOf(dish.id, category, dish.items, dish.kind === "favorito" ? dish.title : undefined));
  return [...planned, ...own]
    .filter((idea, i, all) => all.findIndex((other) => sameDish(other, idea)) === i)
    .slice(0, IDEA_LIMIT);
}

/* ---------- a semana ---------- */

/** Lugares dos sete pratos, em % da mesa, do mais antigo ao de hoje. */
export const WEEK_SPOTS: readonly { x: number; y: number }[] = [
  { x: 17, y: 20 },
  { x: 50, y: 13 },
  { x: 83, y: 20 },
  { x: 33, y: 48 },
  { x: 67, y: 48 },
  { x: 22, y: 78 },
  { x: 58, y: 80 },
];
export interface WeekPlate {
  date: string;
  /** "seg"; o de hoje, "hoje". */
  label: string;
  art: FoodArt | null;
  /** Quanto da volta está pintado (0 a 100); null sem registro. */
  percent: number | null;
  /** A frase do balão, sem julgar o dia. */
  text: string;
}

export function weekPlates(state: AppState, today: string): WeekPlate[] {
  const profile = state.profile!;
  const showsCalories = !profile.hideCalories && !isCalmOn(profile, today);
  return Array.from({ length: 7 }, (_, i) => {
    const date = shiftDate(today, i - 6);
    const weekday = WEEKDAYS[weekdayOf(date)]!;
    const name = date === today ? "Hoje" : weekday.label.replace("-feira", "");
    const label = date === today ? "hoje" : weekday.label.slice(0, 3).toLowerCase();
    const meals = state.diary.filter((e) => e.date === date && e.type === "refeicao");
    const totals = totalsFor(state.diary, date);
    if (!meals.length) {
      const hasWater = totals.water > 0;
      return {
        date,
        label,
        art: null,
        percent: hasWater ? presenceFraction(weekPresence(state.diary, state.habits, [date])[0]!) * 100 : null,
        text: hasWater ? `${name}: só água, ${fmtMl(totals.water)}.` : `${name}: ${date === today ? "ainda nada" : "sem registro"}.`,
      };
    }
    const biggest = [...meals].sort((a, b) => (b.calories ?? 0) - (a.calories ?? 0))[0]!;
    const goal = showsCalories ? dailyTargets(state, date, today).calories : null;
    const count = `${meals.length} ${meals.length === 1 ? "refeição" : "refeições"}`;
    const isWritten = totals.calories <= 0;
    return {
      date,
      label,
      art: mealArt([biggest], 1)[0] ?? slotArt(mealCategoryOf(biggest)),
      percent:
        goal && !isWritten
          ? Math.min(100, (totals.calories / goal) * 100)
          : Math.min(100, (meals.length / Math.max(1, profile.mealsPerDay)) * 100),
      text:
        showsCalories && !isWritten
          ? `${name}: ${fmtNumber(totals.calories)} kcal e ${fmtNumber(totals.protein)} g de proteína.`
          : `${name}: ${count}.`,
    };
  });
}
/** O prato sob o dedo (`x`, `y` em px numa mesa de `width` × `height`); null longe de todos. */
export function weekPlateAt(x: number, y: number, width: number, height: number): number | null {
  const far = WEEK_SPOTS.map((spot) => Math.hypot(x - (spot.x / 100) * width, y - (spot.y / 100) * height));
  const nearest = far.indexOf(Math.min(...far));
  return far[nearest]! < 70 ? nearest : null;
}

/* ---------- a meta na borda ---------- */

const GOAL_STEP = 50;
const KCAL_PER_KG = 7700;
export interface GoalRim extends DialRange {
  /** A meta em vigor hoje. */
  value: number;
  /** A da anamnese, para onde dá para voltar. */
  auto: number | null;
  expenditure: number | null;
  /** false: a borda só mostra, porque a meta deste perfil é conduzida com cuidado. */
  isFree: boolean;
}
const toStep = (n: number) => Math.round(n / GOAL_STEP) * GOAL_STEP;

/** A borda da meta: do piso de segurança até um pouco acima do gasto; null sem calorias para mostrar. */
export function goalRim(profile: Profile, today: string): GoalRim | null {
  const goals = goalsFor(profile, today);
  if (profile.hideCalories || goals.calories === null) return null;
  const auto = goalsFor({ ...profile, manualCalories: null }, today).calories;
  const value = goals.calories;
  const top = Math.max(value, goals.expenditure ?? 0, auto ?? 0);
  return {
    value,
    auto,
    expenditure: goals.expenditure,
    min: Math.min(value, calorieFloorFor(profile)),
    max: toStep(top * 1.2) + GOAL_STEP,
    step: GOAL_STEP,
    isFree: canAdjustGoals(profile),
  };
}
/** "Menos 0,4 kg por semana.": o ritmo estimado. Com os números do corpo ocultos, só a energia. */
export function goalEffect(profile: Profile, kcal: number, expenditure: number | null, today: string): string {
  if (expenditure === null || bodyNumbers(profile, today) !== "full") return `${fmtNumber(kcal)} kcal por dia.`;
  const perWeek = ((expenditure - kcal) * 7) / KCAL_PER_KG;
  if (Math.abs(perWeek) < 0.05) return "Mantém o peso.";
  return `Cerca de ${fmtNumber(Math.abs(perWeek), 1)} kg a ${perWeek > 0 ? "menos" : "mais"} por semana.`;
}
/** As gramas de cada macro dentro do prato, para a meta mostrada. */
export function goalFoods(profile: Profile, kcal: number, today: string): { art: FoodArt; grams: number; name: string; x: number; y: number }[] {
  const { protein, carbs, fat } = goalsFor({ ...profile, manualCalories: kcal }, today);
  const at: [FoodArt, number | null, string, number, number][] = [
    ["egg", protein, "proteína", 142, 60],
    ["cooked-rice", carbs, "carboidrato", 78, 194],
    ["avocado", fat, "gordura", 206, 194],
  ];
  return at.flatMap(([art, grams, name, x, y]) => (grams === null ? [] : [{ art, grams: Math.round(grams), name, x, y }]));
}

/* ---------- o balão ---------- */

const LEAD_MAX = 96;
/** A primeira frase de uma resposta comprida; o resto fica na conversa. */
export function leadSentence(text: string): { lead: string; hasMore: boolean } {
  const plain = text.replace(/[*_#>`]/g, "").replace(/\s+/g, " ").trim();
  const end = /[.!?](?=\s|$)/.exec(plain);
  const first = end ? plain.slice(0, end.index + 1) : plain;
  if (first.length <= LEAD_MAX) return { lead: first, hasMore: first.length < plain.length };
  const cut = first.lastIndexOf(" ", LEAD_MAX);
  return { lead: `${first.slice(0, cut > 0 ? cut : LEAD_MAX).replace(/[,;:]$/, "")}…`, hasMore: true };
}
