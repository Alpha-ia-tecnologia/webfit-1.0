import { Clock } from "@/components/ui/icons";
import { useState } from "react";
import { Pressable, View } from "react-native";
import { localDate, shiftDate } from "@shared/lib/domain";
import { whenDayLabel } from "@shared/lib/wellbeing";
import { AppText, DateField, TimeField } from "@/components/ui";
import { makeStyles, useThemeColors } from "@/theme/theme";
import { fontSize } from "@/theme/tokens";

/**
 * "alterar" tem 36 px de altura visual. O react-native-web ignora hitSlop no Pressable: o toque de 44 px
 * é real e a margem negativa devolve o espaço dentro da faixa (que já tem 44 px).
 */
const TOGGLE_PAD = 4;

type Props = {
  day: string;
  time: string;
  /** "agora" enquanto o horário não foi tocado e o dia é hoje. */
  isNow: boolean;
  onDay: (day: string) => void;
  onTime: (time: string) => void;
};

/** "Hoje · agora", "Ontem · 12:20". */
export const whenText = ({ day, time, isNow }: Pick<Props, "day" | "time" | "isNow">) => {
  const today = localDate();
  return `${whenDayLabel(day, today, shiftDate(today, -1))} · ${isNow ? "agora" : time}`;
};

export function WhenFields({ day, time, onDay, onTime }: Omit<Props, "isNow">) {
  const styles = useStyles();
  return (
    <View style={styles.fields}>
      <DateField label="Data" value={day} onChange={onDay} max={localDate()} />
      <TimeField label="Horário" value={time} onChange={onTime} />
    </View>
  );
}

/**
 * "Hoje · agora ▸ alterar": a data e o horário ficam recolhidos até a pessoa querer trocar. É uma linha de
 * texto, com a ação sublinhada.
 */
export function WhenRow({ day, time, isNow, onDay, onTime }: Props) {
  const styles = useStyles();
  const colors = useThemeColors();
  const [isOpen, setOpen] = useState(false);
  return (
    <View style={styles.when}>
      <View style={styles.summary}>
        <Clock size={18} color={colors.muted} />
        <AppText size={fontSize.md} style={styles.label}>
          {whenText({ day, time, isNow })}
        </AppText>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={isOpen ? "Recolher data e horário" : "Alterar data e horário"}
          accessibilityState={{ expanded: isOpen }}
          aria-expanded={isOpen}
          onPress={() => setOpen(!isOpen)}
          style={({ pressed }) => [styles.toggle, pressed && styles.togglePressed]}
        >
          <AppText size={fontSize.md} underline>
            {isOpen ? "pronto" : "alterar"}
          </AppText>
        </Pressable>
      </View>
      {isOpen && <WhenFields day={day} time={time} onDay={onDay} onTime={onTime} />}
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  when: { gap: 12 },
  summary: { flexDirection: "row", alignItems: "center", gap: 8, minHeight: 44, paddingVertical: 0 },

  label: { flex: 1, fontVariant: ["lining-nums", "tabular-nums"] },
  toggle: {
    alignItems: "center",
    minHeight: 44,
    marginVertical: -TOGGLE_PAD,
    paddingVertical: 6,
    paddingHorizontal: 0,
    justifyContent: "center",
  },

  togglePressed: { opacity: 0.7 },
  fields: { flexDirection: "row", flexWrap: "wrap", gap: 12 },
}));
