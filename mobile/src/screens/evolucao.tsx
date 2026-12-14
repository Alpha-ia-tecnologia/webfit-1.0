import { useRouter } from "expo-router";
import { useMemo, useState } from "react";
import { View } from "react-native";
import { EVOLUCAO_TITLE } from "@shared/lib/copy";
import { localDate } from "@shared/lib/domain";
import { nextWeighIn, startChecklist, type StartItem } from "@shared/lib/evolution";
import { dishDate, stageMetrics, stageWhen, type StageMetric } from "@shared/lib/evolution-stage";
import { insightPrivacy } from "@shared/lib/progress-insights";
import { bodyNumbers, isCalmProfile } from "@shared/lib/space";
import { doseOn, doseTimeline } from "@shared/lib/treatment";
import { DayTable } from "@/components/evolucao/day-table";
import { EvolStage, type StageChoice } from "@/components/evolucao/evol-stage";
import { EvolTools } from "@/components/evolucao/evol-tools";
import { HiddenWeight } from "@/components/evolucao/hidden-weight";
import { HowWeCalculate } from "@/components/evolucao/how-we-calculate";
import { StartRings } from "@/components/evolucao/start-rings";
import { WeighInsSheet } from "@/components/evolucao/weigh-ins-sheet";
import { Screen } from "@/components/layout/screen";
import { ScreenInsightChips } from "@/components/signals/insight-chips";
import { IconButton } from "@/components/ui";
import { Plus } from "@/components/ui/icons";
import { espacoHref } from "@/lib/espaco-link";
import { useApp } from "@/state/app-context";
import { makeStyles } from "@/theme/theme";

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
export function EvolucaoScreen() {
  const styles = useStyles();
  const { state, openQuick, editMeal, setDate } = useApp();
  const router = useRouter();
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
  const add = day === today ? ADD_LABEL[metric] : `${ADD_LABEL[metric]} em ${when}`;
  return (
    <Screen
      header={{
        variant: "large",
        title: EVOLUCAO_TITLE,
        actions: <IconButton icon={Plus} variant="header" iconSize={27} accessibilityLabel={add} onPress={() => register(metric)} />,
      }}
      withTabBar
    >
      <View style={styles.page}>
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
              onAdjust={() => router.push(espacoHref("preferencias"))}
            />
          }
          onWeighIns={() => setSheet("weighins")}
          onHow={() => setSheet("how")}
        />
        {state.measurements.length < STARTED_MEASUREMENTS && <StartRings items={startChecklist(state, today)} onOpen={start} />}
        <DayTable date={day} today={today} />
        <ScreenInsightChips screen="evolucao" />
        <EvolTools today={today} timeline={timeline} measures={level === "full" ? "tape" : hidden ? "form" : null} />
      </View>
      <WeighInsSheet visible={sheet === "weighins"} calm={calm} hidden={hidden} onClose={() => setSheet(null)} />
      <HowWeCalculate visible={sheet === "how"} privacy={insightPrivacy(profile, today)} hasDoses={doses !== null} onClose={() => setSheet(null)} />
    </Screen>
  );
}

const useStyles = makeStyles(() => ({
  page: { gap: 18 },
}));
