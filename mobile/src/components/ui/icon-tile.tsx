import type { AppIcon } from "@/components/ui/icons";
import { View, type StyleProp, type ViewStyle } from "react-native";
import { makeStyles, useTheme } from "@/theme/theme";
import { themeDomainTone, type Domain } from "@/theme/tokens";
import { EmojiArt } from "./emoji-art";

export type IconTileSize = "sm" | "md" | "lg" | "xl";

/** Altura da linha, ícone e desenho de cada tamanho. */
const SIZES: Record<IconTileSize, { box: number; icon: number; art: number }> = {
  sm: { box: 24, icon: 18, art: 22 },
  md: { box: 36, icon: 22, art: 28 },
  lg: { box: 44, icon: 24, art: 34 },
  xl: { box: 72, icon: 32, art: 60 },
};
const HIDDEN = {
  "aria-hidden": true,
  accessibilityElementsHidden: true,
  importantForAccessibility: "no-hide-descendants",
} as const;

type Props = {
  tone?: Domain;
  size?: IconTileSize;
  icon?: AppIcon;
  /** Emoji no lugar do ícone (alimentos da despensa, receitas): sai o desenho dele. */
  glyph?: string;
  testID?: string;
  style?: StyleProp<ViewStyle>;
};

/** Ícone do assunto, ou o desenho do alimento, sem fundo. Sempre decorativo: o texto ao lado já diz o que é. */
export function IconTile({ tone = "neutral", size = "md", icon: Icon, glyph, testID = "icon-tile", style }: Props) {
  const styles = useStyles();
  const { scheme } = useTheme();
  const toneColors = themeDomainTone(scheme)[tone];
  const s = SIZES[size];
  return (
    <View
      {...HIDDEN}
      testID={testID}
      style={[styles.tile, { width: Icon ? s.icon : s.art, height: s.box }, style]}
    >
      {Icon ? (
        <Icon size={s.icon} color={toneColors.fg} />
      ) : glyph ? (
        <EmojiArt emoji={glyph} size={s.art} />
      ) : null}
    </View>
  );
}

const useStyles = makeStyles(() => ({
  tile: { alignItems: "center", justifyContent: "center", flexShrink: 0 },
}));
