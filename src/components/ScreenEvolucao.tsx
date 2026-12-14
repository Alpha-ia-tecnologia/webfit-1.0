import { useMemo, useState } from "react";
import { useApp } from "../lib/context";
import { EVOLUCAO_TITLE } from "../lib/copy";
import { localDate } from "../lib/domain";
import { nextWeighIn, startChecklist, type StartItem } from "../lib/evolution";
import { dishDate, stageMetrics, stageWhen, type StageMetric } from "../lib/evolution-stage";
import { insightPrivacy } from "../lib/progress-insights";
import { bodyNumbers, isCalmProfile } from "../lib/space";
import { doseOn, doseTimeline } from "../lib/treatment";
import { focusWhenReady, HIDE_BODY_SWITCH_ID } from "./espaco/focusWhenReady";
import { DayTable } from "./evolucao/DayTable";
import { EvolStage, type StageChoice } from "./evolucao/EvolStage";
import { EvolTools } from "./evolucao/EvolTools";
import { HiddenWeight } from "./evolucao/HiddenWeight";
import { HowWeCalculate } from "./evolucao/HowWeCalculate";
import { StartRings } from "./evolucao/StartRings";
import { WeighInsSheet } from "./evolucao/WeighInsSheet";
import { Phosphor } from "./icons";
import { ScreenInsightChips } from "./signals/InsightChips";
import { Page } from "./UI";
import "./evolucao/Evolucao.css";

/** Pesagens a partir das quais os anéis da primeira visita saem. */
const STARTED_MEASUREMENTS = 2;
/** O "+" registra o assunto que está na tela. */
const QUICK_VIEW = { weight: "peso", water: "agua", sleep: "bem_estar" } as const;
const ADD_LABEL: Record<StageMetric, string> = {
  weight: "Registrar pesagem",
  calories: "Registrar refeição",
  meals: "Registrar refeição",
  protein: "Registrar refeição",
  water: "Registrar água",
  sleep: "Registrar sono e humor",
};

/**
 * Evolução: um gráfico grande que muda de assunto e segue o dedo, o que foi comido no dia escolhido e, em ícones, as
 * medidas, a caneta, o humor, a semana e o relatório. Perfil calmo (sensível ou menor de 18, isCalmProfile) não vê
 * meta, variação, proteína, doses nem medidas; "Ocultar números do corpo" tira também o peso.
 */
export function ScreenEvolucao() {
  const { state, openQuick, editMeal, setDate, openEspaco } = useApp();
  const profile = state.profile!;
  const today = localDate();
  const calm = isCalmProfile(profile, today);
  const level = bodyNumbers(profile, today);
  const hidden = level === "hidden";
  const metrics = stageMetrics(profile, today);
  const [choice, setChoice] = useState<StageChoice>({
    metric: hidden ? metrics[1]! : "weight",
    range: "tudo",
    isCalendar: false,
    date: today,
    from: today,
  });
  const [sheet, setSheet] = useState<"weighins" | "how" | null>(null);
  const timeline = useMemo(
    () => doseTimeline(state.injections, today, profile.weightLossPenPerMonth),
    [state.injections, today, profile.weightLossPenPerMonth],
  );
  const doses = calm ? null : timeline;
  const metric = metrics.includes(choice.metric) ? choice.metric : "weight";
  const day = dishDate(state, { from: choice.from, to: choice.date });

  const register = (key: StageMetric) => {
    if (key === "weight" || key === "water" || key === "sleep") openQuick(QUICK_VIEW[key], day);
    else {
      setDate(day);
      editMeal(null);
    }
  };
  const start = (key: StartItem["key"]) => register(key === "pesagem" ? "weight" : key === "agua" ? "water" : "calories");
  const when = stageWhen({ from: day, to: day }, today);
  return (
    <Page
      title={EVOLUCAO_TITLE}
      header={{
        actions: (
          <button
            type="button"
            className="icon-btn"
            aria-label={day === today ? ADD_LABEL[metric] : `${ADD_LABEL[metric]} em ${when}`}
            onClick={() => register(metric)}
          >
            <Phosphor name="plus" size={27} />
          </button>
        ),
      }}
    >
      <div className="evol" data-metric={metric}>
        <EvolStage
          choice={{ ...choice, metric }}
          metrics={metrics}
          onChange={(patch) => setChoice((current) => ({ ...current, ...patch }))}
          today={today}
          calm={calm}
          hidden={hidden}
          doses={doses?.applications.map((a) => a.date) ?? []}
          doseAt={(date) => (doses ? doseOn(doses, date) : null)}
          hiddenWeight={
            <HiddenWeight
              count={state.measurements.length}
              next={nextWeighIn(state, today)}
              onWeighIns={() => setSheet("weighins")}
              onAdjust={() => {
                openEspaco("preferencias");
                focusWhenReady(HIDE_BODY_SWITCH_ID);
              }}
            />
          }
          onWeighIns={() => setSheet("weighins")}
          onHow={() => setSheet("how")}
        />
        {state.measurements.length < STARTED_MEASUREMENTS && <StartRings items={startChecklist(state, today)} onOpen={start} />}
        <DayTable date={day} today={today} />
        <ScreenInsightChips screen="evolucao" />
        <EvolTools today={today} timeline={timeline} measures={level === "full" ? "tape" : hidden ? "form" : null} />
      </div>
      {sheet === "weighins" && <WeighInsSheet calm={calm} hidden={hidden} onClose={() => setSheet(null)} />}
      {sheet === "how" && (
        <HowWeCalculate privacy={insightPrivacy(profile, today)} hasDoses={doses !== null} onClose={() => setSheet(null)} />
      )}
    </Page>
  );
}
