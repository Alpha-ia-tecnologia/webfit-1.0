/**
 * Os alimentos que a mesa oferece a quem ainda não tem costume registrado, e os pratos do plano alimentar. Usa a tabela
 * de alimentos (~200 KB): a web só baixa quando a mesa já apareceu.
 */
import type { BlockMeal } from "./agent-blocks";
import type { FoodItem, MealItem, Profile } from "../types";
import { allergenIn, allergenTokens } from "./allergens";
import { shiftDate } from "./dates";
import { SLOT_CATEGORY, type DietMeal, type DietPlanV2 } from "./diet-plan";
import { CATALOG_FOODS } from "./food-catalog";
import { normalize } from "./food-search";
import { defaultPortion } from "./household-measures";
import { ideaOf, type TableIdea } from "./one-table";
import { planAnchor, planForDay, plannedAction } from "./diet-week";

const RICE = "taco-3";
const BEANS = "taco-561";
const CHICKEN = "taco-410";
const LETTUCE = "taco-78";
const BEEF = "taco-346";
const FISH = "tbca-BRC0486E";
const POTATO = "taco-91";
const TOMATO = "taco-157";
const BREAD = "taco-53";
const EGG = "taco-488";
const BANANA = "taco-179";
const PAPAYA = "taco-226";
const APPLE = "taco-222";
const ORANGE = "taco-208";
const CHEESE = "taco-461";
const COFFEE = "taco-471";
const YOGURT = "taco-448";
const NUTS = "taco-589";
const PASTA = "tbca-BRC0116A";

const MAIN = [RICE, BEANS, CHICKEN, LETTUCE, FISH, POTATO, TOMATO, EGG, BEEF, PASTA];
const SNACK = [BANANA, YOGURT, APPLE, CHEESE, NUTS, ORANGE, PAPAYA, BREAD];
const STARTERS: Record<string, readonly string[]> = {
  "Café da manhã": [BREAD, EGG, BANANA, COFFEE, CHEESE, PAPAYA, YOGURT, APPLE],
  Almoço: MAIN,
  Jantar: [RICE, CHICKEN, LETTUCE, EGG, POTATO, BEANS, FISH, TOMATO, PASTA],
};
const MEAT = new Set([CHICKEN, BEEF, FISH]);
const ANIMAL = new Set([...MEAT, EGG, CHEESE, YOGURT]);

type Tastes = Pick<Profile, "allergyDetails" | "avoidedFoods" | "diet">;
const catalog = new Map(CATALOG_FOODS.map((food) => [food.id, food]));

/** Alimentos comuns da refeição, sem o que a pessoa não come: alergia, o que evita e dieta sem carne. */
export function starterFoods(category: string, { allergyDetails, avoidedFoods, diet }: Tastes): { food: FoodItem; grams: number }[] {
  const tokens = allergenTokens(allergyDetails);
  const avoided = avoidedFoods
    .split(/[,;\n]/)
    .map((word) => normalize(word.trim()))
    .filter((word) => word.length > 2);
  const isOut = /vegan/i.test(diet) ? ANIMAL : /vegetarian/i.test(diet) ? MEAT : null;
  return (STARTERS[category] ?? SNACK).flatMap((id) => {
    const food = catalog.get(id);
    if (!food || isOut?.has(id) || allergenIn(food.name, tokens, "food")) return [];
    const name = normalize(food.name);
    if (avoided.some((word) => name.includes(word))) return [];
    return [{ food, grams: defaultPortion(food).grams }];
  });
}

/** Os pratos que o plano traz para uma refeição, um por dia da semana, só os que dá para registrar inteiros. */
export function planIdeas(
  days: readonly { plan: Pick<DietPlanV2, "refeicoes"> }[],
  category: string,
  allergyDetails: string,
): TableIdea[] {
  return days.flatMap(({ plan }, day) => {
    const meal = plan.refeicoes.find((m) => SLOT_CATEGORY[m.slot] === category);
    const items = meal ? plannedItems(category as BlockMeal, meal.itens, allergyDetails) : null;
    return items ? [ideaOf(`plano-${day}`, category, items)] : [];
  });
}

/** Os alimentos de uma refeição do plano com a porção; null quando algum não está na tabela ou é alergia declarada. */
export function plannedItems(
  category: BlockMeal,
  itens: Parameters<typeof plannedAction>[1],
  allergyDetails: string,
): MealItem[] | null {
  const action = plannedAction(category, itens, { allergyDetails });
  return action.kind === "log" ? action.items : null;
}

/** O que a tabela de alimentos traz para a mesa. */
export interface TableSupply {
  category: string;
  starters: { food: FoodItem; grams: number }[];
  ideas: TableIdea[];
  /** A refeição do plano para agora e como o plano escreve cada alimento. */
  offer: { category: string; items: readonly MealItem[]; foods: string[]; meal: DietMeal } | null;
}
const NO_SWAPS = {};
const WEEK = 7;

/** Os alimentos comuns de `category`, os pratos do plano na próxima refeição (`planCategory`) e a que o agente oferece. */
export function tableSupply({
  category,
  planCategory,
  plan,
  createdAt,
  todayPlan,
  today,
  tastes,
}: {
  category: string;
  /** A próxima refeição do dia, quando há um plano em dia; null sem plano. */
  planCategory: string | null;
  plan: DietPlanV2 | null;
  createdAt: string | undefined;
  /** O plano com as trocas de hoje. */
  todayPlan: DietPlanV2 | null;
  today: string;
  tastes: Tastes;
}): TableSupply {
  const { allergyDetails } = tastes;
  const starters = starterFoods(category, tastes);
  if (!plan || !createdAt || !planCategory) return { category, starters, ideas: [], offer: null };
  const anchor = planAnchor(createdAt);
  const days = Array.from({ length: WEEK }, (_, i) =>
    planForDay(plan, { anchor, date: shiftDate(today, i), allergyDetails, extra: NO_SWAPS }),
  );
  const meal = todayPlan?.refeicoes.find((m) => SLOT_CATEGORY[m.slot] === planCategory);
  const action = meal && plannedAction(SLOT_CATEGORY[meal.slot], meal.itens, { allergyDetails });
  return {
    category,
    starters,
    ideas: planIdeas(days, planCategory, allergyDetails),
    offer:
      meal && action
        ? {
            category: planCategory,
            items: action.kind === "log" ? action.items : (action.preset.items ?? []),
            foods: meal.itens.map((item) => item.alimento),
            meal,
          }
        : null,
  };
}
