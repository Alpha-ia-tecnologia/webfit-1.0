import { Pressable, View, type StyleProp, type ViewStyle } from "react-native";
import { makeStyles, useThemeColors } from "@/theme/theme";
import { fontSize } from "@/theme/tokens";
import { AppText } from "./text";

type ChipProps = {
  label: string;
  sublabel?: string;
  isOn?: boolean;
  onPress: () => void;
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
};

/** Atalho de valor (.quick-chip): ligado, o fundo cheio. */
export function QuickChip({ label, sublabel, isOn = false, onPress, accessibilityLabel, style }: ChipProps) {
  const styles = useStyles();
  const colors = useThemeColors();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ selected: isOn }}
      onPress={onPress}
      style={({ pressed }) => [
        styles.chip,
        isOn && styles.chipOn,
        pressed && styles.pressed,
        style,
      ]}
    >
      <AppText heading size={fontSize.md} color={isOn ? colors.white : colors.text} align="center">
        {label}
      </AppText>
      {sublabel ? (
        <AppText size={fontSize["2xs"]} color={isOn ? colors.onFillSoft : colors.muted} align="center" lineHeight={13}>
          {sublabel}
        </AppText>
      ) : null}
    </Pressable>
  );
}

export function ChipRow({ children }: { children: React.ReactNode }) {
  const styles = useStyles();
  return <View style={styles.row}>{children}</View>;
}

type TabsProps<T extends string> = {
  options: readonly (readonly [T, string])[];
  value: T;
  onChange: (value: T) => void;
  accessibilityLabel?: string;
};

/** Filtros lado a lado (.tabs): o escolhido ganha o fundo claro. */
export function SegmentedTabs<T extends string>({ options, value, onChange, accessibilityLabel }: TabsProps<T>) {
  const styles = useStyles();
  const colors = useThemeColors();
  return (
    <View style={styles.row} accessibilityRole="tablist" accessibilityLabel={accessibilityLabel}>
      {options.map(([key, label]) => {
        const isActive = key === value;
        return (
          <Pressable
            key={key}
            accessibilityRole="tab"
            accessibilityLabel={label}
            accessibilityState={{ selected: isActive }}
            onPress={() => onChange(key)}
            style={[styles.tab, isActive && styles.tabActive]}
          >
            <AppText size={fontSize.base} color={isActive ? colors.text : colors.muted}>
              {label}
            </AppText>
          </Pressable>
        );
      })}
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  row: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chip: {
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderRadius: 12,
    backgroundColor: colors.surface2,
    alignItems: "center",
    justifyContent: "center",
    minHeight: 44,
    minWidth: 44,
  },
  chipOn: { backgroundColor: colors.fill },
  pressed: { transform: [{ scale: 0.96 }] },
  tab: { paddingVertical: 10, paddingHorizontal: 14, borderRadius: 12, backgroundColor: "transparent" },
  tabActive: { backgroundColor: colors.surface2 },
}));
