import { useMemo, useState, type ReactNode } from "react";
import type { PhosphorName } from "../../design/phosphor";
import { useApp } from "../../lib/context";
import { shiftDate } from "../../lib/domain";
import { REPORT_COPY } from "../../lib/report-copy";
import type { DoseTimeline } from "../../lib/treatment";
import { weekRecap } from "../../lib/week-recap";
import { LazyReportSheet } from "../espaco/LazyReportSheet";
import { Phosphor } from "../icons";
import { SegmentedControl } from "../SegmentedControl";
import { WeekStoriesSheet } from "../semana/WeekStoriesSheet";
import { EvolSheet } from "./EvolSheet";
import { MeasurementModal } from "./MeasurementModal";
import { TapeSheet } from "./TapeSheet";
import { TreatmentEvolCard } from "./TreatmentEvolCard";
import { WellbeingCard } from "./WellbeingCard";

type Sheet = "measures" | "form" | "treatment" | "week" | "wellbeing" | "report";
interface Tool {
  sheet: Sheet;
  icon: PhosphorName;
  label: string;
  spoken: string;
}

/** Bem-estar e sono na folha: o mesmo cartão, com o próprio período de 7 ou 28 dias. */
function WellbeingSheetBody({ today }: { today: string }) {
  const [period, setPeriod] = useState<"7" | "28">("7");
  const days = Number(period);
  const dates = useMemo(
    () => Array.from({ length: days }, (_, i) => shiftDate(today, i - (days - 1))),
    [days, today],
  );
  return (
    <>
      <SegmentedControl
        label="Período dos gráficos diários"
        segments={[
          { value: "7", label: "7 dias" },
          { value: "28", label: "28 dias" },
        ]}
        value={period}
        onChange={setPeriod}
      />
      <WellbeingCard dates={dates} today={today} />
    </>
  );
}

/**
 * O resto da Evolução em ícones, um toque cada: medidas (só com os números do corpo à vista; ocultos, o formulário
 * sem valores), caneta (com aplicações), humor, a semana em partes (com registros) e o relatório.
 */
export function EvolTools({
  today,
  timeline,
  measures,
}: {
  today: string;
  timeline: DoseTimeline | null;
  /** "tape": a silhueta; "form": números ocultos, campos vazios; null em perfil calmo. */
  measures: "tape" | "form" | null;
}) {
  const { state } = useApp();
  const [sheet, setSheet] = useState<Sheet | null>(null);
  const recap = useMemo(() => weekRecap(state, today), [state, today]);
  const close = () => setSheet(null);
  const tools: (Tool | false)[] = [
    measures !== null && {
      sheet: measures === "tape" ? "measures" : "form",
      icon: "ruler",
      label: "Medidas",
      spoken: measures === "tape" ? "Medidas" : "Registrar medidas",
    },
    timeline !== null && { sheet: "treatment", icon: "syringe", label: "Caneta", spoken: "Caneta: medicação e locais" },
    { sheet: "wellbeing", icon: "smiley", label: "Humor", spoken: "Humor e sono" },
    recap !== null && { sheet: "week", icon: "play", label: "Semana", spoken: `Ver sua semana, ${recap.week.label}` },
    { sheet: "report", icon: "fileText", label: "Relatório", spoken: REPORT_COPY.title },
  ];
  const sheets: Record<Sheet, () => ReactNode> = {
    measures: () => <TapeSheet onClose={close} onMore={() => setSheet("form")} />,
    form: () => <MeasurementModal onClose={close} />,
    wellbeing: () => (
      <EvolSheet title="Humor e sono" onClose={close}>
        <WellbeingSheetBody today={today} />
      </EvolSheet>
    ),
    treatment: () =>
      timeline && (
        <EvolSheet title="Medicação e locais" onClose={close}>
          <TreatmentEvolCard timeline={timeline} injections={state.injections} today={today} />
        </EvolSheet>
      ),
    week: () => recap && <WeekStoriesSheet recap={recap} onClose={close} />,
    report: () => <LazyReportSheet onClose={close} />,
  };
  return (
    <>
      <div className="evol-tools" role="group" aria-label="Mais da sua evolução">
        {tools
          .filter((tool): tool is Tool => tool !== false)
          .map((tool) => (
            <button key={tool.label} type="button" aria-label={tool.spoken} aria-haspopup="dialog" onClick={() => setSheet(tool.sheet)}>
              <Phosphor name={tool.icon} size={28} />
              {tool.label}
            </button>
          ))}
      </div>
      {sheet && sheets[sheet]()}
    </>
  );
}
