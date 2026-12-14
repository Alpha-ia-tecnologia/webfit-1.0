import { useMemo } from "react";
import { View } from "react-native";
import type { ChatMetric } from "@shared/lib/agent-blocks";
import { weightBlock } from "@shared/lib/block-charts";
import { localDate } from "@shared/lib/domain";
import { WeightTrendChart } from "@/components/evolucao/weight-trend-chart";
import { AppText } from "@/components/ui";
import { useApp } from "@/state/app-context";
import { makeStyles, useThemeColors } from "@/theme/theme";
import { fontSize } from "@/theme/tokens";
import { WeekBars } from "./week-bars";

/** O peso das últimas 8 semanas; null para quem não vê números do corpo. */
function WeightChart({ today }: { today: string }) {
  const styles = useStyles();
  const colors = useThemeColors();
  const { state } = useApp();
  const chart = useMemo(() => weightBlock(state, today), [state, today]);
  if (!chart) return null;
  return (
    <View testID="block-chart" style={styles.weight}>
      <AppText size={fontSize.lg} heading accessibilityRole="header">
        Peso nas últimas 8 semanas
      </AppText>
      {chart.hasData ? (
        <WeightTrendChart points={chart.points} start={chart.start} end={chart.end} />
      ) : (
        <AppText size={fontSize.md} color={colors.muted}>
          Sem pesagens nas últimas 8 semanas.
        </AppText>
      )}
    </View>
  );
}

/**
 * Gráfico pedido pelo agente: o modelo só escolhe a métrica; as barras e a tendência saem dos registros locais, com as
 * regras da Evolução. Peso nunca aparece para perfil sensível.
 */
export function BlockChart({ metric }: { metric: Exclude<ChatMetric, "semana_7d"> }) {
  const { clock } = useApp();
  const today = localDate(clock);
  if (metric === "peso_8s") return <WeightChart today={today} />;
  return <WeekBars title="Últimos 7 dias" endDate={today} opening={metric === "agua_7d" ? "water" : "meals"} />;
}

const useStyles = makeStyles(() => ({
  weight: { alignSelf: "stretch", gap: 10, paddingVertical: 14 },
}));
