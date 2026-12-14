/**
 * Anel das metas (Meu espaço): proteína, carboidratos e gorduras dão a volta, com uma alça entre cada par. Puxar uma
 * alça passa energia de um lado para o outro. Sem DOM: a web e o app usam a mesma conta.
 */
import type { Profile } from "../types";
import { KCAL_PER_G, type ManualGoals } from "./domain";
import { gramsOf, MACRO_MIN_PCT, type MacroSplit } from "./goal-editor";

export const RING = { size: 318, center: 159, radius: 132, stroke: 22 } as const;
export const RING_MACROS = ["protein", "carbs", "fat"] as const;
const TURN = Math.PI * 2;
/** Respiro entre as fatias, em voltas. */
const GAP = 0.022;

/** A alça 0 fica entre proteína e carboidratos, a 1 entre carboidratos e gorduras e a 2 entre gorduras e proteína. */
export type RingHandle = 0 | 1 | 2;
export interface MacroRing {
  split: MacroSplit;
  /** Onde a proteína começa, em % da volta a partir do alto: só a alça 2 muda. */
  start: number;
}

const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));
const point = (turns: number) => ({
  x: Number((RING.center + RING.radius * Math.sin(turns * TURN)).toFixed(2)),
  y: Number((RING.center - RING.radius * Math.cos(turns * TURN)).toFixed(2)),
});

/** Fim de cada fatia, em voltas: é onde fica a alça dela. */
function edges({ split, start }: MacroRing): [number, number, number] {
  const protein = start + split.protein;
  const carbs = protein + split.carbs;
  return [protein / 100, carbs / 100, (carbs + split.fat) / 100];
}

/** O traço de cada fatia, na ordem proteína, carboidratos e gorduras. */
export function ringSlices(ring: MacroRing): { key: keyof MacroSplit; d: string }[] {
  const ends = edges(ring);
  return RING_MACROS.map((key, i) => {
    const from = (i === 0 ? ring.start / 100 : ends[i - 1]!) + GAP;
    const to = ends[i]! - GAP;
    const a = point(from);
    const b = point(to);
    return { key, d: `M${a.x} ${a.y}A${RING.radius} ${RING.radius} 0 ${to - from > 0.5 ? 1 : 0} 1 ${b.x} ${b.y}` };
  });
}

export const ringKnobs = (ring: MacroRing): { x: number; y: number }[] => edges(ring).map(point);

/** Passa `delta` pontos para a fatia antes da alça, tirando da seguinte; nenhuma fica com menos de 10%. */
export function moveRing(ring: MacroRing, handle: RingHandle, delta: number): MacroRing {
  const before = RING_MACROS[handle];
  const after = RING_MACROS[(handle + 1) % RING_MACROS.length]!;
  const pair = ring.split[before] + ring.split[after];
  const share = clamp(Math.round(ring.split[before] + delta), MACRO_MIN_PCT, pair - MACRO_MIN_PCT);
  const moved = share - ring.split[before];
  return {
    split: { ...ring.split, [before]: share, [after]: pair - share },
    start: handle === 2 ? ring.start + moved : ring.start,
  };
}

/** A alça vai para debaixo do dedo (dx e dy a partir do centro), pelo caminho mais curto. */
export function dragRing(ring: MacroRing, handle: RingHandle, dx: number, dy: number): MacroRing {
  const turns = Math.atan2(dx, -dy) / TURN;
  const delta = turns - edges(ring)[handle];
  return moveRing(ring, handle, (delta - Math.round(delta)) * 100);
}

const MACRO_NAMES: Record<keyof MacroSplit, string> = { protein: "proteína", carbs: "carboidratos", fat: "gorduras" };
/** Nome e valor de uma alça para o leitor de tela: porcentagens, ou gramas com as calorias ocultas. */
export function ringHandleText(
  { split }: MacroRing,
  handle: RingHandle,
  grams: Record<keyof MacroSplit, number>,
  hideCalories: boolean,
): { label: string; text: string } {
  const before = RING_MACROS[handle];
  const after = RING_MACROS[(handle + 1) % RING_MACROS.length]!;
  const part = (key: keyof MacroSplit) => (hideCalories ? `${grams[key]} gramas` : `${split[key]}%`);
  return {
    label: `Entre ${MACRO_NAMES[before]} e ${MACRO_NAMES[after]}`,
    text: `${MACRO_NAMES[before]} ${part(before)}, ${MACRO_NAMES[after]} ${part(after)}`,
  };
}

/** As três metas em gramas que a divisão pede. */
export function splitGoals(calories: number, split: MacroSplit): Pick<ManualGoals, "manualProtein" | "manualCarbs" | "manualFat"> {
  const grams = gramsOf(calories, split);
  return { manualProtein: grams.protein, manualCarbs: grams.carbs, manualFat: grams.fat };
}

/**
 * Nova meta de energia. Com os três macros informados pela pessoa, as gramas acompanham na mesma proporção; em branco
 * (ou só um deles), a estimativa da anamnese refaz a conta.
 */
export function calorieGoals(
  profile: Pick<Profile, "manualProtein" | "manualCarbs" | "manualFat">,
  calories: number,
): Partial<ManualGoals> {
  const { manualProtein: protein, manualCarbs: carbs, manualFat: fat } = profile;
  if (protein === null || carbs === null || fat === null) return { manualCalories: calories };
  const now = protein * KCAL_PER_G.protein + carbs * KCAL_PER_G.carbs + fat * KCAL_PER_G.fat;
  if (now <= 0) return { manualCalories: calories };
  const ratio = calories / now;
  return {
    manualCalories: calories,
    manualProtein: Math.round(protein * ratio),
    manualCarbs: Math.round(carbs * ratio),
    manualFat: Math.round(fat * ratio),
  };
}
