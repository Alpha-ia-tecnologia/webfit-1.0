import type { PhosphorName } from "../design/phosphor";
import type { AppState, DiaryEntry, Profile } from "../types";
import { adjustmentView } from "./balance-explain";
import { latestDailyComment } from "./daily-comment";
import { dayInsight, insightTitle, isCalmOn, type DayInsight } from "./day";
import { dayPeriod, mealWord, shortFoodName } from "./diary-day";
import { dailyTargets, localDate, localTime, totalsFor } from "./domain";
import { fmtNumber } from "./format";
import { intakeAlert } from "./intake-alert";
import { mealSchedule } from "./meal-schedule";
import { activeSignals } from "./signals";
import { QUICK_WATER_ML } from "./water-entry";

/**
 * O agente ao longo do dia: o que o balão diz agora, a resposta de um toque e o que ele comenta logo depois de um
 * registro. Tudo calculado no aparelho, sem gastar pedidos à IA. Funções puras, usadas por web e app.
 */

/** Os três pontos antes de digitar, o passo de cada letra e o teto de uma fala comprida. */
export const TALK_TIMING = { dotsMs: 620, letterMs: 24, maxTypingMs: 1500, reactionMs: 2800 } as const;
/** Fora do Hoje, o balão espera a tela assentar e se recolhe sozinho. */
export const PEEK_TIMING = { waitMs: 1400, stayMs: 8000 } as const;
/** O registro só é comentado enquanto ainda é novidade. */
const FRESH_MINUTES = 10;
/** Antes disso, a próxima refeição do plano ainda não é assunto. */
const AHEAD_MINUTES = 150;

const minutesOf = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));

/** Quanto tempo cada letra fica: frases longas digitam mais depressa, para ninguém esperar. */
export const letterDelay = (length: number): number =>
  Math.min(TALK_TIMING.letterMs, TALK_TIMING.maxTypingMs / Math.max(1, length));

/** A voz do dia (dayInsight) com tudo o que ela lê do estado. */
export function todayInsight(state: AppState, now: Date): DayInsight {
  const date = localDate(now);
  const goals = dailyTargets(state, date);
  return dayInsight({
    profile: state.profile!,
    totals: totalsFor(state.diary, date),
    goals: { water: goals.water, protein: goals.protein },
    habits: state.habits.filter((h) => h.createdDate <= date),
    meals: state.diary
      .filter((e) => e.date === date && e.type === "refeicao")
      .sort((a, b) => a.time.localeCompare(b.time)),
    pantry: state.pantry,
    date,
    time: localTime(now),
    // Caneta: poucos dias seguidos com pouca comida ou pouca proteína (nunca para perfis calmos).
    intakeAlert: intakeAlert(state, date),
    comment: latestDailyComment(state, date),
    signals: activeSignals(state, date, "hoje"),
    adjustment: {
      adjustment: goals.adjustment,
      proteinBoost: goals.proteinBoost,
      note: goals.adjustmentNote,
      view: adjustmentView(goals),
    },
  });
}

/** A próxima refeição do plano: o tipo e os alimentos como o plano os escreve. */
export interface GuideMenu {
  category: string;
  foods: readonly string[];
}

/** O que a resposta de um toque faz: anotar a refeição do plano, abrir o registro ou a ação da frase. */
export type GuideReplyKind = "eat" | "meal" | "insight";
export interface GuideReply {
  kind: GuideReplyKind;
  label: string;
  icon: PhosphorName;
}
export interface GuideTalk {
  /** Muda quando o assunto muda: é o que faz o balão digitar de novo. */
  key: string;
  text: string;
  /** Para onde o balão olha na mesa: os alimentos apagados ou o copo. */
  about: "food" | "water" | null;
  replies: GuideReply[];
}

const EAT: GuideReply = { kind: "eat", label: "Comi isso", icon: "check" };
const MENU_MAX = 4;
/** Os alimentos do plano dentro de uma frase: "arroz, feijão, frango e salada"; acima de quatro, "… e mais 2". */
export function menuText(foods: readonly string[]): string {
  const names = [...new Set(foods.map((food) => shortFoodName(food).toLowerCase()))];
  const shown = names.length > MENU_MAX ? names.slice(0, MENU_MAX - 1) : names;
  const rest = names.length - shown.length;
  if (rest) return `${shown.join(", ")} e mais ${rest}`;
  return shown.length > 1 ? `${shown.slice(0, -1).join(", ")} e ${shown.at(-1)}` : (shown[0] ?? "");
}
/** Termina a frase com um ponto só ("…" já fecha). */
const closed = (text: string) => (/[.…!?]$/.test(text) ? text : `${text}.`);

const REPLY_ICON: Record<NonNullable<DayInsight["action"]>["kind"], PhosphorName> = {
  water: "drop",
  meal: "forkKnife",
  habit: "check",
  chat: "chatCircle",
  agent: "chatCircle",
};

/**
 * O que o balão do Hoje diz agora. O recado do agente, o alerta e os sinais mantêm a própria frase; o passo comum ganha
 * o cardápio do plano. Com o dia em branco, o cumprimento vem junto do primeiro passo.
 */
export function guideTalk({
  insight,
  profile,
  time,
  isBlank,
  firstName,
  mealCategory,
  menu,
}: {
  insight: DayInsight;
  profile: Profile;
  time: string;
  isBlank: boolean;
  firstName: string;
  /** Refeição que cabe neste horário. */
  mealCategory: string;
  menu: GuideMenu | null;
}): GuideTalk {
  const dishes = menu?.foods.length ? menuText(menu.foods) : null;
  if (isBlank) {
    const hello = `${dayPeriod(time).greeting}, ${firstName}.`;
    return dishes
      ? { key: `oi:${menu!.category}`, text: closed(`${hello} ${menu!.category}: ${dishes}`), about: "food", replies: [EAT] }
      : {
          key: `oi:${mealCategory}`,
          text: hello,
          about: "food",
          replies: [{ kind: "meal", label: `Registrar ${mealWord(mealCategory)}`, icon: "forkKnife" }],
        };
  }
  const { action } = insight;
  const own: GuideReply[] = action
    ? [
        {
          kind: "insight",
          label: action.kind === "water" ? `${fmtNumber(action.ml)} ml` : action.label,
          icon: REPLY_ICON[action.kind],
        },
      ]
    : [];
  const title = insightTitle(insight);
  if (insight.source === "insight" && dishes) {
    if (action?.kind === "meal" && action.label === `Registrar ${mealWord(menu!.category)}`)
      return {
        key: `refeicao:${menu!.category}`,
        text: closed(`${title} No plano: ${dishes}`),
        about: "food",
        replies: [EAT, { kind: "insight", label: "Outra coisa", icon: "forkKnife" }],
      };
    // Nada pendente agora: o agente adianta o que vem, com a hora da pessoa.
    const at = mealSchedule(profile).find((meal) => meal.category === menu!.category)?.time;
    const wait = at ? minutesOf(at) - minutesOf(time) : -1;
    if (insight.domain === "neutral" && at && wait >= 0 && wait <= AHEAD_MINUTES)
      return { key: `vem:${menu!.category}`, text: closed(`${menu!.category} às ${at}: ${dishes}`), about: "food", replies: [EAT] };
  }
  return {
    key: `${insight.source}:${title}`,
    text: title,
    about: action?.kind === "water" ? "water" : action?.kind === "meal" ? "food" : null,
    replies: own,
  };
}

/** Um comentário curto sobre o que a pessoa acabou de registrar. */
export interface GuideReaction {
  key: string;
  text: string;
}

/**
 * O comentário de um registro novo de hoje; null quando já é antigo. Perfil calmo (gestação, transtorno alimentar,
 * menor de idade) e restrição de líquidos não ouvem números.
 */
export function reactionTo(state: AppState, entry: DiaryEntry, now: Date): GuideReaction | null {
  const profile = state.profile!;
  const today = localDate(now);
  if (entry.date !== today || Math.abs(minutesOf(localTime(now)) - minutesOf(entry.time)) > FRESH_MINUTES) return null;
  const key = `feito:${entry.id}`;
  const isCalm = isCalmOn(profile, today);
  const goals = dailyTargets(state, today);
  const totals = totalsFor(state.diary, today);
  const left = (goal: number | null, done: number, unit: string, full: string) =>
    goal === null ? "" : done >= goal ? ` ${full}` : ` Faltam ${fmtNumber(Math.max(1, Math.round(goal - done)))} ${unit}.`;
  if (entry.type === "agua") {
    if (isCalm || profile.fluidRestriction === "sim") return { key, text: "Água anotada." };
    const ml = fmtNumber(entry.amountMl ?? QUICK_WATER_ML);
    return { key, text: `Mais ${ml} ml.${left(goals.water, totals.water, "ml", "A água de hoje está completa.")}` };
  }
  if (entry.type === "refeicao") {
    const protein = Math.round(totalsFor([entry], today).protein);
    if (isCalm || protein <= 0) return { key, text: "Anotado. Bom apetite!" };
    return {
      key,
      text: `Anotado: ${fmtNumber(protein)} g de proteína.${left(goals.protein, totals.protein, "g hoje", "A meta de hoje está feita.")}`,
    };
  }
  if (entry.type === "bem_estar") return { key, text: "Anotado. Obrigado por contar." };
  return null;
}

/** Os registros de hoje, para saber qual deles é novo. */
export const todayEntries = (state: AppState, today: string): DiaryEntry[] => state.diary.filter((e) => e.date === today);

/**
 * O que o agente tem a dizer para quem está em outra tela: só um passo na hora (refeição, água ou combinado), nunca
 * um recado que pode esperar. null quando não há nada na hora.
 */
export function peekTalk(state: AppState, now: Date): { key: string; text: string } | null {
  const insight = todayInsight(state, now);
  const { action } = insight;
  if (insight.source !== "insight" || !action || !(action.kind === "meal" || action.kind === "water" || action.kind === "habit"))
    return null;
  const what = action.kind === "habit" ? action.habitId : action.kind === "meal" ? action.label : String(insight.headline);
  return { key: `${localDate(now)}:${action.kind}:${what}`, text: insightTitle(insight) };
}
