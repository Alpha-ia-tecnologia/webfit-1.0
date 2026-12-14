import { useState, type Ref } from "react";
import { Pressable, View } from "react-native";
import type { PhosphorName } from "@shared/design/phosphor";
import { splitAppointments } from "@shared/lib/appointments";
import { localDate, localTime } from "@shared/lib/domain";
import { REPORT_COPY } from "@shared/lib/report-copy";
import { bodyNumbers } from "@shared/lib/space";
import { appointmentFace } from "@shared/lib/space-face";
import { MeasurementSheet } from "@/components/evolucao/measurement-sheet";
import { TapeSheet } from "@/components/evolucao/tape-sheet";
import { webAttrs } from "@/components/refeicao/web-a11y";
import { AppText, Button, Sheet } from "@/components/ui";
import { Phosphor } from "@/components/ui/icons";
import { useApp } from "@/state/app-context";
import { makeStyles, useThemeColors } from "@/theme/theme";
import { fontSize } from "@/theme/tokens";
import { NextAppointment } from "./next-appointment";
import { ReportSheet } from "./report-sheet";

type SheetKind = "appointment" | "report" | "tape" | "measures";
type ToolKey = "consulta" | "exames" | "relatorio" | "medidas";
/** Atalhos que abrem "Exames e consultas": ao voltar, o foco volta para quem abriu. */
export type DocumentsTool = Extract<ToolKey, "consulta" | "exames">;
interface Tool {
  key: ToolKey;
  icon: PhosphorName;
  label: string;
  spoken: string;
  onOpen: () => void;
  isSheet: boolean;
}

/** Atalhos do Meu espaço (SpaceTools do web): a data da próxima consulta, exames, relatório e medidas. */
export function SpaceTools({ onDocuments, toolRef }: { onDocuments: (from: DocumentsTool) => void; toolRef: (key: string) => Ref<View> }) {
  const styles = useStyles();
  const colors = useThemeColors();
  const { state, clock } = useApp();
  const [sheet, setSheet] = useState<SheetKind | null>(null);
  const today = localDate(clock);
  const time = localTime(clock);
  const { next } = splitAppointments(state.appointments, today, time);
  const face = appointmentFace(state.appointments, today, time);
  const level = bodyNumbers(state.profile!, today);
  const close = () => setSheet(null);
  const open = (target: SheetKind) => () => setSheet(target);
  const tools: Tool[] = [
    {
      key: "consulta",
      icon: "calendarCheck",
      label: face.label,
      spoken: face.spoken,
      onOpen: next ? open("appointment") : () => onDocuments("consulta"),
      isSheet: !!next,
    },
    { key: "exames", icon: "testTube", label: "Exames", spoken: "Exames e consultas", onOpen: () => onDocuments("exames"), isSheet: false },
    { key: "relatorio", icon: "fileText", label: "Relatório", spoken: REPORT_COPY.title, onOpen: open("report"), isSheet: true },
  ];
  // Perfil calmo não tem medidas; com os números ocultos, só o formulário em branco.
  if (level !== "calm")
    tools.push({
      key: "medidas",
      icon: "ruler",
      label: "Medidas",
      spoken: level === "full" ? "Medidas" : "Registrar medidas",
      onOpen: open(level === "full" ? "tape" : "measures"),
      isSheet: true,
    });
  return (
    <>
      <View role="group" accessibilityLabel="Atalhos" style={styles.tools} testID="space-tools">
        {tools.map((tool) => (
          <Pressable
            key={tool.key}
            ref={toolRef(tool.key)}
            accessibilityRole="button"
            accessibilityLabel={tool.spoken}
            {...webAttrs({ "aria-haspopup": tool.isSheet ? "dialog" : undefined })}
            onPress={tool.onOpen}
            style={({ pressed }) => [styles.tool, pressed && styles.pressed]}
          >
            <Phosphor name={tool.icon} size={28} color={colors.text} />
            <AppText size={fontSize.base} numberOfLines={1}>
              {tool.label}
            </AppText>
          </Pressable>
        ))}
      </View>
      {sheet === "appointment" && next ? (
        <Sheet visible title="Próxima consulta" onClose={close}>
          <NextAppointment appointment={next} today={today} />
          <Button
            label="Todas as consultas"
            variant="link"
            style={styles.all}
            onPress={() => {
              close();
              onDocuments("consulta");
            }}
          />
        </Sheet>
      ) : null}
      {sheet === "report" && <ReportSheet onClose={close} />}
      {sheet === "tape" && <TapeSheet onClose={close} onMore={open("measures")} />}
      {level !== "calm" && <MeasurementSheet visible={sheet === "measures"} onClose={close} />}
    </>
  );
}

const useStyles = makeStyles((colors) => ({
  tools: { flexDirection: "row", marginTop: 16, paddingTop: 8, borderTopWidth: 1, borderTopColor: colors.tableLine },
  tool: { flex: 1, minWidth: 0, minHeight: 76, alignItems: "center", justifyContent: "center", gap: 6, borderRadius: 14 },
  pressed: { backgroundColor: colors.surface2 },
  all: { alignSelf: "center" },
}));
