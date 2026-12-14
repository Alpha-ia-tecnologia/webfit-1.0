import { Check } from "@/components/ui/icons";
import { useMemo } from "react";
import { View } from "react-native";
import { allergenTokens } from "@shared/lib/allergens";
import type { DietMeal } from "@shared/lib/diet-plan";
import type { SwapMark } from "@shared/lib/diet-week";
import { AppText } from "@/components/ui";
import { makeStyles, useThemeColors } from "@/theme/theme";
import { fontSize } from "@/theme/tokens";
import type { PlanMealHandlers } from "./meal-actions";
import { PlanMealCard, type PlanCardState } from "./plan-meal-card";

/** Hoje: estado, registro, aviso do "Trocar" e ações de cada refeição (mesma ordem de `meals`). */
export interface TimelineToday {
  states: readonly PlanCardState[];
  registeredAt: readonly (string | null)[];
  statusText: readonly string[];
  handlers: (meal: DietMeal, index: number) => PlanMealHandlers;
  /** Minutos até a próxima (0 = agora). */
  minutesUntil: number | null;
}

/** Coluna do trilho (44 px + 4 de respiro, como o web) e o centro dela, onde passa a linha. */
const RAIL = 44;
const RAIL_GAP = 4;
const STEP_GAP = 12;

/**
 * Linha do tempo do dia (DietTimeline do web): trilho com o horário e o nó de cada refeição (feita =
 * ✓, próxima = ponto cheio, pendente = aro) e o cartão ao lado. Um item por refeição, na ordem do plano.
 * Sem `today` (prévia de outro dia ou plano antigo) tudo fica aberto, sem ações.
 */
export function DietTimeline({
  meals,
  sensitive,
  calm,
  hideCalories,
  allergyDetails,
  swaps,
  today,
}: {
  meals: readonly DietMeal[];
  sensitive: boolean;
  calm: boolean;
  hideCalories: boolean;
  allergyDetails: string;
  /** Trocas do dia mostrado, por refeição (mesma ordem de `meals`). */
  swaps?: readonly (readonly SwapMark[])[];
  today?: TimelineToday;
}) {
  const styles = useStyles();
  const colors = useThemeColors();
  const tokens = useMemo(() => allergenTokens(allergyDetails), [allergyDetails]);
  const states: readonly PlanCardState[] = today?.states ?? meals.map(() => "preview");
  return (
    <View role="list" aria-label="Refeições do plano" testID="diet-timeline" style={styles.timeline}>
      {meals.map((meal, index) => {
        const current = states[index] ?? "preview";
        const isLast = index === meals.length - 1;
        return (
          <View key={`${meal.slot}-${index}`} role="listitem" style={styles.step}>
            <View
              style={[styles.line, isLast && styles.lineLast]}
              aria-hidden
              importantForAccessibility="no-hide-descendants"
            />
            <View style={styles.rail} aria-hidden importantForAccessibility="no-hide-descendants">
              <AppText size={fontSize.base} color={current === "next" ? colors.text : colors.muted} style={styles.tabular}>
                {meal.horario ?? "Livre"}
              </AppText>
              <View style={[styles.node, current === "done" && styles.nodeDone, current === "next" && styles.nodeNext]}>
                {current === "done" ? <Check size={15} strokeWidth={3} color={colors.text} /> : null}
              </View>
            </View>
            <View style={[styles.card, (current === "future" || current === "preview") && styles.cardOpen]}>
              <PlanMealCard
                meal={meal}
                state={current}
                registeredAt={today?.registeredAt[index] ?? null}
                sensitive={sensitive}
                calm={calm}
                hideCalories={hideCalories}
                marks={swaps?.[index] ?? []}
                allergyDetails={allergyDetails}
                allergyTokens={tokens}
                minutesUntil={current === "next" ? today?.minutesUntil : null}
                statusText={today?.statusText[index]}
                handlers={today ? today.handlers(meal, index) : undefined}
              />
            </View>
          </View>
        );
      })}
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  timeline: { gap: STEP_GAP },
  step: { flexDirection: "row", alignItems: "flex-start", gap: RAIL_GAP },
  /** Linha do trilho: desce do nó até o próximo item (passa pelo respiro entre eles); na última, para antes do fim. */
  line: { position: "absolute", top: 50, bottom: -8, left: RAIL / 2, width: 1, backgroundColor: colors.borderSoft },
  lineLast: { bottom: 16 },
  rail: { width: RAIL, alignItems: "center", gap: 8, paddingTop: 14 },
  tabular: { fontVariant: ["tabular-nums"] },
  node: {
    zIndex: 1,
    width: 12,
    height: 12,
    borderRadius: 6,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.bg,
    borderWidth: 1.5,
    borderColor: colors.inkOff,
  },
  nodeDone: { width: 20, height: 20, borderRadius: 10, borderWidth: 0 },
  nodeNext: { width: 12, height: 12, borderRadius: 6, borderWidth: 0, backgroundColor: colors.text },
  card: { flex: 1, minWidth: 0 },
  /** Aberta e sem fundo: o mesmo respiro da próxima, para o título ficar na altura do horário. */
  cardOpen: { paddingVertical: 14 },
}));
