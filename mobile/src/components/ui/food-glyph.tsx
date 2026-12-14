import type { AppIcon } from "@/components/ui/icons";
import { View, type StyleProp, type ViewStyle } from "react-native";
import { makeStyles, useThemeColors } from "@/theme/theme";
import { EmojiArt } from "./emoji-art";

/** Lado do bloco em px. */
export type GlyphSize = 28 | 34 | 40 | 44 | 48 | 56;

const ICON_PX: Record<GlyphSize, number> = { 28: 20, 34: 22, 40: 24, 44: 24, 48: 26, 56: 28 };
const ART_PX: Record<GlyphSize, number> = { 28: 24, 34: 28, 40: 32, 44: 36, 48: 40, 56: 46 };
const HIDDEN = {
  "aria-hidden": true,
  accessibilityElementsHidden: true,
  importantForAccessibility: "no-hide-descendants",
} as const;

type Props = {
  /** Emoji do alimento/refeição (@shared/lib/food-glyph); null/ausente usa o ícone. */
  glyph?: string | null;
  /** Ícone de reserva (ex.: o da refeição). */
  icon?: AppIcon;
  size?: GlyphSize;
  style?: StyleProp<ViewStyle>;
  testID?: string;
};

/** O desenho do alimento (ou um ícone), sem fundo: o FoodGlyph do web. Sempre decorativo: o texto ao lado diz o que é. */
export function FoodGlyph({ glyph, icon: Icon, size = 44, style, testID }: Props) {
  const styles = useStyles();
  const colors = useThemeColors();
  return (
    <View {...HIDDEN} testID={testID} style={[styles.tile, { width: size, height: size }, style]}>
      {glyph ? <EmojiArt emoji={glyph} size={ART_PX[size]} /> : Icon ? <Icon size={ICON_PX[size]} color={colors.text} /> : null}
    </View>
  );
}

/** Até 3 alimentos lado a lado (refeição recolhida da Dieta). */
export function GlyphStack({ glyphs, size = 34 }: { glyphs: readonly string[]; size?: GlyphSize }) {
  const styles = useStyles();
  const shown = glyphs.slice(0, 3);
  if (!shown.length) return null;
  return (
    <View {...HIDDEN} style={styles.stack}>
      {shown.map((glyph, i) => (
        <FoodGlyph key={`${glyph}-${i}`} glyph={glyph} size={size} />
      ))}
    </View>
  );
}

const useStyles = makeStyles(() => ({
  tile: { alignItems: "center", justifyContent: "center", flexShrink: 0 },
  stack: { flexDirection: "row", alignItems: "center", gap: 2, flexShrink: 0 },
}));
