import type { ReactNode } from "react";
import { appointmentIcs, appointmentSpeech, appointmentWhen, icsFileName } from "../../lib/appointments";
import { useApp } from "../../lib/context";
import { downloadBlob } from "../../lib/storage";
import type { Appointment } from "../../types";
import { BellRing, ExternalLink } from "../icons";
import { DateBlock } from "./DateBlock";
import "./Documents.css";

/** Baixa o .ics com alarme 1 hora antes: quem lembra é o calendário do aparelho. */
export function useAppointmentReminder() {
  const { notify } = useApp();
  return (appointment: Appointment) => {
    downloadBlob(
      new Blob([appointmentIcs(appointment, new Date().toISOString())], { type: "text/calendar;charset=utf-8" }),
      icsFileName(appointment),
    );
    notify("Arquivo de agenda baixado. Abra-o para salvar o lembrete.", "info");
  };
}

/** A próxima consulta em destaque, com o link da sala e o lembrete. */
export function NextAppointment({
  appointment,
  today,
  kicker,
  menu,
}: {
  appointment: Appointment;
  today: string;
  kicker?: string;
  menu?: ReactNode;
}) {
  const remind = useAppointmentReminder();
  const { date, professional, registration, notes, url } = appointment;
  return (
    <article className="next-appointment" aria-labelledby="next-appointment-name">
      {kicker && <p className="eyebrow">{kicker}</p>}
      <div className="next-appointment-main">
        <DateBlock date={date} size="lg" />
        <div className="next-appointment-text">
          <h3 id="next-appointment-name">{professional}</h3>
          <p className="next-appointment-when">{appointmentWhen(appointment, today)}</p>
          {registration && <p className="hint">{registration}</p>}
          <p className="sr-only">{appointmentSpeech(appointment)}</p>
        </div>
        {menu}
      </div>
      {notes && <p className="next-appointment-notes">{notes}</p>}
      <div className="next-appointment-actions">
        <a className="btn btn-sm" href={url} target="_blank" rel="noopener noreferrer" aria-label="Abrir link da consulta">
          <ExternalLink size={16} aria-hidden="true" />
          Abrir link
        </a>
        <button
          type="button"
          className="btn-secondary btn-sm"
          aria-label={`Lembrar-me: salvar a consulta com ${professional} na agenda`}
          onClick={() => remind(appointment)}
        >
          <BellRing size={16} aria-hidden="true" />
          Lembrar-me
        </button>
      </div>
    </article>
  );
}
