import { View } from "react-native";
import type { PhosphorName } from "@shared/design/phosphor";
import type { FoodArt as FoodArtName } from "@shared/lib/food-art";
import { useThemeColors } from "@/theme/theme";
import { FoodArt } from "./food-art";
import { Phosphor } from "./icons";

/** O que falta na tela (EmptyArt do web): comida apagada (a que ainda não veio) ou o ícone fino do assunto. */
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

const FOOD_SIZE = 52;
const ICON_SIZE = 44;

/** Desenho do estado vazio. Só enfeite: o texto logo abaixo diz o que falta. */
export function EmptyArt({ kind }: { kind: EmptyArtKind }) {
  const colors = useThemeColors();
  const art = ART[kind];
  return (
    <View testID={`empty-art-${kind}`} aria-hidden importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
      {"food" in art ? <FoodArt art={art.food} size={FOOD_SIZE} isIdle /> : <Phosphor name={art.icon} size={ICON_SIZE} color={colors.inkOff} />}
    </View>
  );
}
