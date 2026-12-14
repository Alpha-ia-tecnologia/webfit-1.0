import { Bell, ExternalLink, Plus, Trash2 } from "@/components/ui/icons";
import { View } from "react-native";
import { appointmentSpeech, appointmentWhen, splitAppointments } from "@shared/lib/appointments";
import { localDate, localTime } from "@shared/lib/domain";
import type { Appointment } from "@shared/types";
import { srOnly } from "@/components/refeicao/web-a11y";
import { AppText, Button, Card, Disclosure, Empty, OverflowMenu, type MenuItem } from "@/components/ui";
import { useApp } from "@/state/app-context";
import { makeStyles, useThemeColors } from "@/theme/theme";
import { fontSize } from "@/theme/tokens";
import { DateBlock } from "./date-block";
import { NextAppointment, useAppointmentActions } from "./next-appointment";

/**
 * Consultas como agenda (ESPACO-11): a próxima em destaque com bloco de data, "Abrir link" e
 * "Lembrar-me" (arquivo .ics com alarme 1 hora antes), as seguintes em linhas e as anteriores
 * recolhidas. Registrar aqui não agenda com o profissional.
 */
export function AppointmentsCard({ onAdd }: { onAdd: () => void }) {
  const styles = useStyles();
  const colors = useThemeColors();
  const { state, commit, clock } = useApp();
  const { remind, openLink } = useAppointmentActions();
  const today = localDate(clock);
  const { next, upcoming, past } = splitAppointments(state.appointments, today, localTime(clock));

  const remove = (appointment: Appointment) =>
    void commit(
      (s) => ({ ...s, appointments: s.appointments.filter((a) => a.id !== appointment.id) }),
      "Consulta removida.",
      {
        label: "Desfazer",
        onAction: () =>
          void commit(
            (s) =>
              s.appointments.some((a) => a.id === appointment.id)
                ? s
                : { ...s, appointments: [...s.appointments, appointment] },
            "Consulta restaurada.",
          ),
      },
    );
  const menuFor = (a: Appointment, isPast: boolean): MenuItem[] => [
    ...(isPast
      ? []
      : [
          { label: "Abrir link da consulta", icon: ExternalLink, onSelect: () => openLink(a) },
          { label: "Lembrar-me", icon: Bell, onSelect: () => remind(a) },
        ]),
    { label: "Remover consulta", icon: Trash2, onSelect: () => remove(a) },
  ];

  return (
    <Card>
      <View style={styles.headRow}>
        <AppText heading size={fontSize["2xl"]} style={styles.grow} accessibilityRole="header">
          Minhas consultas
        </AppText>
        <Button label="Registrar consulta" variant="secondary" size="sm" icon={Plus} onPress={onAdd} />
      </View>
      <AppText size={fontSize.sm} color={colors.muted}>
        Consultas já combinadas com seu profissional. Registrar aqui não agenda.
      </AppText>
      {!next && !past.length ? <Empty art="calendar">Nenhuma consulta registrada.</Empty> : null}
      {next ? (
        <NextAppointment
          appointment={next}
          today={today}
          kicker="Próxima consulta"
          menu={<OverflowMenu label={`Mais ações: consulta com ${next.professional}`} items={menuFor(next, true)} />}
        />
      ) : null}
      {upcoming.length > 0 && (
        <View role="list" aria-label="Consultas seguintes">
          {upcoming.map((a) => (
            <AppointmentRow key={a.id} appointment={a} today={today} items={menuFor(a, false)} />
          ))}
        </View>
      )}
      {past.length > 0 && (
        <Disclosure title={`Consultas anteriores (${past.length})`}>
          <View role="list">
            {past.map((a) => (
              <AppointmentRow key={a.id} appointment={a} today={today} items={menuFor(a, true)} />
            ))}
          </View>
        </Disclosure>
      )}
    </Card>
  );
}

function AppointmentRow({ appointment: a, today, items }: { appointment: Appointment; today: string; items: MenuItem[] }) {
  const styles = useStyles();
  const colors = useThemeColors();
  return (
    <View role="listitem" style={styles.row} testID="appointment-row">
      <DateBlock date={a.date} size="sm" />
      <View style={styles.grow}>
        <AppText size={fontSize.md}>
          {a.professional}
        </AppText>
        <AppText size={fontSize.sm} color={colors.muted}>
          {appointmentWhen(a, today)}
        </AppText>
        <AppText style={srOnly}>{appointmentSpeech(a)}</AppText>
      </View>
      <OverflowMenu label={`Mais ações: consulta com ${a.professional}`} items={items} />
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  grow: { flex: 1, minWidth: 0, gap: 2 },
  headRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    minHeight: 56,
    paddingVertical: 8,
    borderTopWidth: 1,
    borderTopColor: colors.borderSoft,
  },
}));
