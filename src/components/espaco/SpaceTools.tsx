import { useState } from "react";
import type { PhosphorName } from "../../design/phosphor";
import { splitAppointments } from "../../lib/appointments";
import { useApp } from "../../lib/context";
import { localDate, localTime } from "../../lib/domain";
import { REPORT_COPY } from "../../lib/report-copy";
import { bodyNumbers } from "../../lib/space";
import { appointmentFace } from "../../lib/space-face";
import { MeasurementModal } from "../evolucao/MeasurementModal";
import { TapeSheet } from "../evolucao/TapeSheet";
import { Phosphor } from "../icons";
import { Modal } from "../UI";
import { LazyReportSheet } from "./LazyReportSheet";
import { NextAppointment } from "./NextAppointment";

type Sheet = "appointment" | "report" | "tape" | "measures";
interface Tool {
  key: string;
  icon: PhosphorName;
  label: string;
  spoken: string;
  onOpen: () => void;
  isSheet: boolean;
}

/** Atalhos do Meu espaço: a data da próxima consulta, exames, relatório e medidas. */
export function SpaceTools({ onDocuments }: { onDocuments: () => void }) {
  const { state } = useApp();
  const [sheet, setSheet] = useState<Sheet | null>(null);
  const today = localDate();
  const { next } = splitAppointments(state.appointments, today, localTime());
  const face = appointmentFace(state.appointments, today);
  const level = bodyNumbers(state.profile!, today);
  const close = () => setSheet(null);
  const open = (target: Sheet) => () => setSheet(target);
  const tools: Tool[] = [
    {
      key: "consulta",
      icon: "calendarCheck",
      label: face.label,
      spoken: face.spoken,
      onOpen: next ? open("appointment") : onDocuments,
      isSheet: !!next,
    },
    { key: "exames", icon: "testTube", label: "Exames", spoken: "Exames e consultas", onOpen: onDocuments, isSheet: false },
    { key: "relatorio", icon: "fileText", label: "Relatório", spoken: REPORT_COPY.title, onOpen: open("report"), isSheet: true },
    // Perfil calmo não tem medidas; com os números ocultos, só o formulário em branco.
    ...(level === "calm"
      ? []
      : [
          {
            key: "medidas",
            icon: "ruler" as const,
            label: "Medidas",
            spoken: level === "full" ? "Medidas" : "Registrar medidas",
            onOpen: open(level === "full" ? "tape" : "measures"),
            isSheet: true,
          },
        ]),
  ];
  return (
    <>
      <div className="space-tools" role="group" aria-label="Atalhos">
        {tools.map((tool) => (
          <button
            key={tool.key}
            type="button"
            data-tool={tool.key}
            aria-label={tool.spoken}
            aria-haspopup={tool.isSheet ? "dialog" : undefined}
            onClick={tool.onOpen}
          >
            <Phosphor name={tool.icon} size={28} />
            {tool.label}
          </button>
        ))}
      </div>
      {sheet === "appointment" && next && (
        <Modal title="Próxima consulta" onClose={close} className="appointment-sheet">
          <NextAppointment appointment={next} today={today} />
          <button
            type="button"
            className="link-btn"
            onClick={() => {
              close();
              onDocuments();
            }}
          >
            Todas as consultas
          </button>
        </Modal>
      )}
      {sheet === "report" && <LazyReportSheet onClose={close} />}
      {sheet === "tape" && <TapeSheet onClose={close} onMore={open("measures")} />}
      {sheet === "measures" && <MeasurementModal onClose={close} />}
    </>
  );
}
