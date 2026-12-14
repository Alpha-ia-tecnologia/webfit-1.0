import { View } from "react-native";
import { emojiArt } from "@shared/lib/emoji-art";
import { useThemeColors } from "@/theme/theme";
import { FoodArt } from "./food-art";
import { Phosphor } from "./icons";

/**
 * O desenho no lugar do emoji guardado nos dados (EmojiArt do web): comida em Noto, o resto no ícone fino. Sempre
 * enfeite; sem desenho, nada aparece.
 */
export function EmojiArt({ emoji, size = 22, color }: { emoji: string; size?: number; color?: string }) {
  const colors = useThemeColors();
  const art = emojiArt(emoji);
  if (!art) return null;
  return (
    <View style={{ width: size, height: size, alignItems: "center", justifyContent: "center" }}>
      {"food" in art ? <FoodArt art={art.food} size={size} /> : <Phosphor name={art.icon} size={size} color={color ?? colors.text} />}
    </View>
  );
}
