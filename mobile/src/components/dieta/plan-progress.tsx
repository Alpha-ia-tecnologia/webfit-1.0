import { View } from "react-native";
import { AppText } from "@/components/ui";
import { makeStyles, useThemeColors } from "@/theme/theme";
import { fontSize } from "@/theme/tokens";

/** Um horário do plano na faixa do cabeçalho: feita, a próxima ou os demais (sem cobrança). */
export interface PlanStep {
  time: string;
  state: "done" | "next" | "other";
}

/**
 * Linha "2 de 5 refeições hoje" do cabeçalho do dia (PlanProgress do web): a contagem, o consumido de
 * hoje (kcal do diário, sem ela com calorias ocultas) e um segmento por refeição com o horário. Nunca vermelho;
 * perfis calmos só veem os horários (quem usa decide: `count` null).
 */
export function PlanProgress({
  count,
  kcal,
  steps,
}: {
  /** "2 de 5 refeições hoje"; null = sem contagem (perfil calmo). */
  count: string | null;
  /** "930 de 1.645 kcal"; null com calorias ocultas ou sem meta. */
  kcal: string | null;
  steps: readonly PlanStep[];
}) {
  const styles = useStyles();
  const colors = useThemeColors();
  return (
    <View style={styles.root}>
      {count ? (
        <View style={styles.head}>
          <AppText size={fontSize.lg} testID="plan-progress">
            {count}
          </AppText>
          {kcal ? (
            <AppText size={fontSize.base} color={colors.muted} style={styles.tabular}>
              {kcal}
            </AppText>
          ) : null}
        </View>
      ) : null}
      <View style={styles.steps} aria-hidden importantForAccessibility="no-hide-descendants">
        {steps.map((step, index) => (
          <View key={`${step.time}-${index}`} style={styles.step}>
            <View style={[styles.seg, step.state === "done" && styles.segDone, step.state === "next" && styles.segNext]} />
            <AppText
              size={fontSize.sm}
              color={step.state === "other" ? colors.muted : colors.text}
              style={styles.tabular}
            >
              {step.time}
            </AppText>
          </View>
        ))}
      </View>
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  root: { gap: 12 },
  head: { flexDirection: "row", flexWrap: "wrap", alignItems: "baseline", justifyContent: "space-between", columnGap: 10, rowGap: 2 },
  tabular: { fontVariant: ["tabular-nums"] },
  steps: { flexDirection: "row", gap: 6 },
  step: { flex: 1, minWidth: 0, alignItems: "center", gap: 8 },
  /** Um segmento por refeição: a feita na cor da comida, a próxima na tinta. */
  seg: { alignSelf: "stretch", height: 4, borderRadius: 2, backgroundColor: colors.borderSoft },
  segDone: { backgroundColor: colors.tomato },
  segNext: { backgroundColor: colors.text },
}));
