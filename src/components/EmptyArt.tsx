import { FoodArt } from "./FoodArt";
import { Phosphor } from "./icons";
import type { PhosphorName } from "../design/phosphor";
import type { FoodArt as FoodArtName } from "../lib/food-art";

/** O que falta na tela: comida apagada (a que ainda não veio) ou o ícone fino do assunto. */
const ART = {
  meals: { food: "curry-rice" },
  pantry: { food: "canned-food" },
  diary: { icon: "notebook" },
  habits: { icon: "listChecks" },
  exams: { icon: "fileText" },
  calendar: { icon: "calendarPlus" },
  search: { icon: "magnifyingGlass" },
  notifications: { icon: "bell" },
  water: { icon: "drop" },
  weight: { icon: "scales" },
} as const satisfies Record<string, { food: FoodArtName } | { icon: PhosphorName }>;
export type EmptyArtKind = keyof typeof ART;

/** Desenho do estado vazio. Só enfeite: o texto logo abaixo diz o que falta. */
export function EmptyArt({ kind }: { kind: EmptyArtKind }) {
  const art = ART[kind];
  return (
    <span className="empty-art" aria-hidden="true">
      {"food" in art ? <FoodArt art={art.food} isIdle /> : <Phosphor name={art.icon} size={44} />}
    </span>
  );
}
