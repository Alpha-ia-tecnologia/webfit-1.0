import { useState } from "react";
import { Pressable, useWindowDimensions, View } from "react-native";
import Animated, { ReduceMotion, ZoomIn } from "react-native-reanimated";
import Svg, { Circle, Path } from "react-native-svg";
import type { PhosphorName } from "@shared/design/phosphor";
import { HABIT_SUGGESTIONS } from "@shared/data/habit-suggestions";
import { arcDash } from "@shared/lib/charts";
import { habitIcon } from "@shared/lib/habit-icon";
import { habitWeek, habitWeekLabel, habitWeekSummary } from "@shared/lib/habit-week";
import type { HabitItem } from "@shared/types";
import { srOnly, webAttrs } from "@/components/refeicao/web-a11y";
import { AppText } from "@/components/ui";
import { Phosphor } from "@/components/ui/icons";
import { selectionHaptic } from "@/lib/haptics";
import { makeStyles, useThemeColors } from "@/theme/theme";
import { fontSize, motion } from "@/theme/tokens";
import { CelebrationGlow, useCelebration } from "./celebration";
import { DealsSheet } from "./deals-sheet";
import { circlePath } from "./ring-path";

const BOX = 76;
const CENTER = BOX / 2;
const RADIUS = 36;
const STROKE = 3;
const COLUMNS = 4;
const GAP = 8;
const PAGE_PADDING = 16;
const MAX_PAGE = 500;
const BADGE = 24;
/** O check "salta" com a mola rápida (SIS-09); com movimento reduzido o reanimated só mostra. */
const CHECK_POP = ZoomIn.springify()
  .stiffness(motion.spring.snappy.stiffness)
  .damping(motion.spring.snappy.damping)
  .mass(motion.spring.snappy.mass)
  .reduceMotion(ReduceMotion.System);

/** Largura de cada um dos quatro por linha. */
function useColumn(): number {
  const page = Math.min(MAX_PAGE, useWindowDimensions().width - PAGE_PADDING * 2);
  return Math.floor((page - GAP * (COLUMNS - 1)) / COLUMNS);
}

function Name({ children, color }: { children: string; color: string }) {
  const styles = useStyles();
  return (
    <AppText size={fontSize.base} color={color} lineHeight={16.8} align="center" numberOfLines={3} maxFontSizeMultiplier={1.3} style={styles.name}>
      {children}
    </AppText>
  );
}

/** Um combinado num círculo: o anel é a semana até aqui; feito, o círculo fica cheio. */
function Deal({
  habit,
  day,
  column,
  isCalm,
  doneText,
  onToggle,
}: {
  habit: HabitItem;
  day: string;
  column: number;
  isCalm: boolean;
  doneText: string;
  onToggle: () => void;
}) {
  const styles = useStyles();
  const colors = useThemeColors();
  const isDone = habit.completedDates.includes(day);
  const week = isCalm ? null : habitWeek(habit, day);
  const { done, days } = week ? habitWeekSummary(week) : { done: 0, days: 0 };
  const name = [habit.title, isDone ? doneText : `às ${habit.timeOfDay}`, week && habitWeekLabel(week)];
  const size = Math.min(BOX, column);
  return (
    <Pressable
      accessibilityRole="checkbox"
      aria-checked={isDone}
      accessibilityState={{ checked: isDone }}
      accessibilityLabel={name.filter(Boolean).join(", ")}
      onPress={() => {
        selectionHaptic();
        onToggle();
      }}
      style={({ pressed }) => [styles.deal, { width: column }, pressed && styles.pressed]}
    >
      <View collapsable={false} style={[styles.disc, { width: size, height: size, borderRadius: size / 2 }, isDone && styles.done]}>
        {isDone ? (
          <Animated.View entering={CHECK_POP}>
            <Phosphor name="check" size={32} color={colors.onFillSoft} />
          </Animated.View>
        ) : (
          <>
            <View pointerEvents="none" style={styles.ring}>
              <Svg width={size} height={size} viewBox={`0 0 ${BOX} ${BOX}`}>
                <Circle cx={CENTER} cy={CENTER} r={RADIUS} fill="none" stroke={colors.tableLine} strokeWidth={STROKE} />
                {done > 0 && (
                  <Path
                    d={circlePath(CENTER, RADIUS)}
                    fill="none"
                    stroke={colors.text}
                    strokeWidth={STROKE}
                    strokeLinecap="round"
                    strokeDasharray={arcDash(RADIUS, (done / Math.max(1, days)) * 100)}
                  />
                )}
              </Svg>
            </View>
            <Phosphor name={habitIcon(habit.title)} size={32} color={colors.text} />
          </>
        )}
      </View>
      <Name color={colors.text}>{habit.title}</Name>
    </Pressable>
  );
}

/** Círculo apagado que cria: uma sugestão, com o "+", ou a folha dos combinados. */
function Idea({
  icon,
  iconSize = 32,
  name,
  label,
  column,
  opensSheet = false,
  onPress,
}: {
  icon: PhosphorName;
  iconSize?: number;
  name?: string;
  label: string;
  column: number;
  opensSheet?: boolean;
  onPress: () => void;
}) {
  const styles = useStyles();
  const colors = useThemeColors();
  const size = Math.min(BOX, column);
  const ink = name ? colors.muted : colors.text;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      {...webAttrs({ "aria-haspopup": opensSheet ? "dialog" : undefined })}
      onPress={onPress}
      style={({ pressed }) => [styles.deal, { width: column }, pressed && styles.pressed]}
    >
      <View collapsable={false} style={[styles.disc, styles.idle, { width: size, height: size, borderRadius: size / 2 }]}>
        <Phosphor name={icon} size={iconSize} color={ink} />
        {name && (
          <View pointerEvents="none" style={styles.badge}>
            <Phosphor name="plus" size={14} weight="regular" color={colors.onFillSoft} />
          </View>
        )}
      </View>
      {name && <Name color={ink}>{name}</Name>}
    </Pressable>
  );
}

/**
 * Os combinados do dia em círculos (Deals do web), um toque cada. Sem nenhum, três sugestões apagadas: tocar já
 * combina. O último círculo abre a folha, para criar com outro horário ou excluir.
 */
export function Deals({
  habits,
  day,
  isToday,
  isCalm,
  canCelebrate,
  onToggle,
  onCreate,
  onRemove,
}: {
  habits: HabitItem[];
  day: string;
  isToday: boolean;
  /** Perfil calmo (sensível ou menor): sem o anel nem a contagem da semana. */
  isCalm: boolean;
  canCelebrate: boolean;
  onToggle: (id: string) => void;
  onCreate: (title: string, time: string) => Promise<boolean>;
  onRemove: (habit: HabitItem) => void;
}) {
  const styles = useStyles();
  const colors = useThemeColors();
  const column = useColumn();
  const [isOpen, setOpen] = useState(false);
  const done = habits.filter((habit) => habit.completedDates.includes(day)).length;
  const isCelebrating = useCelebration(habits.length > 0 && done === habits.length, canCelebrate, done, day);
  return (
    <View testID="deals" style={styles.deals}>
      <AppText style={srOnly} accessibilityRole="header">
        {`Combinados${habits.length > 0 ? `, ${done} de ${habits.length} feitos` : ""}`}
      </AppText>
      {habits.map((habit) => (
        <Deal
          key={habit.id}
          habit={habit}
          day={day}
          column={column}
          isCalm={isCalm}
          doneText={isToday ? "feito hoje" : "feito"}
          onToggle={() => onToggle(habit.id)}
        />
      ))}
      {!habits.length &&
        HABIT_SUGGESTIONS.map(({ title, timeOfDay }) => (
          <Idea
            key={title}
            icon={habitIcon(title)}
            name={title}
            label={`Combinar: ${title}, às ${timeOfDay}`}
            column={column}
            onPress={() => void onCreate(title, timeOfDay)}
          />
        ))}
      <Idea icon="plus" iconSize={28} label="Combinados: criar ou excluir" column={column} opensSheet onPress={() => setOpen(true)} />
      {isCelebrating && <CelebrationGlow color={colors.text} borderRadius={20} />}
      <DealsSheet visible={isOpen} habits={habits} onCreate={onCreate} onRemove={onRemove} onClose={() => setOpen(false)} />
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  deals: { flexDirection: "row", flexWrap: "wrap", columnGap: GAP, rowGap: 18 },
  deal: { alignItems: "center", gap: 8 },
  /** O nome avança na folga entre as colunas: numa tela de 320 px, "Caminhada" cabe sem quebrar no meio. */
  name: { alignSelf: "stretch", marginHorizontal: -GAP / 2, maxWidth: BOX * 2 },
  pressed: { transform: [{ scale: 0.94 }] },
  disc: { alignItems: "center", justifyContent: "center" },
  done: { backgroundColor: colors.fill },
  idle: { backgroundColor: colors.surface2 },
  ring: { position: "absolute", top: 0, left: 0 },
  badge: {
    position: "absolute",
    right: 0,
    bottom: 0,
    width: BADGE,
    height: BADGE,
    borderRadius: BADGE / 2,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.fill,
  },
}));
