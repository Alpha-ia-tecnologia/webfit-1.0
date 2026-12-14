/**
 * O que a conversa anotou e o que ela espera: confirmar, corrigir, desistir e desfazer. Puro, sem DOM e sem a tabela
 * de alimentos (o Hoje usa a pergunta aberta sem baixar o catálogo): os alimentos já vêm dentro da pergunta.
 */
import type { AppState, ChatAsk, ChatMessage, ChatRecord, ChatTurn, DiaryEntry, MealItem, Profile } from "../types";
import { mealPrep, type BlockMeal } from "./agent-blocks";
import { allergenIn, allergenTokens } from "./allergens";
import { localDate, localTime, shiftDate } from "./dates";
import { isCalmOn, isSensitive } from "./day";
import { portionDial } from "./day-plate";
import { quickWeight } from "./diary-day";
import { dailyTargets, totalsFor, withMeasurements } from "./domain";
import { foodArt, mealArt, slotArt, type FoodArt } from "./food-art";
import { friendlyName } from "./food-search";
import { fmtKg, fmtMl, fmtNumber, fmtRelDate } from "./format";
import { describePortion, inferUnit, measureById, measuresFor } from "./household-measures";
import { cloneMealItems, mealEntry, MEAL_WINDOW_MINUTES } from "./meals";
import { AFTERNOON_SNACK, mealSchedule, MORNING_SNACK } from "./meal-schedule";
import { bodyNumbers } from "./space";
import { diarySchema } from "../types";
import { waterOfGoal } from "./water-entry";

export type MealAsk = Extract<ChatAsk, { kind: "refeicao" }>;
/** Id, instante e dia de quem grava: a conversa nunca lê o relógio. */
export interface ChatClock {
  now: Date;
  uid: () => string;
}

const lower = (text: string) => text.charAt(0).toLowerCase() + text.slice(1);
const cap = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
export const joinNames = (names: readonly string[]): string =>
  names.length <= 1 ? names.join("") : `${names.slice(0, -1).join(", ")} e ${names[names.length - 1]}`;

/** "Ovos mexidos, arroz e feijão": como a pessoa falou; do Diário, o nome da tabela. */
export function askNames(items: readonly (Pick<MealItem, "food"> & { said?: string })[]): string {
  const names = items.map(({ food, said }) => said ?? lower(friendlyName(food.name).label));
  return cap(joinNames([...new Set(names)]));
}
const mealAt = (category: string): string => mealPrep(category as BlockMeal) ?? `em ${lower(category)}`;
/** ", ontem" quando a pessoa contou de outro dia. */
const dayNote = (date: string, today: string): string => (date === today ? "" : `, ${fmtRelDate(date, today).toLowerCase()}`);

/** A pergunta, sempre com o que está no cartão agora (a correção feita ali já aparece nela). */
export function askQuestion(ask: ChatAsk, today: string, hideBody = false): string {
  switch (ask.kind) {
    case "refeicao":
      return `${askNames(ask.items)} ${mealAt(ask.category)}${dayNote(ask.date, today).replace(",", " de")}?${
        ask.missing.length ? ` Não achei ${joinNames(ask.missing)} na tabela.` : ""
      }`;
    case "agua":
      return `Foram mesmo ${fmtMl(ask.ml)} de água${dayNote(ask.date, today)}?`;
    case "medida":
      return hideBody ? "Posso anotar o peso que você contou?" : `Posso anotar ${fmtKg(ask.weight)}${dayNote(ask.date, today)}?`;
    case "gosto":
      return `${cap(ask.food)}: você não gosta ou tem alergia?`;
  }
}

/* ---------- as porções do prato ---------- */

/** O anel da porção no cartão: em medidas de casa quando o alimento tem uma; senão em gramas. */
export function askDial(item: MealItem): { value: number; min: number; max: number; step: number; gramsPer: number } {
  const unit = inferUnit(item.food, item.grams);
  const measure = measureById(item.food, unit) ?? measuresFor(item.food)[0] ?? null;
  if (!measure) return { value: item.grams, ...portionDial(item.grams), gramsPer: 1 };
  const step = measure.step;
  const value = Math.max(step, Math.round(item.grams / measure.grams / step) * step);
  return { value, min: step, max: Math.max(value * 2, measure.grams >= 50 ? 6 : 10), step, gramsPer: measure.grams };
}
/** "2 unidades", "4 colheres de sopa", "150 g"; "≈" quando a pessoa não disse a porção. */
export function askPortion(item: MealItem & { isGuess?: true }): string {
  const unit = inferUnit(item.food, item.grams);
  const measure = measureById(item.food, unit);
  return `${item.isGuess ? "≈ " : ""}${describePortion(measure ? item.grams / measure.grams : item.grams, measure)}`;
}
/** O desenho de cada alimento, na ordem dos itens; sem desenho conhecido, o da refeição. */
export const askArts = (ask: MealAsk): FoodArt[] => ask.items.map(({ food }) => foodArt(food) ?? slotArt(ask.category));
/** Proteína do prato, só da tabela; perfil sensível não recebe números. */
export function askProtein(ask: MealAsk, profile: Pick<Profile, "eatingDisorder" | "pregnancy">): number | null {
  if (isSensitive(profile)) return null;
  return Math.round(ask.items.reduce((sum, { food, grams }) => sum + (food.proteinPer100g * grams) / 100, 0));
}
/** Alimentos do prato que coincidem com a alergia declarada. */
export function askAllergens(ask: MealAsk, allergyDetails: string): string[] {
  const tokens = allergenTokens(allergyDetails);
  return ask.items
    .filter((item) => allergenIn(`${item.said ?? ""} ${item.food.name}`, tokens, "food"))
    .map(({ food }) => lower(friendlyName(food.name).label));
}

/* ---------- a hora do que foi contado ---------- */

const toMinutes = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));
/** Horário de quem não ligou o lanche, e o da ceia. */
const USUAL: Record<string, string> = { [MORNING_SNACK]: "10:00", [AFTERNOON_SNACK]: "16:00", Ceia: "22:00" };

/**
 * A hora do registro: a em que a pessoa contou, quando combina com a refeição; contada bem depois ("almocei" às 16h)
 * ou de outro dia, a da rotina dela.
 */
export function mealTimeTold(
  profile: Profile,
  category: string,
  told: { date: string; time: string },
  date: string,
): string {
  const usual = mealSchedule(profile).find((meal) => meal.category === category)?.time ?? USUAL[category] ?? told.time;
  if (date !== told.date) return usual;
  const late = toMinutes(told.time) - toMinutes(usual);
  return late > MEAL_WINDOW_MINUTES ? usual : told.time;
}

/* ---------- mudanças ---------- */

const withMessage = (state: AppState, id: string, change: (message: ChatMessage) => ChatMessage): AppState => ({
  ...state,
  messages: state.messages.map((m) => (m.id === id ? change(m) : m)),
});
const askOf = (state: AppState, id: string): ChatAsk | null => {
  const ask = state.messages.find((m) => m.id === id)?.turn?.ask;
  return ask?.status === "open" ? ask : null;
};

/** Água: entra com o volume exato, na hora em que foi contada. */
export function waterRecord(
  state: AppState,
  input: { ml: number; date: string; time: string },
  { now, uid }: ChatClock,
): { state: AppState; record: ChatRecord } | null {
  const at = now.toISOString();
  const entry = diarySchema.safeParse({
    id: uid(),
    userId: state.userId,
    date: input.date,
    time: input.time,
    createdAt: at,
    updatedAt: at,
    type: "agua",
    title: "Água",
    description: `Contado na conversa: ${fmtMl(input.ml)}`,
    amountMl: input.ml,
  });
  if (!entry.success || input.date > localDate(now)) return null;
  return {
    state: { ...state, diary: [...state.diary, entry.data] },
    record: { kind: "agua", id: entry.data.id, label: fmtMl(input.ml) },
  };
}

const NOTHING_AVOIDED = "Nada em especial";
const avoidedList = (text: string): string[] =>
  text
    .split(",")
    .map((part) => part.trim())
    .filter((part) => part && part !== NOTHING_AVOIDED);
const sameFood = (a: string, b: string) => a.localeCompare(b, "pt-BR", { sensitivity: "base" }) === 0;

/** Grava o que a pergunta mostrava, com a data e a hora em que a pessoa contou. null: não deu (dado recusado). */
function applyAsk(state: AppState, ask: ChatAsk, clock: ChatClock): { state: AppState; record: ChatRecord } | null {
  const today = localDate(clock.now);
  const { profile } = state;
  if (!profile) return null;
  switch (ask.kind) {
    case "agua":
      return waterRecord(state, ask, clock);
    case "refeicao": {
      const result = mealEntry({
        id: clock.uid(),
        userId: state.userId,
        date: ask.date,
        time: ask.time,
        category: ask.category,
        items: cloneMealItems(ask.items),
        now: clock.now.toISOString(),
        today,
      });
      return result.success
        ? {
            state: { ...state, diary: [...state.diary, result.entry] },
            record: { kind: "refeicao", id: result.entry.id, label: `${ask.category}, ${ask.time}` },
          }
        : null;
    }
    case "medida": {
      const earlier = state.measurements.find((m) => m.date === ask.date);
      const result = quickWeight(state, { id: clock.uid(), date: ask.date, weight: ask.weight, today });
      if (!result.success) return null;
      const saved = result.state.measurements.find((m) => m.date === ask.date)!;
      return {
        state: result.state,
        record: { kind: "medida", id: saved.id, label: fmtKg(ask.weight), ...(earlier ? { before: earlier.weight } : {}) },
      };
    }
    case "gosto": {
      const food = cap(ask.food);
      const list = avoidedList(profile.avoidedFoods);
      const next = list.some((item) => sameFood(item, food)) ? list : [...list, food];
      return {
        state: { ...state, profile: { ...profile, avoidedFoods: next.join(", ") } },
        record: { kind: "gosto", id: food.slice(0, 100), label: `Sem ${lower(food)}` },
      };
    }
  }
}

/** A frase do registro no histórico: é o que fica legível sem o desenho, e o que o agente lê depois. */
export function recordText(ask: ChatAsk, record: ChatRecord, today: string, hideBody = false): string {
  switch (ask.kind) {
    case "refeicao":
      return `Anotado: ${lower(askNames(ask.items))}, ${lower(ask.category)} às ${ask.time}${dayNote(ask.date, today)}.`;
    case "agua":
      return `Anotei ${record.label} de água.`;
    case "medida":
      return hideBody ? "Peso anotado." : `Anotei ${record.label}.`;
    case "gosto":
      return `Guardei: ${lower(ask.food)} fica fora das sugestões.`;
  }
}
/** O que acompanha um registro confirmado: quanto falta de proteína, para quem tem essa meta e pode ver. */
const gaugeOf = (state: AppState, ask: ChatAsk, today: string): Pick<ChatTurn, "gauge"> => {
  if (ask.date !== today) return {};
  if (ask.kind === "agua") return { gauge: "water" };
  return ask.kind === "refeicao" && canGauge(state, "protein", today) ? { gauge: "protein" } : {};
};

/** O "sim": grava e a própria pergunta vira o registro. Estado igual quando ela já foi respondida. */
export function confirmAsk(state: AppState, messageId: string, clock: ChatClock): AppState {
  const ask = askOf(state, messageId);
  const done = ask && applyAsk(state, ask, clock);
  if (!ask || !done) return state;
  const today = localDate(clock.now);
  const hideBody = bodyNumbers(state.profile!, today) === "hidden";
  return withMessage(done.state, messageId, (m) => ({
    ...m,
    text: recordText(ask, done.record, today, hideBody),
    turn: {
      ...m.turn,
      ask: { ...ask, status: "done" },
      records: [...(m.turn?.records ?? []), done.record],
      replies: undefined,
      ...gaugeOf(done.state, ask, today),
    },
  }));
}

/** O "não é isso": nada é gravado. */
export function dropAsk(state: AppState, messageId: string, text = "Certo, não anotei."): AppState {
  const ask = askOf(state, messageId);
  return ask
    ? withMessage(state, messageId, (m) => ({ ...m, text, turn: { ...m.turn, ask: { ...ask, status: "dropped" }, replies: undefined } }))
    : state;
}

export const ALLERGY_TEXT = "Alergia fica na sua anamnese, para valer em todas as sugestões. Abra e confira.";
/** "É alergia": a pergunta fecha sem gravar e aponta para a anamnese. */
export const askIsAllergy = (state: AppState, messageId: string): AppState => {
  const next = dropAsk(state, messageId, ALLERGY_TEXT);
  return next === state ? state : withMessage(next, messageId, (m) => ({ ...m, turn: { ...m.turn, go: "alergias" } }));
};

/** Correção feita no cartão (porção, alimento, refeição, peso): a pergunta continua aberta. */
export function editAsk(state: AppState, messageId: string, change: (ask: ChatAsk) => ChatAsk): AppState {
  const ask = askOf(state, messageId);
  if (!ask) return state;
  const next = change(ask);
  const { profile } = state;
  const today = localDate();
  return withMessage(state, messageId, (m) => ({
    ...m,
    text: askQuestion(next, today, profile ? bodyNumbers(profile, today) === "hidden" : false),
    turn: { ...m.turn, ask: next },
  }));
}

/** Outra refeição para o mesmo prato: a hora segue a regra de quando foi contado. */
export function withCategory(ask: MealAsk, category: string, profile: Profile, message: Pick<ChatMessage, "timestamp">): MealAsk {
  const at = new Date(message.timestamp);
  const told = { date: localDate(at), time: localTime(at) };
  return { ...ask, category, time: mealTimeTold(profile, category, told, ask.date) };
}

/* ---------- o que foi anotado ---------- */

/** O registro de onde ele mora; `null` quando saiu de lá (aqui ou no Diário). */
function recordEntry(state: AppState, record: ChatRecord): DiaryEntry | true | null {
  if (record.undone) return null;
  switch (record.kind) {
    case "agua":
    case "refeicao":
      return state.diary.find((entry) => entry.id === record.id) ?? null;
    case "medida":
      return state.measurements.some((m) => m.id === record.id) ? true : null;
    case "combinado":
      return state.habits.some((habit) => habit.id === record.id) ? true : null;
    case "lembrete":
      return true;
    case "gosto":
      return avoidedList(state.profile?.avoidedFoods ?? "").some((food) => sameFood(food, record.id)) ? true : null;
  }
}
export interface RecordRow {
  /** Ainda vale; desfeito aqui ou apagado no Diário, não. */
  isLive: boolean;
  label: string;
  /** Só na refeição: os alimentos desenhados. */
  arts: FoodArt[];
  /** Para o botão e o leitor de tela: "água, 400 ml". */
  spoken: string;
}
const RECORD_NAME: Record<ChatRecord["kind"], string> = {
  agua: "água",
  refeicao: "refeição",
  medida: "peso",
  combinado: "combinado",
  lembrete: "lembrete",
  gosto: "preferência",
};
/** A linha do registro com os dados de agora: um volume mudado no Diário aparece mudado aqui. */
export function recordRow(state: AppState, record: ChatRecord, today: string, hideBody = false): RecordRow {
  const entry = recordEntry(state, record);
  const label =
    record.kind === "medida" && hideBody
      ? "Peso anotado"
      : entry && entry !== true && entry.type === "agua"
        ? fmtMl(entry.amountMl ?? 0)
        : entry && entry !== true
          ? `${entry.categoryTag ?? entry.title}, ${entry.time}`
          : record.kind === "lembrete" && record.date && record.time
            ? `${record.label}, ${record.date === today ? "" : `${fmtRelDate(record.date, today).toLowerCase()} às `}${record.time}`
            : record.label;
  return {
    isLive: entry !== null,
    label,
    arts: entry && entry !== true && entry.type === "refeicao" ? mealArt([entry], 5) : [],
    spoken: `${RECORD_NAME[record.kind]}, ${label}`,
  };
}

/** "Desfazer" um registro da conversa: sai de onde está, e a conversa mostra que foi desfeito. */
export function undoRecord(state: AppState, messageId: string, index: number, now: Date): AppState {
  const record = state.messages.find((m) => m.id === messageId)?.turn?.records?.[index];
  if (!record || recordEntry(state, record) === null) return state;
  const mark = (s: AppState): AppState =>
    withMessage(s, messageId, (m) => ({
      ...m,
      turn: { ...m.turn, records: m.turn?.records?.map((r, i) => (i === index ? { ...r, undone: true as const } : r)) },
    }));
  switch (record.kind) {
    case "agua":
    case "refeicao":
      return mark({ ...state, diary: state.diary.filter((entry) => entry.id !== record.id) });
    case "combinado":
      return mark({ ...state, habits: state.habits.filter((habit) => habit.id !== record.id) });
    case "medida": {
      const measure = state.measurements.find((m) => m.id === record.id)!;
      if (record.before !== undefined) {
        const back = quickWeight(state, { id: measure.id, date: measure.date, weight: record.before, today: localDate(now) });
        return back.success ? mark(back.state) : state;
      }
      return mark(
        withMeasurements(
          state,
          state.measurements.filter((m) => m.id !== record.id),
          localDate(now),
        ),
      );
    }
    case "gosto": {
      const list = avoidedList(state.profile!.avoidedFoods).filter((food) => !sameFood(food, record.id));
      return mark({ ...state, profile: { ...state.profile!, avoidedFoods: list.join(", ") || NOTHING_AVOIDED } });
    }
    case "lembrete":
      return mark(state);
  }
}

/** O último registro da conversa que ainda vale: "desfaz" por escrito. */
export function lastRecord(state: AppState): { messageId: string; index: number } | null {
  for (let i = state.messages.length - 1; i >= 0; i--) {
    const { id, turn } = state.messages[i]!;
    const records = turn?.records ?? [];
    for (let index = records.length - 1; index >= 0; index--)
      if (recordEntry(state, records[index]!) !== null) return { messageId: id, index };
  }
  return null;
}

/* ---------- a pergunta que espera ---------- */

/** A pergunta aberta mais recente, de hoje ou de ontem: depois disso ela fica só na conversa. */
export function openAsk(state: AppState, today: string): { message: ChatMessage; ask: ChatAsk } | null {
  const since = shiftDate(today, -1);
  for (let i = state.messages.length - 1; i >= 0; i--) {
    const message = state.messages[i]!;
    const ask = message.turn?.ask;
    if (ask?.status === "open" && localDate(new Date(message.timestamp)) >= since) return { message, ask };
  }
  return null;
}

/** "Você contou às 12:31." */
export const askTold = (message: Pick<ChatMessage, "timestamp">, today: string): string => {
  const at = new Date(message.timestamp);
  const date = localDate(at);
  return `Você contou ${date === today ? "" : `${fmtRelDate(date, today).toLowerCase()} `}às ${localTime(at)}`;
};

/* ---------- quanto falta ---------- */

export type ChatGauge = NonNullable<ChatTurn["gauge"]>;
/** Dá para desenhar: há meta, e o perfil pode ver este número. */
export function canGauge(state: AppState, gauge: ChatGauge, today: string): boolean {
  const { profile } = state;
  if (!profile || dailyTargets(state, today)[gauge] === null) return false;
  if (gauge === "water") return profile.fluidRestriction !== "sim";
  return !isCalmOn(profile, today) && !(gauge === "calories" && profile.hideCalories);
}
export interface GaugeView {
  percent: number;
  /** "850 de 2.000 ml", "52 de 110 g". */
  label: string;
  /** "faltam 1.150 ml" ou null quando a meta chegou. */
  left: string | null;
}
const GAUGE_UNIT: Record<ChatGauge, string> = { water: "ml", protein: "g", calories: "kcal" };
/** A barra de quanto falta hoje, com os registros de agora; null quando não dá para mostrar. */
export function gaugeView(state: AppState, gauge: ChatGauge, today: string): GaugeView | null {
  if (!canGauge(state, gauge, today)) return null;
  const goal = dailyTargets(state, today)[gauge]!;
  const value = Math.round(totalsFor(state.diary, today)[gauge]);
  const left = Math.round(goal) - value;
  return {
    percent: Math.min(100, Math.max(0, (value / goal) * 100)),
    label: gauge === "water" ? waterOfGoal(value, goal) : `${fmtNumber(value)} de ${fmtNumber(goal)} ${GAUGE_UNIT[gauge]}`,
    left: left > 0 ? `faltam ${fmtNumber(left)} ${GAUGE_UNIT[gauge]}` : null,
  };
}
