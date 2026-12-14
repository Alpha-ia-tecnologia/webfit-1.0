import { Moon } from "@/components/ui/icons";
import { View } from "react-native";
import { REMINDER_COPY, type ReminderPreview } from "@shared/lib/reminder-center";
import { AppText, Button, Card, EmptyArt } from "@/components/ui";
import { makeStyles, useThemeColors } from "@/theme/theme";
import { fontSize } from "@/theme/tokens";
import { REMINDER_ICON } from "./reminder-icons";

const HIDDEN = {
  "aria-hidden": true,
  accessibilityElementsHidden: true,
  importantForAccessibility: "no-hide-descendants",
} as const;
/** Largura do texto do estado ilustrado (max-width: 34ch do web). */
const TEXT_WIDTH = 300;

type Props = {
  preview: ReminderPreview;
  onEnable: () => void;
  onAdjust: () => void;
};

/**
 * Lembretes desligados (NOTIF-01): ilustração, um convite gentil para ativar e "Como ficaria hoje",
 * a agenda do dia como se estivessem ligados (sem medidas para perfis sensíveis, herdado da agenda).
 */
export function RemindersOff({ preview, onEnable, onAdjust }: Props) {
  const styles = useStyles();
  const colors = useThemeColors();
  return (
    <Card testID="reminders-off" style={styles.card}>
      <EmptyArt kind="notifications" />
      <AppText heading accessibilityRole="header" size={fontSize["3xl"]} align="center">
        {REMINDER_COPY.offTitle}
      </AppText>
      <AppText size={fontSize.lg} color={colors.muted} align="center" style={styles.text}>
        {REMINDER_COPY.offText}
      </AppText>
      <Button label={REMINDER_COPY.enable} onPress={onEnable} style={styles.center} />
      <View style={styles.preview}>
        <AppText heading accessibilityRole="header" size={fontSize.xl} align="center">
          {REMINDER_COPY.previewTitle}
        </AppText>
        {preview.chips.length ? (
          <View role="list" testID="reminders-preview" style={styles.chips}>
            {preview.chips.map((chip, index) => {
              const Icon = REMINDER_ICON[chip.type];
              return (
                <View key={`${chip.time}-${chip.label}-${index}`} role="listitem" style={styles.chip}>
                  <View {...HIDDEN}>
                    <Icon size={18} color={colors.text} />
                  </View>
                  <AppText size={fontSize.md} color={colors.muted}>
                    <AppText size={fontSize.md}>{chip.time}</AppText>
                    {` ${chip.label}`}
                  </AppText>
                </View>
              );
            })}
          </View>
        ) : (
          <AppText size={fontSize.md} color={colors.muted} align="center">
            {REMINDER_COPY.previewEmpty}
          </AppText>
        )}
        {preview.quiet ? (
          <View testID="reminders-quiet-chip" style={styles.quiet}>
            <View {...HIDDEN}>
              <Moon size={18} color={colors.text} />
            </View>
            <AppText size={fontSize.md} color={colors.muted}>
              {preview.quiet}
            </AppText>
          </View>
        ) : null}
      </View>
      <Button variant="text" label={REMINDER_COPY.adjust} onPress={onAdjust} style={styles.center} />
    </Card>
  );
}

const useStyles = makeStyles((colors) => ({
  card: { alignItems: "center", paddingTop: 28, paddingBottom: 16, gap: 10, borderTopWidth: 0 },
  text: { maxWidth: TEXT_WIDTH },
  center: { alignSelf: "center" },
  preview: {
    alignSelf: "stretch",
    alignItems: "center",
    gap: 10,
    marginTop: 14,
    paddingTop: 18,
    borderTopWidth: 1,
    borderTopColor: colors.borderSoft,
  },
  chips: { flexDirection: "row", flexWrap: "wrap", justifyContent: "center", columnGap: 16, rowGap: 6 },
  chip: { flexDirection: "row", alignItems: "center", gap: 6, minHeight: 32 },
  quiet: { flexDirection: "row", alignItems: "center", gap: 6, minHeight: 32 },
}));
