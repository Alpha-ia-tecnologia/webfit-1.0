import { Pressable } from "react-native";
import type { PhosphorName } from "@shared/design/phosphor";
import { Phosphor } from "@/components/ui/icons";
import { makeStyles, useThemeColors } from "@/theme/theme";

/** Botão quadrado de 48 px, só com o ícone, ao lado de uma linha ou de um botão cheio. */
export function SquareButton({
  icon,
  label,
  isDisabled = false,
  isBusy = false,
  onPress,
}: {
  icon: PhosphorName;
  label: string;
  isDisabled?: boolean;
  isBusy?: boolean;
  onPress: () => void;
}) {
  const styles = useStyles();
  const colors = useThemeColors();
  const isOff = isDisabled || isBusy;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: isOff, busy: isBusy }}
      disabled={isOff}
      onPress={onPress}
      style={({ pressed }) => [styles.button, pressed && styles.pressed, isDisabled && styles.off]}
    >
      <Phosphor name={icon} size={24} color={isDisabled ? colors.inkOff : colors.text} />
    </Pressable>
  );
}

const useStyles = makeStyles((colors) => ({
  button: { flexShrink: 0, width: 48, height: 48, borderRadius: 14, alignItems: "center", justifyContent: "center", backgroundColor: colors.surface2 },
  pressed: { transform: [{ scale: 0.94 }] },
  off: { opacity: 0.45 },
}));
