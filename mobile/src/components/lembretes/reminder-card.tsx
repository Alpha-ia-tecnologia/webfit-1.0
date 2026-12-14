import { Check } from "@/components/ui/icons";
import { View } from "react-native";
import { openLabel, REMINDER_COPY, type ReminderCard as ReminderItem } from "@shared/lib/reminder-center";
import { srOnly } from "@/components/refeicao/web-a11y";
import { AppText, Button, IconButton } from "@/components/ui";
import { makeStyles, useThemeColors } from "@/theme/theme";
import { fontSize, radius } from "@/theme/tokens";
import { REMINDER_ICON } from "./reminder-icons";

/** Some do leitor de tela (desenho que repete o texto ao lado). */
const HIDDEN = {
  "aria-hidden": true,
  accessibilityElementsHidden: true,
  importantForAccessibility: "no-hide-descendants",
} as const;

type Props = {
  card: ReminderItem;
  /** Atalho do tipo ("+250 ml", "Concluir", "Registrar"); só existe quando `card.quick` existe. */
  onQuick?: () => void;
  onOpen: () => void;
  onRead: () => void;
};

/**
 * Lembrete devido ou já lido (NOTIF-01), igual ao ReminderCard do web: ícone, título,
 * quando, texto, progresso da água e as ações. A aplicação nunca tem atalho: só "Abrir registro"
 * (Seringa e dose) ou marcar como lido. Sem cores de alerta: o que não foi lido está em "Agora",
 * com o botão de marcar como lido, e é dito ao leitor de tela.
 */
export function ReminderCard({ card, onQuick, onOpen, onRead }: Props) {
  const styles = useStyles();
  const colors = useThemeColors();
  const isDue = card.status === "due";
  const isRead = card.status === "read";
  const Icon = REMINDER_ICON[card.type];
  return (
    <View role="listitem">
      <View testID="reminder-card" style={styles.card}>
        <View {...HIDDEN} style={styles.icon}>
          <Icon size={24} color={colors.text} />
        </View>
        <View style={styles.main}>
          <View style={styles.head}>
            <AppText heading accessibilityRole="header" size={fontSize.lg} color={isRead ? colors.muted : colors.text} style={styles.title}>
              {card.title}
            </AppText>
            {isDue && (
              <AppText testID="reminder-unread-dot" style={srOnly}>
                {`${REMINDER_COPY.unread}.`}
              </AppText>
            )}
            <AppText color={colors.muted} style={styles.when}>
              {card.when}
            </AppText>
          </View>
          <AppText size={fontSize.md} color={colors.muted} lineHeight={fontSize.md * 1.45}>
            {card.description}
          </AppText>
          {card.meta ? (
            <AppText size={fontSize.md}>
              {card.meta}
            </AppText>
          ) : null}
          {card.progress !== null ? (
            <View {...HIDDEN} testID="reminder-progress" style={styles.track}>
              <View style={[styles.fill, { width: `${card.progress}%` }]} />
            </View>
          ) : null}
          <View style={styles.actions}>
            {card.quick && onQuick ? (
              <Button
                variant="secondary"
                size="sm"
                label={card.quick.label}
                accessibilityLabel={card.quick.aria}
                onPress={onQuick}
                style={styles.quick}
              />
            ) : null}
            <Button variant="text" label={openLabel(card.type)} onPress={onOpen} style={styles.open} />
            {isDue ? (
              <View style={styles.readAction}>
                <IconButton icon={Check} accessibilityLabel={REMINDER_COPY.markRead(card.title)} onPress={onRead} />
              </View>
            ) : null}
          </View>
        </View>
      </View>
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  card: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 14,
    paddingVertical: 16,
    borderTopWidth: 1,
    borderTopColor: colors.borderSoft,
  },
  icon: { width: 28, alignItems: "center" },
  main: { flex: 1, minWidth: 0, gap: 4 },
  head: { flexDirection: "row", flexWrap: "wrap", alignItems: "baseline", columnGap: 8, rowGap: 2 },
  title: { flexGrow: 1, flexShrink: 1, flexBasis: 120 },
  when: { marginLeft: "auto" },
  track: { height: 4, maxWidth: 280, borderRadius: radius.pill, backgroundColor: colors.waterWash, overflow: "hidden", marginTop: 4 },
  fill: { height: "100%", borderRadius: radius.pill, backgroundColor: colors.waterDeep },
  actions: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", columnGap: 10, rowGap: 4, marginTop: 6 },
  quick: { minHeight: 44, alignSelf: "center" },
  open: { alignSelf: "center" },
  readAction: { marginLeft: "auto" },
}));
