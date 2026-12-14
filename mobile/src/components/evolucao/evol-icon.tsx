import type { AppIcon } from "@/components/ui/icons";
import { View } from "react-native";
import { useThemeColors } from "@/theme/theme";

/** Comida e água têm cor; os outros assuntos ficam em tinta. */
export type EvolTone = "body" | "food" | "water" | "protein" | "meals" | "mind" | "habit" | "weight" | "calendar";
/** lg 24 pt (cartões grandes), md 24 (Peso e Seus registros), sm 22. */
export type EvolIconSize = "lg" | "md" | "sm";

const SIZES: Record<EvolIconSize, number> = { lg: 24, md: 24, sm: 22 };

/** Ícone do assunto ao lado do título, sem fundo (.evol-icon do web). */
export function EvolIcon({ icon: Icon, tone, size = "lg" }: { icon: AppIcon; tone: EvolTone; size?: EvolIconSize }) {
  const colors = useThemeColors();
  const color = tone === "food" ? colors.tomato : tone === "water" ? colors.waterDeep : colors.text;
  return (
    <View aria-hidden>
      <Icon size={SIZES[size]} color={color} />
    </View>
  );
}
