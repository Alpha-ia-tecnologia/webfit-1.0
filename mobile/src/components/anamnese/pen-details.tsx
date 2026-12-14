import { ChevronDown, Syringe } from "@/components/ui/icons";
import { useState, type ReactNode } from "react";
import { Pressable, View } from "react-native";
import { PEN_DETAILS_EMPTY, PEN_DETAILS_TITLE } from "@shared/components/anamnese/pen-details";
import { AppText } from "@/components/ui";
import { makeStyles, useThemeColors } from "@/theme/theme";
import { fontSize } from "@/theme/tokens";
import { QuestionScaleProvider } from "./q-block";

type Props = {
  summary: string | null;
  isComplete: boolean;
  hasError: boolean;
  /** Abre mesmo completo (editor de seção: a pessoa veio para mudar a resposta). */
  isInitiallyOpen?: boolean;
  children: ReactNode;
};

/**
 * "Caneta e dose" (PenDetails do web): qual caneta, a quantidade por aplicação e a frequência num bloco
 * que abre e fecha. Abre sozinho enquanto falta resposta (ao montar) ou quando há erro; completo,
 * recolhe e mostra o resumo do que a pessoa informou. Nunca sugere dose.
 */
export function PenDetails({ summary, isComplete, hasError, isInitiallyOpen = false, children }: Props) {
  const styles = useStyles();
  const colors = useThemeColors();
  const [isOpen, setOpen] = useState(!isComplete || isInitiallyOpen);
  const open = isOpen || hasError;
  return (
    <View style={styles.card} testID="pen-details" role="region" aria-label={PEN_DETAILS_TITLE}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        aria-expanded={open}
        onPress={() => setOpen(!open)}
        style={({ pressed }) => [styles.head, pressed && styles.pressed]}
      >
        <Syringe size={26} color={colors.text} />
        <View style={styles.text}>
          <AppText heading size={fontSize.lg}>
            {PEN_DETAILS_TITLE}
          </AppText>
          <AppText size={fontSize.base} color={colors.muted} numberOfLines={1}>
            {summary ?? PEN_DETAILS_EMPTY}
          </AppText>
        </View>
        <View style={open ? styles.chevronOpen : undefined}>
          <ChevronDown size={20} color={colors.muted} />
        </View>
      </Pressable>
      {open ? (
        <QuestionScaleProvider value="compact">
          <View style={styles.body}>{children}</View>
        </QuestionScaleProvider>
      ) : null}
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  // .pen-details: um fio em cima e outro embaixo.
  card: { borderTopWidth: 1, borderBottomWidth: 1, borderColor: colors.borderSoft },
  head: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: 64, paddingVertical: 12 },
  pressed: { opacity: 0.8 },
  text: { flex: 1, minWidth: 0 },
  chevronOpen: { transform: [{ rotate: "180deg" }] },
  body: { gap: 24, paddingTop: 4, paddingBottom: 18 },
}));
