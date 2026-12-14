import type { ReactNode, Ref } from "react";
import { Pressable, ScrollView, View } from "react-native";
import type { PhosphorName } from "@shared/design/phosphor";
import type { FoodArt as FoodArtName } from "@shared/lib/food-art";
import { webAttrs } from "@/components/refeicao/web-a11y";
import { AppText } from "@/components/ui";
import { FoodArt } from "@/components/ui/food-art";
import { Phosphor } from "@/components/ui/icons";
import { makeStyles, useThemeColors } from "@/theme/theme";
import { fontSize } from "@/theme/tokens";

/** A fila de pílulas, que rola até a borda da tela (`.prompt-pills` do web). `inset`: a margem da página que ela vence. */
export function PromptPills({ label, inset, children }: { label: string; inset: number; children: ReactNode }) {
  const styles = useStyles();
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
      role="group"
      aria-label={label}
      style={[styles.scroller, { marginHorizontal: -inset }]}
      contentContainerStyle={[styles.row, { paddingHorizontal: inset }]}
    >
      {children}
    </ScrollView>
  );
}

/**
 * Pergunta pronta, atalho ou combinado: o desenho do alimento citado ou o ícone do assunto, e o texto. Numa lista de
 * escolhas, `isSelected` diz qual vale agora.
 */
export function PromptPill({
  text,
  icon,
  art = null,
  isSelected,
  accessibilityLabel = text,
  isBusy = false,
  onPress,
}: {
  text: string;
  icon?: PhosphorName;
  art?: FoodArtName | null;
  isSelected?: boolean;
  accessibilityLabel?: string;
  isBusy?: boolean;
  onPress: () => void;
}) {
  const styles = useStyles();
  const colors = useThemeColors();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ disabled: isBusy, busy: isBusy, selected: isSelected }}
      {...webAttrs({ "aria-pressed": isSelected })}
      disabled={isBusy}
      onPress={onPress}
      style={({ pressed }) => [styles.pill, isSelected && styles.selected, pressed && styles.pressed, isBusy && styles.busy]}
    >
      {art ? <FoodArt art={art} size={24} /> : icon ? <Phosphor name={icon} size={22} color={colors.text} /> : null}
      <AppText size={fontSize.md} color={isSelected ? colors.onFillSoft : undefined} numberOfLines={1}>
        {text}
      </AppText>
    </Pressable>
  );
}

/** A pílula que já foi atendida: o visto e o texto, sem botão; recebe o foco de quem a criou. */
export function DonePill({ text, ref }: { text: string; ref?: Ref<View> }) {
  const styles = useStyles();
  const colors = useThemeColors();
  return (
    <View ref={ref} accessible accessibilityLabel={text} {...webAttrs({ tabIndex: -1 })} style={[styles.pill, styles.done]}>
      <Phosphor name="check" size={22} color={colors.muted} />
      <AppText size={fontSize.md} color={colors.muted} numberOfLines={1}>
        {text}
      </AppText>
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  scroller: { flexGrow: 0 },
  row: { gap: 8 },
  pill: {
    flexShrink: 0,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    minHeight: 46,
    paddingHorizontal: 15,
    borderRadius: 13,
    backgroundColor: colors.surface2,
  },
  selected: { backgroundColor: colors.fill },
  done: { backgroundColor: "transparent" },
  pressed: { transform: [{ scale: 0.96 }] },
  busy: { opacity: 0.6 },
}));
