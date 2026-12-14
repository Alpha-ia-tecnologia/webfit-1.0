import type { AppIcon } from "@/components/ui/icons";
import { Pressable, View } from "react-native";
import { AppText } from "@/components/ui";
import { makeStyles, useThemeColors } from "@/theme/theme";
import { fontSize, radius } from "@/theme/tokens";

type GoalProps = {
  label: string;
  icon: AppIcon;
  isOn: boolean;
  /** Até 360 dp o cartão vira uma linha (ícone ao lado do texto). */
  isCompact: boolean;
  onPress: () => void;
};

/** Objetivo em cartão com ícone (.starter-goal), com semântica de rádio. */
export function GoalCard({ label, icon: Icon, isOn, isCompact, onPress }: GoalProps) {
  const styles = useStyles();
  const colors = useThemeColors();
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityLabel={label}
      accessibilityState={{ checked: isOn }}
      aria-checked={isOn}
      onPress={onPress}
      style={({ pressed }) => [
        styles.goal,
        isCompact && styles.goalCompact,
        isOn && styles.goalOn,
        pressed && styles.pressed,
      ]}
    >
      <Icon size={28} color={isOn ? colors.white : colors.text} />
      <AppText size={fontSize.md} color={isOn ? colors.white : colors.text} lineHeight={fontSize.md * 1.35} style={isCompact ? styles.grow : undefined}>
        {label}
      </AppText>
    </Pressable>
  );
}

type HabitProps = {
  title: string;
  /** Horário sugerido, em linha menor abaixo do título. */
  time?: string;
  isOn: boolean;
  onPress: () => void;
};

/** Opção do primeiro combinado (.starter-choices label): rádio redondo, título e horário. */
export function HabitChoice({ title, time, isOn, onPress }: HabitProps) {
  const styles = useStyles();
  const colors = useThemeColors();
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityLabel={time ? `${title}, ${time}` : title}
      accessibilityState={{ checked: isOn }}
      aria-checked={isOn}
      onPress={onPress}
      style={({ pressed }) => [styles.habit, pressed && styles.habitPressed]}
    >
      <View style={[styles.radio, isOn && styles.radioOn]}>
        {isOn ? <View style={styles.radioDot} /> : null}
      </View>
      <View style={styles.grow}>
        <AppText size={fontSize.base}>{title}</AppText>
        {time ? (
          <AppText size={fontSize.base} color={colors.muted}>
            {time}
          </AppText>
        ) : null}
      </View>
    </Pressable>
  );
}

const useStyles = makeStyles((colors) => ({
  goal: {
    flexGrow: 1,
    flexBasis: "47%",
    minWidth: "47%",
    minHeight: 104,
    gap: 10,
    padding: 14,
    borderRadius: radius.md,
    backgroundColor: colors.surface2,
  },
  goalCompact: {
    flexBasis: "100%",
    minWidth: "100%",
    minHeight: 0,
    flexDirection: "row",
    alignItems: "center",
  },
  goalOn: { backgroundColor: colors.fill },
  habit: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 12,
    minHeight: 56,
    paddingVertical: 12,
    borderTopWidth: 1,
    borderTopColor: colors.borderSoft,
  },
  habitPressed: { backgroundColor: colors.wash },
  radio: {
    width: 20,
    height: 20,
    marginTop: 3,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: colors.inkOff,
    alignItems: "center",
    justifyContent: "center",
  },
  radioOn: { borderColor: colors.text },
  radioDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: colors.text },
  pressed: { transform: [{ scale: 0.98 }] },
  grow: { flex: 1, minWidth: 0 },
}));
