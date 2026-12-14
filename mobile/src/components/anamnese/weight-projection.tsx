import { CalendarRange, Info } from "@/components/ui/icons";
import { View } from "react-native";
import { toNumber } from "@shared/components/anamnese/inputs";
import { canShowProjection } from "@shared/lib/anamnese-flow";
import { weightProjection } from "@shared/lib/body-metrics";
import type { Draft } from "@shared/types";
import { AppText } from "@/components/ui";
import { makeStyles, useThemeColors } from "@/theme/theme";
import { fontSize } from "@/theme/tokens";

/**
 * Projeção segura do peso desejado (.weight-projection): sempre uma faixa de meses, nunca uma data.
 * Só sem motivo de acompanhamento (a tela já esconde o peso desejado de perfis sensíveis e
 * menores); meta abaixo da faixa de referência vira só o texto de cautela.
 */
export function WeightProjection({ answers, today }: { answers: Draft; today: string }) {
  const styles = useStyles();
  const colors = useThemeColors();
  if (!canShowProjection(answers, today)) return null;
  const current = toNumber(answers.weight);
  const target = toNumber(answers.targetWeight);
  const height = toNumber(answers.height);
  if (current === null || target === null || height === null) return null;
  const projection = weightProjection({ current, target, height, goal: String(answers.goal ?? ""), today });
  if (!projection) return null;
  const Icon = projection.kind === "range" ? CalendarRange : Info;
  return (
    <View testID="weight-projection" style={styles.card}>
      <View style={styles.icon}>
        <Icon size={20} color={colors.text} />
      </View>
      <View style={styles.text}>
        {projection.title ? (
          <AppText heading size={fontSize.lg}>
            {projection.title}
          </AppText>
        ) : null}
        <AppText size={fontSize.md}>
          {projection.caption}
        </AppText>
      </View>
    </View>
  );
}

const useStyles = makeStyles(() => ({
  card: { flexDirection: "row", alignItems: "flex-start", gap: 10 },
  icon: { marginTop: 1 },
  text: { flex: 1, minWidth: 0, gap: 2 },
}));
