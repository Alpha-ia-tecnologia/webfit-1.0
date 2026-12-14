/** Face do Meu espaço: a meta de água em copos, o que o app sabe da pessoa em ícones e os atalhos. Web e app. */
import type { PhosphorName } from "../design/phosphor";
import type { AppState, Profile } from "../types";
import { appointmentSpeech, dateBlock, splitAppointments } from "./appointments";
import { careItemsOf } from "./conditions";
import { goalsFor, localDate, localTime } from "./domain";
import { foodArt, type FoodArt } from "./food-art";
import { fmtNumber, fmtWater, plural } from "./format";
import { GLASS_ML, MAX_WATER_ML } from "./goal-editor";
import { healthMosaic } from "./profile-summary";
import { canAdjustGoals } from "./space";
import { shouldShowTreatment } from "./treatment";

// ---------- Água ----------
/** Copos à vista (4 L); uma meta maior mostra quantos precisar. */
const CUPS = 16;
/** 500 ml: o mesmo mínimo da folha "Ajustar metas". */
export const CUPS_MIN = 2;

export interface WaterCups {
  count: number;
  filled: number;
  /** "2,5 L"; "—" sem meta. */
  text: string;
  speech: string;
  /** Deslizar muda a meta. Com restrição de líquidos ou perfil sensível, só pela folha ou pela anamnese. */
  canSlide: boolean;
}

/** Copos da meta de água; null quando não há meta e a pessoa tem restrição de líquidos (nada a sugerir). */
export function waterCups(profile: Profile, ml: number | null = profile.manualWater): WaterCups | null {
  const isRestricted = profile.fluidRestriction === "sim";
  if (ml === null && isRestricted) return null;
  const filled = ml === null ? 0 : Math.round(ml / GLASS_ML);
  return {
    count: Math.max(CUPS, filled),
    filled,
    text: ml === null ? "—" : fmtWater(ml),
    speech: ml === null ? "sem meta" : `${fmtWater(ml)}, ${plural(filled, "copo", "copos")}`,
    canSlide: !isRestricted && canAdjustGoals(profile),
  };
}

/** Copos sob o dedo (0 a 1 da largura) em ml. */
export const cupsToMl = (cups: number, count: number): number =>
  Math.min(MAX_WATER_ML, Math.min(count, Math.max(CUPS_MIN, Math.round(cups))) * GLASS_ML);

// ---------- O que o app sabe ----------
export type SpaceFactTarget = "essential" | "treatment" | "care" | "avoided" | "routine";
export interface SpaceFact {
  key: string;
  label: string;
  /** Nome falado: "Alergia: Amendoim". */
  spoken: string;
  /** Desenho do alimento; sem ele, o ícone. */
  art: FoodArt | null;
  icon: PhosphorName;
  /** Com a marca de proibido. */
  isBanned: boolean;
  target: SpaceFactTarget;
}

const AVOIDED_MAX = 4;
const COOKING_SUFFIX = / cozinha$/;

const banned = (kind: "alergia" | "evita", name: string): SpaceFact => ({
  key: `${kind}-${name}`,
  label: name,
  spoken: `${kind === "alergia" ? "Alergia" : "Evita"}: ${name}`,
  art: foodArt({ name, category: "" }),
  icon: kind === "alergia" ? "warning" : "forkKnife",
  isBanned: true,
  target: kind === "alergia" ? "essential" : "avoided",
});

/**
 * Ícones da pessoa, nesta ordem: todas as alergias, o que evita, a caneta, os outros remédios (só a contagem), os
 * cuidados e a rotina. Condições de saúde nunca aparecem escritas aqui: ficam na folha que a pessoa abre.
 */
export function spaceFacts(state: Pick<AppState, "profile" | "appointments" | "injections">, today = localDate()): SpaceFact[] {
  const p = state.profile;
  if (!p) return [];
  const { allergies, avoided, medication, cooking, occupation } = healthMosaic(state, today);
  const fact = (
    key: string,
    icon: PhosphorName,
    label: string,
    spoken: string,
    target: SpaceFactTarget,
  ): SpaceFact => ({ key, label, spoken, art: null, icon, isBanned: false, target });
  const facts: SpaceFact[] = [];
  if (p.allergies === "nao") facts.push(fact("alergias", "shieldCheck", "Sem alergia", "Sem alergia", "essential"));
  else if (p.allergies === "nao_sei") facts.push(fact("alergias", "warningCircle", "Alergias", "Alergias: a confirmar", "essential"));
  else facts.push(...allergies.map((name) => banned("alergia", name)));
  facts.push(...avoided.slice(0, AVOIDED_MAX).map((name) => banned("evita", name)));
  const more = avoided.length - AVOIDED_MAX;
  if (more > 0) facts.push(fact("evita-mais", "prohibit", `+${more}`, `Evita mais ${more}`, "avoided"));
  if (medication.tags.length) {
    const named = [medication.name, medication.dose].filter(Boolean).join(" ");
    facts.push(
      fact(
        "caneta",
        "syringe",
        medication.name ?? "Caneta",
        named ? `Caneta: ${named}` : "Caneta",
        shouldShowTreatment(p, state.injections) ? "treatment" : "essential",
      ),
    );
  }
  if (medication.extraCount) {
    const label = plural(medication.extraCount, "remédio", "remédios");
    facts.push(fact("remedios", "pill", label, label, "essential"));
  }
  if (careItemsOf(goalsFor(p, today).careNotes).length)
    facts.push(fact("cuidados", "stethoscope", "Cuidados", "Cuidados do seu perfil", "care"));
  if (cooking) facts.push(fact("cozinha", "cookingPot", cooking.replace(COOKING_SUFFIX, ""), `Cozinha: ${cooking.replace(COOKING_SUFFIX, "")}`, "routine"));
  if (occupation) facts.push(fact("ocupacao", "briefcase", occupation, `Rotina: ${occupation}`, "routine"));
  return facts;
}

// ---------- Atalhos ----------
export interface NextAppointmentFace {
  /** "29 set"; "Consulta" sem nenhuma marcada. */
  label: string;
  spoken: string;
  hasNext: boolean;
}

/** O ícone da consulta mostra a data da próxima. */
export function appointmentFace(
  appointments: AppState["appointments"],
  today = localDate(),
  time = localTime(),
): NextAppointmentFace {
  const { next } = splitAppointments(appointments, today, time);
  if (!next) return { label: "Consulta", spoken: "Registrar consulta combinada", hasNext: false };
  const { day, month } = dateBlock(next.date);
  return { label: `${day} ${month}`, spoken: `Próxima consulta: ${appointmentSpeech(next)}`, hasNext: true };
}

/** "Meta de energia: 1.645 kcal por dia" para quem ouve a tela. */
export const calorieSpeech = (kcal: number): string => `Meta de energia: ${fmtNumber(kcal)} kcal por dia`;
