import { useState } from "react";
import { Pressable, useWindowDimensions, View } from "react-native";
import { cycleCard } from "@shared/lib/cycle-tips";
import { localDate } from "@shared/lib/domain";
import { daysAgoLabel, injectionTitle, spotLabel } from "@shared/lib/injection";
import type { InjectionCardModel } from "@shared/lib/treatment";
import { BodyMapMini } from "@/components/injecao/body-map-mini";
import { NextDoseRing } from "@/components/injecao/next-dose-ring";
import { CycleSheet, CycleTipBlock } from "@/components/injecao/cycle-tips";
import { AppText, Button, Card } from "@/components/ui";
import { Phosphor } from "@/components/ui/icons";
import { useApp } from "@/state/app-context";
import { makeStyles, useThemeColors } from "@/theme/theme";
import { fontSize, radius } from "@/theme/tokens";

type Props = {
  model: InjectionCardModel;
  onOpen: () => void;
  onRegister: () => void;
  onMood: () => void;
};

/** Anel da próxima dose no Hoje (78 px, como o web); abaixo de 360 px de tela, 64 px (o @media do web). */
const RING_SIZE = 78;
const RING_SIZE_NARROW = 64;
const NARROW_SCREEN = 360;

/**
 * A caneta, na folha que o ícone do Hoje abre (InjectionCard do web, HOJE-05): anel da próxima dose estimada, o remédio,
 * "Próxima: terça, 29", a última aplicação e o mapa com o local sugerido (que abre "Calcular dose e registrar").
 * Só informativo: nunca sugere dose. No dia estimado, com receita recente, "Registrar aplicação" aparece.
 */
export function InjectionCard({ model, onOpen, onRegister, onMood }: Props) {
  const styles = useStyles();
  const colors = useThemeColors();
  const [isCycleOpen, setCycleOpen] = useState(false);
  const [isPhasesOpen, setPhasesOpen] = useState(false);
  const { state } = useApp();
  const { width } = useWindowDimensions();
  const ringSize = width < NARROW_SCREEN ? RING_SIZE_NARROW : RING_SIZE;
  const { summary, next, text, variant } = model;
  // "Seu ciclo da semana" (SERINGA-11): só na estimativa; cycleCard já barra gestação, menores e não semanal.
  const cycle =
    variant === "estimate" && state.profile
      ? cycleCard({ profile: state.profile, injections: state.injections, diary: state.diary, today: localDate() })
      : null;
  const last = summary.last;
  const lastSpot = last ? spotLabel(last.site, last.side ?? null) : "";
  const suggestedSpot = spotLabel(summary.suggestedSite, summary.suggestedSide);
  const isEstimate = variant === "estimate" && !!next && !!text && !!last;
  const title = last ? injectionTitle(last) : "Medicação injetável";
  const lines = isEstimate
    ? { next: text.short, last: `Última ${daysAgoLabel(summary.daysSinceLast)} · ${lastSpot.toLowerCase()}`, hint: text.hint }
    : variant === "first"
      ? { next: "Nenhuma aplicação ainda", last: model.tracks ? "Registre a primeira para estimar a próxima dose." : null, hint: null }
      : {
          next: `Próximo local: ${suggestedSpot}`,
          last: last ? `Última aplicação ${daysAgoLabel(summary.daysSinceLast)} · ${summary.recentCount} em 30 dias` : null,
          hint: null,
        };
  return (
    <Card testID="injection-card" style={styles.card}>
      <View style={styles.main}>
        {isEstimate && <NextDoseRing next={next} text={text} size={ringSize} isLarge />}
        <View style={styles.copy}>
          <View style={styles.kicker}>
            <Phosphor name="syringe" size={20} color={colors.muted} />
            <AppText
              size={fontSize.base}
              color={colors.muted}
              accessibilityRole="header"
              accessibilityLabel={last ? `Medicação injetável: ${title}` : title}
              style={styles.shrink}
            >
              {title}
            </AppText>
          </View>
          <AppText size={fontSize.lg} lineHeight={20.4}>
            {lines.next}
          </AppText>
          {lines.last ? (
            <AppText size={fontSize.sm} color={colors.muted} lineHeight={18}>
              {lines.last}
            </AppText>
          ) : null}
          {lines.hint ? (
            <AppText size={fontSize.sm} color={colors.muted} lineHeight={18} style={styles.hint}>
              {lines.hint}
            </AppText>
          ) : null}
          {last && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Como você está? Registrar bem-estar"
              onPress={onMood}
              style={({ pressed }) => [styles.moodHit, pressed && styles.pressed]}
            >
              <Phosphor name="smiley" size={22} color={colors.text} />
              <AppText size={fontSize.md} style={styles.shrink}>
                Como você está?
              </AppText>
            </Pressable>
          )}
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Calcular dose e registrar · local sugerido: ${suggestedSpot}`}
          onPress={onOpen}
          style={({ pressed }) => [styles.site, pressed && styles.sitePressed]}
        >
          <View importantForAccessibility="no-hide-descendants" accessibilityElementsHidden style={styles.siteArt}>
            <BodyMapMini site={summary.suggestedSite} side={summary.suggestedSide} />
            <AppText size={fontSize.sm} align="center" lineHeight={15}>
              {suggestedSpot}
            </AppText>
          </View>
        </Pressable>
      </View>
      {model.isPromoted && (
        <View style={styles.register}>
          <Button label="Registrar aplicação" onPress={onRegister} />
        </View>
      )}
      {cycle?.top && (
        <View style={styles.cycle}>
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ expanded: isCycleOpen }}
            aria-expanded={isCycleOpen}
            accessibilityLabel={`Seu ciclo da semana · ${cycle.label}`}
            onPress={() => setCycleOpen(!isCycleOpen)}
            style={styles.cycleToggle}
          >
            <AppText size={fontSize.base} style={styles.grow}>
              {`Seu ciclo da semana · ${cycle.label}`}
            </AppText>
            <View style={isCycleOpen && styles.chevronOpen}>
              <Phosphor name="caretRight" size={20} color={colors.muted} />
            </View>
          </Pressable>
          {isCycleOpen && <CycleTipBlock model={cycle} showHeading={false} onPhases={() => setPhasesOpen(true)} />}
        </View>
      )}
      <CycleSheet model={cycle} visible={isPhasesOpen} onClose={() => setPhasesOpen(false)} />
    </Card>
  );
}

const useStyles = makeStyles((colors) => ({
  card: { gap: 12 },
  main: { flexDirection: "row", alignItems: "center", gap: 8 },
  copy: { flex: 1, minWidth: 0, alignItems: "flex-start", gap: 2 },
  kicker: { flexDirection: "row", alignItems: "center", gap: 6 },
  hint: { marginTop: 2 },
  /** "Como você está?": texto com o rosto, num alvo de 44 px. */
  moodHit: { flexDirection: "row", alignItems: "center", gap: 6, minHeight: 44, maxWidth: "100%" },
  /** Em telas estreitas a frase quebra em vez de passar da coluna. */
  shrink: { flexShrink: 1 },
  pressed: { transform: [{ scale: 0.97 }] },
  /** O mapa é o botão "Calcular dose e registrar": o ponto sugerido em tomate e o local embaixo. */
  site: { minWidth: 48, maxWidth: 60, padding: 4, borderRadius: radius.md },
  sitePressed: { backgroundColor: colors.surface2 },
  siteArt: { alignItems: "center", gap: 2 },
  register: { alignItems: "flex-start" },
  cycle: { borderTopWidth: 1, borderTopColor: colors.tableLine },
  cycleToggle: { flexDirection: "row", alignItems: "center", gap: 8, minHeight: 44, paddingHorizontal: 2 },
  grow: { flex: 1, minWidth: 0 },
  chevronOpen: { transform: [{ rotate: "90deg" }] },
}));
