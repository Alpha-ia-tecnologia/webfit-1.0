import { View } from "react-native";
import type { ReminderCard as ReminderItem } from "@shared/lib/reminder-center";
import { AppText } from "@/components/ui";
import { makeStyles, useThemeColors } from "@/theme/theme";
import { fontSize } from "@/theme/tokens";
import { REMINDER_ICON } from "./reminder-icons";

/**
 * Lembrete planejado (NOTIF-01), como o ReminderRow do web: ícone, título e horário ("Às 15:00",
 * "Amanhã · 08:30", "Qui, 24 set · 08:30"; nunca contagem regressiva). Só leitura: sem ações nem foco.
 */
export function ReminderRow({ card }: { card: ReminderItem }) {
  const styles = useStyles();
  const colors = useThemeColors();
  const Icon = REMINDER_ICON[card.type];
  return (
    <View role="listitem" testID="reminder-row" style={styles.row}>
      <View style={styles.icon} aria-hidden accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <Icon size={22} color={colors.text} />
      </View>
      <AppText size={fontSize.lg} lineHeight={fontSize.lg * 1.35} style={styles.title}>
        {card.title}
      </AppText>
      <AppText color={colors.muted} align="right" style={styles.when}>
        {card.when}
      </AppText>
    </View>
  );
}

/** Os planejados de uma seção, uma linha para cada (ul.reminder-list do web). */
export function ReminderRowList({ items }: { items: readonly ReminderItem[] }) {
  if (!items.length) return null;
  return (
    <View role="list">
      {items.map((card) => (
        <ReminderRow key={card.id} card={card} />
      ))}
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    minHeight: 56,
    paddingVertical: 8,
    borderTopWidth: 1,
    borderTopColor: colors.borderSoft,
  },
  icon: { width: 28, alignItems: "center" },
  title: { flex: 1, minWidth: 0 },
  when: { flexShrink: 0, maxWidth: "45%" },
}));
