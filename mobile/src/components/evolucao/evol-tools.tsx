import { useMemo, useState } from "react";
import { Pressable, View } from "react-native";
import type { PhosphorName } from "@shared/design/phosphor";
import { shiftDate } from "@shared/lib/domain";
import { REPORT_COPY } from "@shared/lib/report-copy";
import type { DoseTimeline } from "@shared/lib/treatment";
import { weekRecap } from "@shared/lib/week-recap";
import { ReportSheet } from "@/components/espaco/report-sheet";
import { webAttrs } from "@/components/refeicao/web-a11y";
import { WeekStories } from "@/components/semana/week-stories";
import { AppText, FlatCards, SegmentedControl, Sheet } from "@/components/ui";
import { Phosphor } from "@/components/ui/icons";
import { useApp } from "@/state/app-context";
import { makeStyles, useThemeColors } from "@/theme/theme";
import { fontSize } from "@/theme/tokens";
import { MeasurementSheet } from "./measurement-sheet";
import { TapeSheet } from "./tape-sheet";
import { TreatmentEvolCard } from "./treatment-evol-card";
import { WellbeingCard } from "./wellbeing-card";

type SheetKind = "measures" | "form" | "treatment" | "week" | "wellbeing" | "report";
interface Tool {
  sheet: SheetKind;
  icon: PhosphorName;
  label: string;
  spoken: string;
}
const PERIODS = [
  { value: "7", label: "7 dias" },
  { value: "28", label: "28 dias" },
] as const;

/** Bem-estar e sono na folha: o mesmo cartão, com o próprio período de 7 ou 28 dias. */
function WellbeingSheetBody({ today }: { today: string }) {
  const [period, setPeriod] = useState<"7" | "28">("7");
  const days = Number(period);
  const dates = useMemo(() => Array.from({ length: days }, (_, i) => shiftDate(today, i - (days - 1))), [days, today]);
  return (
    <>
      <SegmentedControl label="Período dos gráficos diários" segments={PERIODS} value={period} onChange={setPeriod} />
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
  const styles = useStyles();
  const colors = useThemeColors();
  const { state } = useApp();
  const [sheet, setSheet] = useState<SheetKind | null>(null);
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
  return (
    <>
      <View role="group" accessibilityLabel="Mais da sua evolução" style={styles.tools}>
        {tools
          .filter((tool): tool is Tool => tool !== false)
          .map((tool) => (
            <Pressable
              key={tool.label}
              accessibilityRole="button"
              accessibilityLabel={tool.spoken}
              {...webAttrs({ "aria-haspopup": "dialog" })}
              onPress={() => setSheet(tool.sheet)}
              style={({ pressed }) => [styles.tool, pressed && styles.pressed]}
            >
              <Phosphor name={tool.icon} size={28} color={colors.text} />
              <AppText size={fontSize.base} numberOfLines={1}>
                {tool.label}
              </AppText>
            </Pressable>
          ))}
      </View>
      {sheet === "measures" && <TapeSheet onClose={close} onMore={() => setSheet("form")} />}
      {measures !== null && <MeasurementSheet visible={sheet === "form"} onClose={close} />}
      <Sheet visible={sheet === "wellbeing"} title="Humor e sono" onClose={close}>
        <FlatCards>
          <WellbeingSheetBody today={today} />
        </FlatCards>
      </Sheet>
      {timeline && (
        <Sheet visible={sheet === "treatment"} title="Medicação e locais" onClose={close}>
          <FlatCards>
            <TreatmentEvolCard timeline={timeline} injections={state.injections} today={today} />
          </FlatCards>
        </Sheet>
      )}
      {sheet === "week" && recap && <WeekStories recap={recap} onClose={close} />}
      {sheet === "report" && <ReportSheet onClose={close} />}
    </>
  );
}

const useStyles = makeStyles((colors) => ({
  tools: { flexDirection: "row" },
  tool: { flex: 1, minWidth: 0, minHeight: 76, alignItems: "center", justifyContent: "center", gap: 6, borderRadius: 14 },
  pressed: { backgroundColor: colors.surface2 },
}));
