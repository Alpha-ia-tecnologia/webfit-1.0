import { useId, useState } from "react";
import { weekMetrics, weekOpening, weekView, type WeekMetric } from "../../lib/agent-day";
import { useApp } from "../../lib/context";
import { localDate } from "../../lib/dates";
import { STAGE } from "../../lib/evolution-stage";
import { tapFeedback } from "../../lib/haptics";
import { Phosphor } from "../icons";
import "./WeekBars.css";

const letterOf = (date: string) =>
  new Date(`${date}T12:00:00`).toLocaleDateString("pt-BR", { weekday: "narrow" }).toUpperCase();

/**
 * A semana do agente em sete barras: o ícone troca o assunto, tocar num dia mostra o número dele e tocar de novo volta
 * à média. Tudo sai dos registros locais dos 7 dias que terminam na data da mensagem.
 */
export function WeekBars({
  title,
  isTitleHidden = false,
  said = null,
  opening,
  endDate,
}: {
  title: string;
  /** O parágrafo de cima já diz o que o título diria. */
  isTitleHidden?: boolean;
  /** O que o agente disse: as barras abrem no assunto citado. */
  said?: string | null;
  /** Assunto pedido pelo agente; vale mais que o citado. */
  opening?: WeekMetric;
  endDate: string;
}) {
  const { state } = useApp();
  const titleId = useId();
  const metrics = weekMetrics(state, endDate);
  const [picked, setPicked] = useState<WeekMetric | null>(null);
  const [day, setDay] = useState<string | null>(null);
  if (!metrics.length) return null;
  const first = opening && metrics.includes(opening) ? opening : weekOpening(`${title} ${said ?? ""}`, metrics);
  const metric = picked && metrics.includes(picked) ? picked : first;
  const view = weekView(state, metric, endDate, localDate());
  const readout = day ? (view.bars.find((bar) => bar.date === day)?.readout ?? view.average) : view.average;
  return (
    <section className="week-bars" data-metric={metric} aria-labelledby={titleId} data-testid="week-bars">
      <h4 id={titleId} className={isTitleHidden ? "sr-only" : undefined}>
        {title}
        <span className="sr-only">, {view.range}</span>
      </h4>
      <div className="week-bars-days" role="group" aria-label={`${STAGE[metric].title} por dia`}>
        {view.bars.map((bar) => (
          <button
            key={bar.date}
            type="button"
            aria-pressed={bar.date === day}
            aria-label={bar.readout.spoken}
            onClick={() => {
              tapFeedback();
              setDay(bar.date === day ? null : bar.date);
            }}
          >
            <i>
              <b style={{ transform: `scaleY(${bar.percent / 100})` }} />
            </i>
            {letterOf(bar.date)}
          </button>
        ))}
      </div>
      <div className="week-bars-foot">
        {metrics.length > 1 && (
          <div role="group" aria-label="O que a semana mostra">
            {metrics.map((key) => (
              <button
                key={key}
                type="button"
                aria-pressed={key === metric}
                aria-label={STAGE[key].title}
                onClick={() => setPicked(key)}
              >
                <Phosphor name={STAGE[key].icon} size={24} />
              </button>
            ))}
          </div>
        )}
        <p aria-live="polite">
          <span className="sr-only">{readout?.spoken ?? "Semana sem registro"}</span>
          <span aria-hidden="true">
            {readout?.value ?? "—"}
            {readout && <small> {readout.unit}</small>}
            <small className="week-bars-when">{readout?.when ?? "sem registro"}</small>
          </span>
        </p>
      </div>
    </section>
  );
}
