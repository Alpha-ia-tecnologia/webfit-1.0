import type { Profile } from "../types";
import { goalsFor, localDate } from "./domain";
import { fmtNumber } from "./format";

/** Quanto a caneta muda a meta: menos calorias, mais proteína; null sem caneta, com meta manual ou sem diferença. */
export interface PenEffect {
  calories: number;
  protein: number;
}
export function penEffect(profile: Profile, date = localDate()): PenEffect | null {
  if (profile.weightLossPen !== "sim") return null;
  const mine = goalsFor(profile, date);
  const without = goalsFor({ ...profile, weightLossPen: "nao" }, date);
  const change = (key: "calories" | "protein") =>
    mine[key] === null || without[key] === null ? 0 : Math.round(mine[key]! - without[key]!);
  const effect = { calories: Math.min(0, change("calories")), protein: Math.max(0, change("protein")) };
  return effect.calories || effect.protein ? effect : null;
}
/** "Com a caneta: menos 110 kcal e mais 46 g de proteína"; sem as calorias quando estão ocultas. */
export function penEffectText({ calories, protein }: PenEffect, hideCalories: boolean): string | null {
  const parts = [
    calories && !hideCalories ? `menos ${fmtNumber(-calories)} kcal` : "",
    protein ? `mais ${fmtNumber(protein)} g de proteína` : "",
  ].filter(Boolean);
  return parts.length ? `Com a caneta: ${parts.join(" e ")}` : null;
}
