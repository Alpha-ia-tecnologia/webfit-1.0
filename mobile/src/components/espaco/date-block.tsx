import { View } from "react-native";
import { dateBlock } from "@shared/lib/appointments";
import { AppText } from "@/components/ui";
import { makeStyles, useThemeColors } from "@/theme/theme";
import { fontSize, radius } from "@/theme/tokens";

const HIDDEN = {
  "aria-hidden": true,
  accessibilityElementsHidden: true,
  importantForAccessibility: "no-hide-descendants",
} as const;

type Props = {
  date: string;
  /** lg = consulta em destaque; sm = linhas da agenda. */
  size: "lg" | "sm";
};

/**
 * Bloco de data de uma consulta (DateBlock do web, extraído do AppointmentsCard). Decorativo: a leitura
 * completa da data vem no texto ao lado.
 */
export function DateBlock({ date, size }: Props) {
  const styles = useStyles();
  const colors = useThemeColors();
  const block = dateBlock(date);
  const isLarge = size === "lg";
  return (
    <View style={[styles.date, isLarge && styles.dateLarge]} {...HIDDEN}>
      <AppText size={fontSize.xs} color={colors.muted}>
        {block.weekday}
      </AppText>
      <AppText heading size={isLarge ? fontSize["3xl"] : fontSize.lg} lineHeight={isLarge ? 32 : 20} style={styles.tabular}>
        {block.day}
      </AppText>
      <AppText size={fontSize.xs} color={colors.muted}>
        {block.month}
      </AppText>
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  date: {
    width: 48,
    alignItems: "center",
    paddingVertical: 4,
    borderRadius: radius.sm,
    backgroundColor: colors.surface2,
  },
  dateLarge: { width: 64, paddingVertical: 8 },
  tabular: { fontVariant: ["tabular-nums"] },
}));
