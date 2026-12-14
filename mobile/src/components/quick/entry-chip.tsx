import type { ReactNode } from "react";
import { Pressable, View } from "react-native";
import { webAttrs } from "@/components/refeicao/web-a11y";
import { AppText } from "@/components/ui";
import { makeStyles, useThemeColors } from "@/theme/theme";
import { fontSize } from "@/theme/tokens";

/** Chips em linha densa: 40 px de altura (o mínimo aceito para chips agrupados). */
const CHIP_HEIGHT = 40;

type ChipProps = {
  label: string;
  isOn: boolean;
  onPress: () => void;
  accessibilityLabel?: string;
};

/** Chip de alternância das folhas de água e bem-estar (.entry-chips button). */
export function EntryChip({ label, isOn, onPress, accessibilityLabel }: ChipProps) {
  const styles = useStyles();
  const colors = useThemeColors();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ selected: isOn }}
      {...webAttrs({ "aria-pressed": isOn })}
      onPress={onPress}
      style={({ pressed }) => [
        styles.chip,
        isOn && styles.chipOn,
        pressed && !isOn && styles.chipPressed,
      ]}
    >
      <AppText size={fontSize.md} color={isOn ? colors.white : colors.text} style={styles.tabular}>
        {label}
      </AppText>
    </Pressable>
  );
}

type GroupProps = {
  /** Nome do grupo para o leitor de tela; com `hasLegend`, também aparece como legenda. */
  label: string;
  hasLegend?: boolean;
  children: ReactNode;
};

/** Grupo de chips (o fieldset/legend do web): a legenda à vista fica fora do leitor, que ouve o nome do grupo. */
export function ChipGroup({ label, hasLegend = false, children }: GroupProps) {
  const styles = useStyles();
  return (
    <View style={styles.group} role="group" aria-label={label}>
      {hasLegend ? (
        <AppText size={fontSize.lg} aria-hidden importantForAccessibility="no">
          {label}
        </AppText>
      ) : null}
      <View style={styles.row}>{children}</View>
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  group: { gap: 10 },
  row: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chip: {
    minHeight: CHIP_HEIGHT,
    justifyContent: "center",
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderRadius: 12,
    backgroundColor: colors.surface2,
  },
  chipOn: { backgroundColor: colors.fill },

  chipPressed: { backgroundColor: colors.wash },
  tabular: { fontVariant: ["lining-nums", "tabular-nums"] },
}));
