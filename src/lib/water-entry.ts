import type { DiaryEntry } from "../types";
import { fmtNumber } from "./format";

/** Um copo: o volume do botão de um toque. */
export const QUICK_WATER_ML = 250;

/** O copo desenhado na folha "Registrar água": acima disso ele aparece cheio. */
export const GLASS_ML = 750;

/** "Segure para encher": quanto entra por passo, o intervalo entre eles e a espera que separa segurar de tocar. */
export const POUR_STEP_ML = 10;
export const POUR_TICK_MS = 50;
export const POUR_DELAY_MS = 200;

/** Parte do copo com água, de 0 a 1. */
export const glassLevel = (ml: number): number =>
  Number.isFinite(ml) ? Math.min(1, Math.max(0, ml / GLASS_ML)) : 0;

/** O volume no próximo passo enquanto a pessoa segura o botão; para na borda do copo. */
export const pourNext = (ml: number): number => Math.min(GLASS_ML, ml + POUR_STEP_ML);

/** "850 de 2.000 ml"; sem meta, "850 ml". */
export const waterOfGoal = (ml: number, goalMl: number | null): string =>
  goalMl !== null && goalMl > 0 ? `${fmtNumber(ml)} de ${fmtNumber(goalMl)} ml` : `${fmtNumber(ml)} ml`;

/**
 * O total do dia depois de salvar o volume digitado, numa frase para o leitor de tela (na tela, o copo mostra
 * a conta). Ao editar um registro, o volume antigo sai da conta. Volume vazio ou inválido: null.
 */
export function waterPreview({
  diary,
  date,
  today,
  amountMl,
  entryId,
  goalMl,
}: {
  diary: readonly DiaryEntry[];
  date: string;
  today: string;
  amountMl: number;
  entryId?: string;
  goalMl: number | null;
}): string | null {
  if (!Number.isInteger(amountMl) || amountMl <= 0) return null;
  const beforeMl = diary
    .filter((e) => e.type === "agua" && e.date === date && e.id !== entryId)
    .reduce((sum, e) => sum + (e.amountMl ?? 0), 0);
  return `Ao salvar, o total de ${date === today ? "hoje" : "água desse dia"} fica em ${waterOfGoal(beforeMl + amountMl, goalMl)}.`;
}
