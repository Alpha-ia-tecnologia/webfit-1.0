import { Pressable } from "react-native";
import type { PhosphorName } from "@shared/design/phosphor";
import { makeStyles, useThemeColors } from "@/theme/theme";
import { fontSize } from "@/theme/tokens";
import { webAttrs } from "@/components/refeicao/web-a11y";
import { Phosphor } from "./icons";
import { AppText } from "./text";

type Props = {
  label: string;
  onPress: () => void;
  /** A resposta principal, de cor cheia. */
  isMain?: boolean;
  icon?: PhosphorName;
  /** Seta no fim: o toque abre opções logo abaixo. */
  isExpanded?: boolean;
  isDisabled?: boolean;
  accessibilityLabel?: string;
  /** O toque abre uma folha (aria-haspopup no export web). */
  hasPopup?: "dialog";
  testID?: string;
};

/** Resposta curta da mesa (.table-pill do web): fundo claro, sem contorno. */
export function TablePill({
  label,
  onPress,
  isMain = false,
  icon,
  isExpanded,
  isDisabled = false,
  accessibilityLabel,
  hasPopup,
  testID,
}: Props) {
  const styles = useStyles();
  const colors = useThemeColors();
  const ink = isMain ? colors.onAction : colors.text;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled: isDisabled, expanded: isExpanded }}
      {...webAttrs({ "aria-haspopup": hasPopup, "aria-expanded": isExpanded })}
      disabled={isDisabled}
      onPress={onPress}
      testID={testID}
      style={({ pressed }) => [styles.pill, isMain && styles.main, pressed && styles.pressed]}
    >
      {icon && <Phosphor name={icon} size={22} color={ink} />}
      <AppText size={fontSize.md} color={ink} lineHeight={18} align="center" style={styles.label}>
        {label}
      </AppText>
      {isExpanded !== undefined && <Phosphor name={isExpanded ? "caretUp" : "caretDown"} size={18} color={ink} />}
    </Pressable>
  );
}

const useStyles = makeStyles((colors) => ({
  pill: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    maxWidth: "100%",
    minHeight: 46,
    paddingVertical: 8,
    paddingHorizontal: 16,
    borderRadius: 12,
    backgroundColor: colors.surface2,
  },
  main: { backgroundColor: colors.action },
  label: { flexShrink: 1 },
  pressed: { transform: [{ scale: 0.97 }] },
}));
