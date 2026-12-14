import { useEffect, useMemo } from "react";
import { useApp } from "../../lib/context";
import { localDate } from "../../lib/dates";
import { tableSupply, type TableSupply } from "../../lib/table-foods";
import type { TableOffer } from "../../lib/use-table";
import { usePlanMealEat, useStructuredPlan, useTodayPlan } from "../usePlannedMeal";

export type Supply = Omit<TableSupply, "offer"> & { offer: (TableOffer & { foods: string[] }) | null };

/**
 * Busca os alimentos comuns desta refeição, os pratos do plano e a refeição planejada. Não desenha nada: fica num
 * arquivo à parte, sob demanda, porque depende da tabela de alimentos (~200 KB).
 */
export function TableFoods({
  category,
  planCategory,
  onChange,
}: {
  category: string;
  /** A próxima refeição do dia, quando há um plano em dia; null sem plano. */
  planCategory: string | null;
  onChange: (supply: Supply) => void;
}) {
  const { state } = useApp();
  const { allergyDetails, avoidedFoods, diet } = state.profile!;
  const plan = useStructuredPlan();
  const todayPlan = useTodayPlan();
  const createdAt = state.dietPlan?.createdAt;
  const today = localDate();
  const eat = usePlanMealEat();
  const supply = useMemo(
    () => tableSupply({ category, planCategory, plan, createdAt, todayPlan, today, tastes: { allergyDetails, avoidedFoods, diet } }),
    [category, planCategory, plan, createdAt, todayPlan, today, allergyDetails, avoidedFoods, diet],
  );
  useEffect(() => {
    const { offer } = supply;
    onChange({ ...supply, offer: offer && { ...offer, eat: () => eat(offer.meal) } });
    // `eat` é refeito a cada desenho, sempre igual para a mesma refeição.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [onChange, supply]);
  return null;
}
