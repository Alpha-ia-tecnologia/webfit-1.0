import { useState } from "react";
import { Pressable, View } from "react-native";
import { dietHighlights } from "@shared/lib/diet";
import type { ChatMessage } from "@shared/types";
import { webAttrs } from "@/components/refeicao/web-a11y";
import { AppText, Button, RichText } from "@/components/ui";
import { Phosphor } from "@/components/ui/icons";
import { makeStyles, useThemeColors } from "@/theme/theme";
import { fontSize } from "@/theme/tokens";

/**
 * A dieta gerada, numa linha da conversa: tocar abre os pontos (e, deles, o texto inteiro) e "Abrir" leva à dieta
 * atual. Planos antigos só dizem que são a versão anterior.
 */
export function DietSummaryCard({
  message,
  isCurrent,
  hideCalories,
  hideBodyNumbers,
  onOpen,
  time,
}: {
  message: ChatMessage;
  isCurrent: boolean;
  hideCalories: boolean;
  /** Números do corpo ocultos: também nos pontos e no texto de dietas salvas antes da preferência. */
  hideBodyNumbers: boolean;
  onOpen: () => void;
  /** Hora do pedido ("07:05"). */
  time: string;
}) {
  const styles = useStyles();
  const colors = useThemeColors();
  const [isOpen, setOpen] = useState(false);
  const [hasText, setHasText] = useState(false);
  const points = dietHighlights(message.text, hideCalories, undefined, hideBodyNumbers);
  const when = isCurrent ? time : `${time}, versão anterior`;
  return (
    <View style={styles.card} testID="diet-summary">
      <View style={styles.head}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Dieta criada, ${when}`}
          accessibilityState={{ expanded: isOpen }}
          {...webAttrs({ "aria-expanded": isOpen })}
          onPress={() => setOpen(!isOpen)}
          style={({ pressed }) => [styles.toggle, pressed && styles.pressed]}
        >
          <Phosphor name="bowlFood" size={28} color={colors.text} />
          <View style={styles.copy}>
            <AppText size={fontSize.lg} lineHeight={fontSize.lg * 1.25}>
              Dieta criada
            </AppText>
            <AppText size={fontSize.md} color={colors.muted} lineHeight={fontSize.md * 1.3} style={styles.tabular}>
              {when}
            </AppText>
          </View>
          {/* A rotação vai no View, não no SVG: no export web o SVG girado some. */}
          <View style={isOpen && styles.caretOpen}>
            <Phosphor name="caretDown" size={20} color={colors.muted} />
          </View>
        </Pressable>
        {isCurrent && (
          <Pressable accessibilityRole="button" accessibilityLabel="Abrir dieta" onPress={onOpen} style={({ pressed }) => [styles.open, pressed && styles.pressed]}>
            <AppText size={fontSize.md}>Abrir</AppText>
          </Pressable>
        )}
      </View>
      {isOpen && (
        <View style={styles.body}>
          {hasText ? (
            <RichText text={message.text} hideCalories={hideCalories} hideBodyNumbers={hideBodyNumbers} size={fontSize.md} />
          ) : (
            <View role="list" style={styles.points}>
              {points.map((point) => (
                <View key={point} role="listitem">
                  <AppText size={fontSize.md}>{point}</AppText>
                </View>
              ))}
            </View>
          )}
          <Button label={hasText ? "Mostrar resumo" : "Ver texto completo"} variant="text" expanded={hasText} onPress={() => setHasText(!hasText)} style={styles.more} />
        </View>
      )}
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  card: { borderTopWidth: 1, borderBottomWidth: 1, borderColor: colors.borderSoft },
  head: { flexDirection: "row", alignItems: "center", gap: 10, minHeight: 64 },
  toggle: { flex: 1, minWidth: 0, minHeight: 56, flexDirection: "row", alignItems: "center", gap: 14 },
  copy: { flex: 1, minWidth: 0 },
  caretOpen: { transform: [{ rotate: "180deg" }] },
  open: { minHeight: 44, justifyContent: "center", paddingHorizontal: 18, borderRadius: 13, backgroundColor: colors.surface2 },
  body: { gap: 10, paddingBottom: 14 },
  points: { gap: 6 },
  more: { alignSelf: "flex-start" },
  pressed: { opacity: 0.6 },
  tabular: { fontVariant: ["tabular-nums"] },
}));
