import { activityReadingSchema, type ActivityReading, type AppState, type Profile } from "../types";
import { isCalmOn } from "./day";
import { shiftDate } from "./dates";
import { fmtNumber } from "./format";

/**
 * Relógio: as kcal ativas que a pessoa leu no relógio, uma leitura por dia, digitada à mão. É só um registro:
 * a meta estimada já conta o exercício da anamnese, então somar a leitura contaria o mesmo exercício duas vezes.
 */

export const MAX_ACTIVE_KCAL = 5000;
/** Leituras com menos dias que isto não viram média. */
const MIN_DAYS_FOR_AVERAGE = 3;
const AVERAGE_DAYS = 7;

export const ACTIVITY_COPY = {
  title: "Relógio",
  sheetTitle: "Kcal do relógio",
  field: "Kcal ativas no dia",
  hint: "Use o número de calorias ativas (ou de movimento), não o total do dia, que inclui o corpo em repouso.",
  separate: "Fica separado da sua meta, para o mesmo exercício não contar duas vezes.",
  invalid: `Digite um número inteiro entre 1 e ${fmtNumber(MAX_ACTIVE_KCAL)}.`,
  future: "A data não pode estar no futuro.",
  saved: "Leitura do relógio salva.",
  removed: "Leitura do relógio excluída.",
  restored: "Leitura do relógio restaurada.",
} as const;

export const readingFor = (readings: readonly ActivityReading[], date: string): ActivityReading | null =>
  readings.find((r) => r.date === date) ?? null;

/** "370", " 1.250 " → número inteiro de 1 a 5.000; o resto → null. */
export function parseActiveKcal(text: string): number | null {
  const trimmed = text.trim();
  if (!/^(\d{1,4}|\d\.\d{3})$/.test(trimmed)) return null;
  const value = Number(trimmed.replace(".", ""));
  return value >= 1 && value <= MAX_ACTIVE_KCAL ? value : null;
}

/** Grava a leitura do dia no lugar da anterior (nunca soma: o relógio já mostra o acumulado). */
export function saveReading(state: AppState, date: string, activeKcal: number, now: string): AppState {
  const reading = activityReadingSchema.parse({ date, activeKcal, updatedAt: now });
  const others = state.activityReadings.filter((r) => r.date !== date);
  return { ...state, activityReadings: [...others, reading].sort((a, b) => a.date.localeCompare(b.date)) };
}

export const removeReading = (state: AppState, date: string): AppState => ({
  ...state,
  activityReadings: state.activityReadings.filter((r) => r.date !== date),
});

/** Média dos dias com leitura entre os últimos 7, com pelo menos três deles; senão null. */
export function averageReading(readings: readonly ActivityReading[], today: string): number | null {
  const from = shiftDate(today, 1 - AVERAGE_DAYS);
  const recent = readings.filter((r) => r.date >= from && r.date <= today);
  if (recent.length < MIN_DAYS_FOR_AVERAGE) return null;
  return Math.round(recent.reduce((sum, r) => sum + r.activeKcal, 0) / recent.length);
}

/**
 * O cartão só existe com calorias à vista e fora dos perfis calmos (transtorno alimentar, gestação, menores):
 * contar gasto não ajuda nesses casos.
 */
export const showsActivity = (
  profile: Pick<Profile, "hideCalories" | "eatingDisorder" | "pregnancy" | "birthDate">,
  today: string,
): boolean => !profile.hideCalories && !isCalmOn(profile, today);

export interface ActivityCard {
  reading: ActivityReading | null;
  /** Nome da linha para o leitor de tela: o que o toque faz e, com leitura, o número do dia e a média. */
  label: string;
}

export function activityCard(readings: readonly ActivityReading[], today: string): ActivityCard {
  const reading = readingFor(readings, today);
  const average = averageReading(readings, today);
  const averageText = average === null ? "" : ` · média de ${fmtNumber(average)} em 7 dias`;
  return {
    reading,
    label: reading
      ? `Editar a leitura do relógio: ${fmtNumber(reading.activeKcal)} kcal ativas hoje${averageText}`
      : "Registrar a leitura do relógio",
  };
}
