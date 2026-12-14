import { useId, useMemo } from "react";
import type { ChatMetric } from "../../lib/agent-blocks";
import { weightBlock } from "../../lib/block-charts";
import { useApp } from "../../lib/context";
import { localDate } from "../../lib/dates";
import { WeightTrendChart } from "../evolucao/WeightTrendChart";
import "../evolucao/Evolucao.css";
import { WeekBars } from "./WeekBars";

/** O peso das últimas 8 semanas; null para quem não vê números do corpo. */
function WeightChart() {
  const { state } = useApp();
  const titleId = useId();
  const today = localDate();
  const chart = useMemo(() => weightBlock(state, today), [state, today]);
  if (!chart) return null;
  return (
    <section className="chat-weight" aria-labelledby={titleId} data-testid="block-chart">
      <h4 id={titleId}>Peso nas últimas 8 semanas</h4>
      {chart.hasData ? (
        <WeightTrendChart points={chart.points} start={chart.start} end={chart.end} />
      ) : (
        <p className="muted">Sem pesagens nas últimas 8 semanas.</p>
      )}
    </section>
  );
}

/**
 * Gráfico pedido pelo agente: o modelo só escolhe a métrica; as barras e a tendência saem dos registros locais, com as
 * regras da Evolução. Peso nunca aparece para perfil sensível.
 */
export function BlockChart({ metric }: { metric: Exclude<ChatMetric, "semana_7d"> }) {
  if (metric === "peso_8s") return <WeightChart />;
  const opening = metric === "agua_7d" ? "water" : "meals";
  return <WeekBars title="Últimos 7 dias" endDate={localDate()} opening={opening} />;
}
