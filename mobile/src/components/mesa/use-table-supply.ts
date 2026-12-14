import { useMemo } from "react";
import { tableSupply, type TableSupply } from "@shared/lib/table-foods";
import { localDate } from "@shared/lib/domain";
import type { TableOffer } from "@shared/lib/use-table";
import { usePlanMealEat, useStructuredPlan, useTodayPlan } from "@/components/dieta/use-planned-meal";
import { useApp } from "@/state/app-context";

export type Supply = Omit<TableSupply, "offer"> & { offer: (TableOffer & { foods: string[] }) | null };

/** Os alimentos comuns desta refeição, os pratos do plano e a refeição planejada (TableFoods do web). */
export function useTableSupply(category: string, planCategory: string | null): Supply {
  const { state } = useApp();
  const { allergyDetails, avoidedFoods, diet } = state.profile!;
  const plan = useStructuredPlan();
  const todayPlan = useTodayPlan();
  const createdAt = state.dietPlan?.createdAt;
  const today = localDate();
  const eat = usePlanMealEat();
  return useMemo(() => {
    const supply = tableSupply({ category, planCategory, plan, createdAt, todayPlan, today, tastes: { allergyDetails, avoidedFoods, diet } });
    const { offer } = supply;
    return { ...supply, offer: offer && { ...offer, eat: () => eat(offer.meal) } };
  }, [category, planCategory, plan, createdAt, todayPlan, today, allergyDetails, avoidedFoods, diet, eat]);
}
