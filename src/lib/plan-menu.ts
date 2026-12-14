import type { AppState } from "../types";
import { SLOT_CATEGORY } from "./diet-plan";
import { planAnchor, planForDay } from "./diet-week";
import { menuText } from "./guide";
import type { MenuOf } from "./reminder-plan";

/**
 * O cardápio que o plano da pessoa tem para cada refeição de cada dia, para o aviso do celular chegar dizendo o que é
 * ("Arroz, feijão e frango"). Sem plano estruturado, undefined: os avisos ficam como sempre. Depende da tabela TACO,
 * por isso só o aplicativo, que a leva no pacote, usa.
 */
export function planMenus({ dietPlan, profile }: Pick<AppState, "dietPlan" | "profile">): MenuOf | undefined {
  const plan = dietPlan?.structured;
  if (!plan) return undefined;
  const anchor = planAnchor(dietPlan.createdAt);
  const days = new Map<string, Map<string, string>>();
  const menusOf = (date: string) => {
    const known = days.get(date);
    if (known) return known;
    const day = planForDay(plan, { anchor, date, allergyDetails: profile?.allergyDetails ?? "" });
    const menus = new Map(
      day.plan.refeicoes
        .filter(({ itens }) => itens.length)
        .map(({ slot, itens }) => [SLOT_CATEGORY[slot] as string, menuText(itens.map((item) => item.alimento))]),
    );
    days.set(date, menus);
    return menus;
  };
  return (category, date) => menusOf(date).get(category) ?? null;
}
