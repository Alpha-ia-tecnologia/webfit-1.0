/**
 * As opções de refeição do agente como pratos que se passam para o lado: o que vai desenhado em cada um, a porção que
 * a borda gira e o que sobra do dia. Só conta, sem DOM: a web e o app desenham a partir daqui.
 */
import type { MealOption, PlannedItem } from "./agent-blocks";
import { artOfEmoji, foodArt, slotArt, type FoodArt } from "./food-art";
import { fmtNumber } from "./format";
import { defaultPortion, fmtQty } from "./household-measures";
import { MAX_ITEM_GRAMS } from "./meals";
import { macroEstimate, type EstimateSource, type ResolvedItem } from "./taco-match";

/** A porção na borda do prato: de meia a duas, de meia em meia. */
export const TURN_PORTION = { min: 0.5, max: 2, step: 0.5 } as const;

/** "½ porção", "1 porção", "1½ porção", "2 porções". */
export const portionLabel = (portion: number): string => `${fmtQty(portion)} ${portion < 2 ? "porção" : "porções"}`;

/** Quantos desenhos cabem no prato sem encostar na borda. */
const ARTS_MAX = 5;

/** Os alimentos do prato, sem repetir desenho; sem nenhum conhecido, o emoji da opção ou o da refeição. */
export function turnArts(option: Pick<MealOption, "emoji">, resolved: readonly ResolvedItem[], meal: string): FoodArt[] {
  const arts = new Set<FoodArt>();
  for (const { food, status } of resolved) {
    const art = food && status === "ok" ? foodArt(food) : null;
    if (art) arts.add(art);
  }
  return arts.size ? [...arts].slice(0, ARTS_MAX) : [artOfEmoji(option.emoji.trim()) ?? slotArt(meal)];
}

/** Os itens na porção escolhida; uma porção inteira devolve o que o agente sugeriu, sem arredondar. */
export function portionItems(resolved: readonly ResolvedItem[], portion: number): PlannedItem[] {
  return resolved.map(({ item, food }) => {
    if (portion === 1) return item;
    const grams = item.gramas ?? (food ? defaultPortion(food).grams : null);
    return grams === null
      ? item
      : { ...item, gramas: Math.min(MAX_ITEM_GRAMS, Math.max(1, Math.round(grams * portion))) };
  });
}

export interface TurnLine {
  name: string;
  /** "120 g"; a medida de casa quando o agente não deu gramas; null no perfil sensível. */
  amount: string | null;
}
/** O verso do prato: cada alimento e quanto, na porção escolhida. */
export function turnLines(items: readonly PlannedItem[], sensitive: boolean): TurnLine[] {
  return items.map((item) => ({
    name: item.alimento.trim(),
    amount: sensitive ? null : item.gramas !== null ? `${fmtNumber(item.gramas)} g` : item.medidaCaseira.trim() || null,
  }));
}

export interface TurnFacts {
  kcal: number | null;
  protein: number | null;
  /** Algum item ficou fora da conta: a tela escreve "≈". */
  isPartial: boolean;
  source: EstimateSource;
}
/** kcal e proteína da porção, só da tabela de alimentos e das gramas; perfil sensível não recebe números. */
export function turnFacts(
  resolved: readonly ResolvedItem[],
  portion: number,
  { sensitive, hideCalories }: { sensitive: boolean; hideCalories: boolean },
): TurnFacts {
  const { kcal, protein, isPartial, source } = macroEstimate(resolved);
  const scaled = (n: number | null) => (n === null ? null : Math.round(n * portion));
  return {
    kcal: sensitive || hideCalories ? null : scaled(kcal),
    protein: sensitive ? null : scaled(protein),
    isPartial,
    source,
  };
}

/** "sobram 435" ou "120 a mais": o dia depois deste prato; null sem meta ou sem conta. */
export function turnLeft(kcal: number | null, left: number | null): string | null {
  if (kcal === null || left === null) return null;
  const rest = Math.round(left - kcal);
  return rest >= 0 ? `sobram ${fmtNumber(rest)}` : `${fmtNumber(-rest)} a mais`;
}

/** Alimentos que coincidem com a alergia declarada. */
export const turnAllergens = (resolved: readonly ResolvedItem[]): string[] =>
  resolved.filter((entry) => entry.status === "allergen").map((entry) => entry.item.alimento.trim().toLowerCase());
