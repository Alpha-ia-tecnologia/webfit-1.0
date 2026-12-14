import { Apple, ChevronDown, Coffee, Moon, MoonStar, Sun, type AppIcon } from "@/components/ui/icons";
import { useState } from "react";
import { Pressable, View, useWindowDimensions } from "react-native";
import { localDate, shiftDate } from "@shared/lib/domain";
import { mealChoices } from "@shared/lib/meals";
import { AppText, Button, DateField, Sheet, TimeField } from "@/components/ui";
import { makeStyles, useThemeColors } from "@/theme/theme";
import { fontSize } from "@/theme/tokens";
import { webAttrs } from "./web-a11y";

const ICONS: Record<string, AppIcon> = {
  "Café da manhã": Coffee,
  "Lanche da manhã": Apple,
  Almoço: Sun,
  "Lanche da tarde": Apple,
  Lanche: Apple,
  Jantar: Moon,
  Ceia: MoonStar,
};

/** "Hoje", "Ontem" ou "dd/mm". */
export function dayLabel(day: string): string {
  const today = localDate();
  if (day === today) return "Hoje";
  if (day === shiftDate(today, -1)) return "Ontem";
  return `${day.slice(8, 10)}/${day.slice(5, 7)}`;
}

type Props = {
  category: string;
  day: string;
  time: string;
  onChange: (next: { category?: string; day?: string; time?: string }) => void;
};

/** Até esta largura o nome e a data ficam mais juntos (o @media 380px do web). */
const NARROW_MAX_WIDTH = 380;

/**
 * "Jantar ⌄ Hoje, 19:30" no centro do cabeçalho: toque para trocar o tipo, a data ou o
 * horário da refeição.
 */
export function MealPill({ category, day, time, onChange }: Props) {
  const styles = useStyles();
  const colors = useThemeColors();
  const [isOpen, setOpen] = useState(false);
  // Telas estreitas (como o web até 380 px): menos espaço entre o nome e a data.
  const isNarrow = useWindowDimensions().width <= NARROW_MAX_WIDTH;
  const when = `${dayLabel(day)}, ${time}`;
  return (
    <View style={styles.row}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${category}, ${when} — alterar tipo, data ou horário`}
        {...webAttrs({ "aria-haspopup": "dialog" })}
        onPress={() => setOpen(true)}
        style={({ pressed }) => [styles.pill, pressed && styles.pressed]}
      >
        <AppText heading size={fontSize.xl} numberOfLines={1} style={styles.type}>
          {category}
        </AppText>
        <ChevronDown size={16} color={colors.text} />
        <View style={[styles.when, isNarrow && styles.whenNarrow]}>
          <AppText size={fontSize.md} color={colors.muted} numberOfLines={1}>
            {when}
          </AppText>
        </View>
      </Pressable>
      <Sheet
        visible={isOpen}
        title="Quando foi a refeição?"
        onClose={() => setOpen(false)}
        footer={<Button label="Pronto" onPress={() => setOpen(false)} wide />}
      >
        <View style={styles.chips} role="group" aria-label="Tipo de refeição">
          {mealChoices(category).map((c) => {
            const TypeIcon = ICONS[c] ?? Sun;
            const isOn = c === category;
            return (
              <Pressable
                key={c}
                accessibilityRole="button"
                accessibilityLabel={c}
                accessibilityState={{ selected: isOn }}
                {...webAttrs({ "aria-pressed": isOn })}
                onPress={() => onChange({ category: c })}
                style={({ pressed }) => [styles.chip, isOn && styles.chipOn, pressed && styles.pressed]}
              >
                <TypeIcon size={18} color={isOn ? colors.white : colors.text} />
                <AppText size={fontSize.md} color={isOn ? colors.white : colors.text}>
                  {c}
                </AppText>
              </Pressable>
            );
          })}
        </View>
        {/* Valor vazio não vale: a refeição mantém a data e o horário anteriores. */}
        <View style={styles.grid}>
          <DateField label="Data" value={day} max={localDate()} onChange={(next) => next && onChange({ day: next })} />
          <TimeField label="Horário" value={time} onChange={(next) => next && onChange({ time: next })} />
        </View>
      </Sheet>
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  row: { alignItems: "center" },
  pill: { flexDirection: "row", alignItems: "center", gap: 4, maxWidth: "100%", minHeight: 48, paddingVertical: 4 },

  pressed: { opacity: 0.7 },

  type: { flexShrink: 0 },
  when: { flexShrink: 1, minWidth: 0, marginLeft: 10 },
  whenNarrow: { marginLeft: 6 },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    minHeight: 44,
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderRadius: 12,
    backgroundColor: colors.surface2,
  },
  chipOn: { backgroundColor: colors.fill },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 12 },
}));
