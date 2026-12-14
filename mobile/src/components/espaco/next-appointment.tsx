import type { ReactNode } from "react";
import { Linking, Platform, View } from "react-native";
import { appointmentIcs, appointmentSpeech, appointmentWhen, icsFileName, utf8Base64 } from "@shared/lib/appointments";
import type { Appointment } from "@shared/types";
import { srOnly } from "@/components/refeicao/web-a11y";
import { AppText, Button } from "@/components/ui";
import { Bell, ExternalLink } from "@/components/ui/icons";
import { shareDataUrl } from "@/lib/storage";
import { useApp } from "@/state/app-context";
import { makeStyles, useThemeColors } from "@/theme/theme";
import { fontSize } from "@/theme/tokens";
import { DateBlock } from "./date-block";

/** No web o arquivo é baixado; no aparelho abre o compartilhamento (calendário, arquivos). */
const REMINDER_TOAST =
  Platform.OS === "web"
    ? "Arquivo de agenda baixado. Abra-o para salvar o lembrete."
    : "Arquivo de agenda pronto. Abra-o no calendário para salvar o lembrete.";

/** O link da sala e o .ics com alarme 1 hora antes: quem lembra é o calendário do aparelho. */
export function useAppointmentActions() {
  const { notify } = useApp();
  return {
    remind: (appointment: Appointment) => {
      const ics = appointmentIcs(appointment, new Date().toISOString());
      void shareDataUrl(`data:text/calendar;base64,${utf8Base64(ics)}`, icsFileName(appointment), "text/calendar")
        .then(() => notify(REMINDER_TOAST, "info"))
        .catch((e: Error) => notify(e.message, "warning"));
    },
    openLink: (appointment: Appointment) =>
      void Linking.openURL(appointment.url).catch(() => notify("Não foi possível abrir o link da consulta.", "warning")),
  };
}

/** A próxima consulta em destaque (NextAppointment do web), com o link da sala e o lembrete. */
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
  const styles = useStyles();
  const colors = useThemeColors();
  const { remind, openLink } = useAppointmentActions();
  const { date, professional, registration, notes } = appointment;
  return (
    <View style={styles.next} testID="next-appointment">
      {kicker ? (
        <AppText size={fontSize.md} color={colors.muted}>
          {kicker}
        </AppText>
      ) : null}
      <View style={styles.row}>
        <DateBlock date={date} size="lg" />
        <View style={styles.text}>
          <AppText heading size={fontSize.lg} accessibilityRole="header">
            {professional}
          </AppText>
          <AppText size={fontSize.md}>{appointmentWhen(appointment, today)}</AppText>
          {registration ? (
            <AppText size={fontSize.sm} color={colors.muted}>
              {registration}
            </AppText>
          ) : null}
          <AppText style={srOnly}>{appointmentSpeech(appointment)}</AppText>
        </View>
        {menu}
      </View>
      {notes ? <AppText size={fontSize.md}>{notes}</AppText> : null}
      <View style={styles.actions}>
        <Button
          label="Abrir link"
          accessibilityLabel="Abrir link da consulta"
          size="sm"
          icon={ExternalLink}
          onPress={() => openLink(appointment)}
        />
        <Button
          label="Lembrar-me"
          accessibilityLabel={`Lembrar-me: salvar a consulta com ${professional} na agenda`}
          variant="secondary"
          size="sm"
          icon={Bell}
          onPress={() => remind(appointment)}
        />
      </View>
    </View>
  );
}

const useStyles = makeStyles(() => ({
  next: { gap: 10 },
  row: { flexDirection: "row", alignItems: "center", gap: 12 },
  text: { flex: 1, minWidth: 0, gap: 2 },
  actions: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
}));
