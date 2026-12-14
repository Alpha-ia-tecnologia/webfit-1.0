import { useEffect, useRef, useState } from "react";
import { PanResponder, Pressable, View } from "react-native";
import { presenceLabel, weekPresence, type DayPresence } from "@shared/lib/diary-day";
import { localDate, shiftDate } from "@shared/lib/domain";
import { dateStrip, type StripDay } from "@shared/lib/today";
import { webAttrs } from "@/components/refeicao/web-a11y";
import { AppText, DatePickerSheet, IconButton } from "@/components/ui";
import { CalendarDays } from "@/components/ui/icons";
import { useApp } from "@/state/app-context";
import { makeStyles, useThemeColors } from "@/theme/theme";
import { fontSize } from "@/theme/tokens";

type Props = { value: string; onChange: (date: string) => void };

const WEEK_DAYS = 7;
/** Deslocamento horizontal mínimo, em px, para o gesto contar como troca de semana. */
const SWIPE_MIN_PX = 48;
/** A partir daqui o gesto horizontal deixa de ser um toque no dia. */
const SWIPE_START_PX = 12;
/** 2 px (não os 4 do web): a 360 px os 7 dias ainda têm alvo real de 44 px (os dias não têm caixa visível). */
const CHIP_GAP = 2;
/** Círculo do dia. */
const DAY = 38;

/** "D", "S", "T"…: a letra do dia da semana. */
const dayLetter = (date: string) =>
  new Date(`${date}T12:00:00`).toLocaleDateString("pt-BR", { weekday: "short" }).charAt(0).toUpperCase();

/** Um dia da faixa: botão com o nome completo (e o que foi registrado) para o leitor de tela. */
function DayChip({ day, presence, isActive, onPress }: { day: StripDay; presence: DayPresence; isActive: boolean; onPress: () => void }) {
  const styles = useStyles();
  const colors = useThemeColors();
  const logged = presenceLabel(presence);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={logged ? `${day.aria}, com ${logged}` : day.aria}
      accessibilityState={{ selected: isActive }}
      {...webAttrs({ "aria-pressed": isActive, "aria-current": day.isToday ? "date" : undefined })}
      testID={`week-chip-${day.date}`}
      onPress={onPress}
      style={({ pressed }) => [styles.chip, pressed && styles.pressed]}
    >
      <AppText size={fontSize.sm} color={colors.muted} lineHeight={14} maxFontSizeMultiplier={1.2}>
        {dayLetter(day.date)}
      </AppText>
      {/* Vendo outro dia, hoje continua marcado, só com o contorno. */}
      {/* collapsable: sem ele, no Android, o dia que ganha a cor depois nasce sem o raio e vira um quadrado. */}
      <View collapsable={false} style={[styles.day, isActive && styles.sun, day.isToday && !isActive && styles.today]}>
        <AppText size={fontSize.lg} lineHeight={20} color={isActive ? colors.plateInk : colors.text} maxFontSizeMultiplier={1.2}>
          {Number(day.date.slice(8))}
        </AppText>
      </View>
    </Pressable>
  );
}

/**
 * Os 7 dias no alto do Diário (WeekStrip do web): só o número, com o escolhido no círculo amarelo. Sem marca de falta
 * nem sequência. Deslizar para a esquerda avança uma semana e para a direita volta (nunca além de hoje).
 */
export function WeekStrip({ value, onChange }: Props) {
  const styles = useStyles();
  const { state } = useApp();
  const today = localDate();
  const days = dateStrip(value, today);
  const presence = weekPresence(
    state.diary,
    state.habits,
    days.map((d) => d.date),
  );
  // O gesto é criado uma vez; ele lê o dia e o callback atuais por aqui.
  const latest = useRef({ value, today, onChange });
  useEffect(() => {
    latest.current = { value, today, onChange };
  });
  const swipe = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponderCapture: (_event, g) =>
        Math.abs(g.dx) > SWIPE_START_PX && Math.abs(g.dx) > Math.abs(g.dy) * 1.5,
      onPanResponderTerminationRequest: () => true,
      onPanResponderRelease: (_event, g) => {
        if (Math.abs(g.dx) < SWIPE_MIN_PX || Math.abs(g.dx) <= Math.abs(g.dy) * 1.5) return;
        const current = latest.current;
        const target = shiftDate(current.value, g.dx < 0 ? WEEK_DAYS : -WEEK_DAYS);
        const next = target > current.today ? current.today : target;
        if (next !== current.value) current.onChange(next);
      },
    }),
  ).current;
  return (
    <View role="group" accessibilityLabel="Escolher o dia" style={styles.strip} {...swipe.panHandlers}>
      {days.map((d, i) => (
        <DayChip key={d.date} day={d} presence={presence[i]!} isActive={d.date === value} onPress={() => onChange(d.date)} />
      ))}
    </View>
  );
}

type DatePickerProps = {
  value: string;
  onChange: (date: string) => void;
  /** Título da folha de rodas: o inputLabel do web ("Data dos registros"). */
  inputLabel?: string;
  /** Nome antigo de `inputLabel` (o Diário ainda passa `title`). */
  title?: string;
  /** Último dia que dá para escolher; padrão, hoje. */
  max?: string;
  buttonLabel?: string;
};

/** Calendário do Diário no cabeçalho (DatePickerButton do web): escolhe qualquer dia até hoje nas rodas das datas. */
export function DatePickerButton({ value, onChange, inputLabel, title, max, buttonLabel = "Escolher data no calendário" }: DatePickerProps) {
  const [isOpen, setOpen] = useState(false);
  const limit = max ?? localDate();
  return (
    <>
      <IconButton icon={CalendarDays} variant="header" accessibilityLabel={buttonLabel} expanded={isOpen} onPress={() => setOpen(true)} />
      <DatePickerSheet
        visible={isOpen}
        title={inputLabel ?? title ?? "Escolher data"}
        value={value}
        max={limit}
        onClose={() => setOpen(false)}
        onConfirm={(next) => {
          setOpen(false);
          if (next <= limit) onChange(next);
        }}
      />
    </>
  );
}

const useStyles = makeStyles((colors) => ({
  strip: { flexDirection: "row", gap: CHIP_GAP, alignSelf: "stretch", maxWidth: 440, width: "100%" },
  chip: { flex: 1, minWidth: 0, height: 68, alignItems: "center", justifyContent: "center", gap: 4, borderRadius: 12 },
  pressed: { transform: [{ scale: 0.95 }] },
  day: { width: DAY, maxWidth: "100%", aspectRatio: 1, borderRadius: DAY / 2, alignItems: "center", justifyContent: "center" },
  sun: { backgroundColor: colors.sun },
  today: { borderWidth: 1.5, borderColor: colors.sun },
}));
