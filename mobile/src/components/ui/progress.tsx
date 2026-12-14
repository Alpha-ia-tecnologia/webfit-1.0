import { View, type StyleProp, type ViewStyle } from "react-native";
import { makeStyles, useThemeColors } from "@/theme/theme";

type Props = {
  percent: number | null;
  /** Padrão: tinta. */
  color?: string;
  /** Padrão: a linha suave do tema. */
  trackColor?: string;
  height?: number;
  /** Espaço interno da trilha (.kcal-bar usa 2). */
  inset?: number;
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
};

/** Barra de progresso arredondada (.progress, .kcal-bar). */
export function ProgressBar({
  percent,
  color,
  trackColor,
  height = 6,
  inset = 0,
  accessibilityLabel,
  style,
}: Props) {
  const styles = useStyles();
  const colors = useThemeColors();
  const value = Math.max(0, Math.min(100, percent ?? 0));
  const width = `${value}%` as const;
  return (
    <View
      accessibilityRole="progressbar"
      accessibilityLabel={accessibilityLabel}
      accessibilityValue={{ min: 0, max: 100, now: Math.round(value) }}
      style={[
        styles.track,
        { height, backgroundColor: trackColor ?? colors.borderSoft, padding: inset },
        style,
      ]}
    >
      {value > 0 &&
        <View style={[styles.fill, { width, backgroundColor: color ?? colors.text }]} />}
    </View>
  );
}

const useStyles = makeStyles(() => ({
  track: { width: "100%", borderRadius: 999, overflow: "hidden" },
  fill: { height: "100%", borderRadius: 999 },
}));
