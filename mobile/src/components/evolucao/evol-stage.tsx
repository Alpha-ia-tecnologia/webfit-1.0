import { useMemo, useRef, useState, type ReactNode } from "react";
import { Pressable, useWindowDimensions, View } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, { cubicBezier, useReducedMotion } from "react-native-reanimated";
import Svg, { Circle, Path, Rect } from "react-native-svg";
import { dayNumber, WEEKDAYS } from "@shared/lib/dates";
import { shiftDate } from "@shared/lib/domain";
import {
  barAt,
  barStage,
  CALENDAR_HEAD,
  cellAt,
  cellStage,
  clampGoal,
  firstGoal,
  GOAL_PX_PER_KG,
  GOAL_STEP_KG,
  goalRange,
  goalWindow,
  STAGE,
  STAGE_PAD,
  STAGE_RANGES,
  stageAverage,
  stageCells,
  stageNumber,
  stageReadout,
  stageScale,
  stageSlots,
  stageTrend,
  stageValues,
  weightDateAt,
  weightDays,
  weightReadout,
  weightStage,
  withTargetWeight,
  type DoseAt,
  type StageMark,
  type StageMetric,
  type StageRange,
  type StageReadout,
  type StageSlot,
} from "@shared/lib/evolution-stage";
import { fmtKg, plural } from "@shared/lib/format";
import { MoodFace } from "@/components/hoje/mood-face";
import { srOnly, webAttrs } from "@/components/refeicao/web-a11y";
import { AppText } from "@/components/ui";
import { adjustable } from "@/components/ui/adjustable";
import { Phosphor } from "@/components/ui/icons";
import { selectionHaptic } from "@/lib/haptics";
import { useApp } from "@/state/app-context";
import { makeStyles, useTheme, useThemeColors } from "@/theme/theme";
import { fontSize, themeMacroColor, type ThemeColors } from "@/theme/tokens";

const HEIGHT = 266;
/** Iniciais de segunda a domingo, em cima do calendário. */
const WEEK_INITIALS = [...WEEKDAYS.slice(1), WEEKDAYS[0]!].map((day) => day.short);
const KNOB = 18;
const GOAL_HEIGHT = 44;
const ETA_WIDTH = 124;
/** O prazo fica entre o fim da curva (e a última aplicação, na mesma altura) e a alça da meta. */
const ETA_RIGHT = { wide: 108, narrow: 94 } as const;
const ETA_GAP = 40;
/** Quanto o dedo anda de lado para o gráfico tomar o gesto, e na vertical para devolvê-lo à rolagem. */
const SWIPE_X = 8;
const SCROLL_Y = 12;
const TAP_MS = 2000;
const MOVE_MS = 500;
const EASE = cubicBezier(0.16, 1, 0.3, 1);
const NARROW_BELOW = 360;
const HIDDEN = { "aria-hidden": true, importantForAccessibility: "no-hide-descendants", accessibilityElementsHidden: true } as const;

export interface StageChoice {
  metric: StageMetric;
  range: StageRange;
  isCalendar: boolean;
  /** Dia escolhido; numa barra de semana, o último dela, com o primeiro em `from`. */
  date: string;
  from: string;
}

/** Comida em tomate, água em azul e proteína na cor do ovo; o corpo, em tinta. */
export const toneOf = (metric: StageMetric, colors: ThemeColors, protein: string) =>
  metric === "calories" || metric === "meals" ? colors.tomato : metric === "water" ? colors.waterDeep : metric === "protein" ? protein : colors.text;

/** O número grande, o dia e o que ele quer dizer. */
function Readout({ read, onHow }: { read: StageReadout; onHow: () => void }) {
  const styles = useStyles();
  const colors = useThemeColors();
  const isNarrow = useWindowDimensions().width < NARROW_BELOW;
  const size = isNarrow ? fontSize["6xl"] : fontSize.hero;
  return (
    <View style={styles.read} testID="stage-read">
      <View style={styles.readMain} {...HIDDEN}>
        {read.isEstimate && (
          <AppText size={fontSize["3xl"]} color={colors.muted} lineHeight={size} style={styles.about}>
            ≈
          </AppText>
        )}
        <AppText size={size} lineHeight={size * 1.1} numberOfLines={1} style={styles.tabular} testID="stage-value">
          {read.value}
        </AppText>
        <AppText size={isNarrow ? fontSize.lg : fontSize.xl} color={colors.muted} style={styles.unit}>
          {read.unit}
        </AppText>
      </View>
      <Pressable accessibilityRole="button" accessibilityLabel="Como calculamos" {...webAttrs({ "aria-haspopup": "dialog" })} onPress={onHow} style={styles.info}>
        <Phosphor name="info" size={20} color={colors.inkOff} />
      </Pressable>
      <View style={styles.readDay} {...HIDDEN}>
        <AppText size={fontSize.md} color={colors.muted} align="right" lineHeight={fontSize.md * 1.3}>
          {read.when}
        </AppText>
        {read.note && (
          <View style={styles.note}>
            {read.mood !== null && <MoodFace rating={read.mood} size={22} />}
            {read.note.icon && <Phosphor name={read.note.icon} size={22} color={colors.text} />}
            <AppText size={fontSize.md} lineHeight={fontSize.md * 1.3} style={styles.tabular}>
              {read.note.text}
            </AppText>
          </View>
        )}
      </View>
    </View>
  );
}

/** As marcas do gráfico: a mesma (pela data) desliza de barra a ponto e a dia do calendário. */
function Marks({ marks, selected, tone, isStill }: { marks: readonly StageMark[]; selected: string; tone: string; isStill: boolean }) {
  const styles = useStyles();
  const colors = useThemeColors();
  const isReduced = useReducedMotion();
  return marks.map((mark) => {
    const isOn = mark.key === selected;
    const isDot = mark.shape === "dot";
    return (
      <Animated.View
        key={mark.key}
        pointerEvents="none"
        testID={`stage-${mark.shape}`}
        style={[
          styles.mark,
          {
            transform: [{ translateX: mark.x }, { translateY: mark.y }],
            width: mark.width,
            height: mark.height,
            borderRadius: mark.radius,
            opacity: mark.opacity,
            borderWidth: isDot ? 2 : 0,
            borderColor: tone,
            backgroundColor: isDot && !isOn ? colors.bg : tone,
            transitionProperty: ["transform", "width", "height", "borderRadius", "opacity"],
            transitionDuration: isReduced || isStill ? 0 : MOVE_MS,
            transitionTimingFunction: EASE,
          },
          mark.shape === "cell" && isOn && styles.cellOn,
        ]}
      />
    );
  });
}

/** A linha da meta: arrastar (ou os passos do leitor de tela) muda o peso desejado; nada é salvo antes da confirmação. */
function GoalHandle({
  kg,
  y,
  range,
  spoken,
  onChange,
  onHold,
}: {
  kg: number;
  y: number;
  range: { min: number; max: number };
  spoken: string;
  onChange: (kg: number) => void;
  onHold: (isDown: boolean) => void;
}) {
  const styles = useStyles();
  const colors = useThemeColors();
  const from = useRef(kg);
  const put = (value: number) => {
    const next = clampGoal(value, range);
    if (next !== kg) onChange(next);
  };
  const drag = Gesture.Pan()
    .runOnJS(true)
    .minDistance(1)
    .onBegin(() => {
      from.current = kg;
      onHold(true);
    })
    .onUpdate((e) => put(from.current - e.translationY / GOAL_PX_PER_KG))
    .onFinalize(() => onHold(false));
  return (
    <GestureDetector gesture={drag}>
      <View
        collapsable={false}
        testID="stage-goal"
        {...adjustable({
          label: "Meta de peso",
          min: range.min,
          max: range.max,
          now: kg,
          text: spoken,
          onStep: (steps) => put(Number.isFinite(steps) ? kg + steps * GOAL_STEP_KG : steps > 0 ? range.max : range.min),
        })}
        style={[styles.goal, { top: y - GOAL_HEIGHT / 2 }]}
      >
        <View style={styles.goalPill}>
          <AppText size={fontSize.lg} style={styles.tabular} maxFontSizeMultiplier={1.2}>
            {stageNumber("weight", kg)}
          </AppText>
          <Svg width={12} height={20} viewBox="0 0 12 20">
            <Path d="M2 7l4-4 4 4M2 13l4 4 4-4" fill="none" stroke={colors.tomato} strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" />
          </Svg>
        </View>
      </View>
    </GestureDetector>
  );
}

/**
 * O palco da Evolução (EvolStage do web): os assuntos em ícones, o número do dia, o gráfico que segue o dedo e os
 * períodos. As mesmas marcas viram barras, pesagens ou um calendário de 4 semanas. Na curva do peso, a meta é uma linha
 * que se arrasta e mostra, em meses, quando chegaria. Perfil calmo não vê meta, variação, dose nem proteína.
 */
export function EvolStage({
  choice,
  metrics,
  onChange,
  today,
  calm,
  hidden,
  doses,
  doseAt,
  hiddenWeight,
  onWeighIns,
  onHow,
}: {
  choice: StageChoice;
  metrics: readonly StageMetric[];
  onChange: (patch: Partial<StageChoice>) => void;
  today: string;
  calm: boolean;
  /** "Ocultar números do corpo": o peso mostra `hiddenWeight` no lugar da curva. */
  hidden: boolean;
  doses: readonly string[];
  doseAt: DoseAt;
  hiddenWeight: ReactNode;
  onWeighIns: () => void;
  onHow: () => void;
}) {
  const styles = useStyles();
  const { colors, scheme } = useTheme();
  const { state, commit, notify } = useApp();
  const profile = state.profile!;
  const { metric, range, isCalendar } = choice;
  // O gráfico vai de ponta a ponta da tela.
  const width = useWindowDimensions().width;
  const isNarrow = width < NARROW_BELOW;
  const tone = toneOf(metric, colors, themeMacroColor(scheme).protein);
  const points = useMemo(() => stageTrend(state), [state]);
  const values = useMemo(
    () => (metric === "weight" ? new Map(points.map((p) => [p.date, p.weight])) : stageValues(state, metric)),
    [state, metric, points],
  );
  const spec = STAGE[metric];
  const isWeight = metric === "weight";
  const isCurve = isWeight && !isCalendar;

  // Meta em rascunho: existe só entre o primeiro arraste e a confirmação.
  const bounds = goalRange(profile, today);
  const savedGoal = bounds ? (profile.targetWeight ?? null) : null;
  const [draft, setDraft] = useState<number | null>(null);
  const [isHeld, setHeld] = useState(false);
  const goal = draft ?? savedGoal;
  const isGoalChanged = draft !== null && draft !== savedGoal;
  const eta = goal === null ? null : goalWindow(profile, goal, today);

  const slots = useMemo(() => stageSlots(values, range, today), [values, range, today]);
  const cells = useMemo(() => stageCells(state, values, today), [state, values, today]);
  const span = weightDays(points, range, today);
  const scale = stageScale(state, metric, today, today);

  // O dia guardado pode estar fora do período novo: mostra o mais perto, sem trocar a escolha.
  const inCells = Math.max(0, cells.findIndex((c) => c.date >= choice.date && !c.isFuture));
  const inSlots = slots.findIndex((s) => choice.date <= s.to);
  const slotIndex = inSlots < 0 ? slots.length - 1 : inSlots;
  const date = isCalendar ? cells[inCells]!.date : isWeight ? (choice.date < span.start ? span.start : choice.date) : slots[slotIndex]!.to;
  const slot: StageSlot = isCalendar ? { from: date, to: date, value: values.get(date) ?? null } : slots[slotIndex]!;
  const read = isWeight ? weightReadout({ points, date, today, calm, doseAt }) : stageReadout({ state, metric, slot, today });

  const curve = isCurve
    ? weightStage({ points, start: span.start, days: span.days, date, goal, eta, doses, width, height: HEIGHT })
    : null;
  const bars = !isWeight && !isCalendar ? barStage({ slots, scale, width, height: HEIGHT, selected: slotIndex }) : null;
  const marks = curve?.marks ?? bars?.marks ?? cellStage({ cells, scale, width, height: HEIGHT });

  const pick = (next: string) => {
    if (next === choice.date) return;
    selectionHaptic();
    const from = isWeight || isCalendar ? next : (slots.find((s) => s.to === next)?.from ?? next);
    onChange({ date: next, from });
  };
  const at = (x: number, y: number) => {
    if (isCalendar) return cells[cellAt(x, y, width, HEIGHT, cells)]!.date;
    if (isWeight) return weightDateAt(x, width, span.start, span.days, goal !== null);
    return slots[barAt(x, width, slots.length)]!.to;
  };
  const step = (steps: number) => {
    const dates = isCalendar
      ? cells.filter((c) => !c.isFuture).map((c) => c.date)
      : isWeight
        ? Array.from({ length: span.days }, (_, i) => shiftDate(span.start, i))
        : slots.map((s) => s.to);
    pick(dates[Math.min(dates.length - 1, Math.max(0, dates.indexOf(date) + steps))]!);
  };
  // Andar de lado escolhe o dia; para cima ou para baixo, o gesto volta para a rolagem da tela.
  const swipe = Gesture.Pan()
    .runOnJS(true)
    .activeOffsetX([-SWIPE_X, SWIPE_X])
    .failOffsetY([-SCROLL_Y, SCROLL_Y])
    .onUpdate((e) => pick(at(e.x, e.y)));
  const tap = Gesture.Tap()
    .runOnJS(true)
    .maxDuration(TAP_MS)
    .onEnd((e) => pick(at(e.x, e.y)));

  const saveGoal = async () => {
    if (draft === null) return;
    const before = { profile: state.profile, goalHistory: state.goalHistory, draft: state.draft };
    const saved = await commit((s) => withTargetWeight(s, draft, today));
    if (!saved) return;
    notify(`Meta: ${fmtKg(draft)}`, "success", { label: "Desfazer", onAction: () => void commit((s) => ({ ...s, ...before })) });
    setDraft(null);
  };

  const recorded = isCalendar ? cells.filter((c) => c.value !== null).length : 0;
  const elapsed = cells.filter((c) => !c.isFuture).length;
  const mean = stageAverage(slots);
  const count = values.size;
  const aside = isGoalChanged ? (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Salvar meta de ${stageNumber("weight", draft)} kg`}
      onPress={() => void saveGoal()}
      style={({ pressed }) => [styles.range, styles.save, isNarrow && styles.saveNarrow, pressed && styles.pressed]}
    >
      <Phosphor name="check" size={20} color={colors.onAction} />
      <AppText size={fontSize.md} color={colors.onAction} style={styles.tabular}>
        {stageNumber("weight", draft)} kg
      </AppText>
    </Pressable>
  ) : isCalendar ? (
    <AppText size={fontSize.md} color={colors.muted} style={styles.tabular} testID="stage-aside" accessibilityLabel={`${recorded}/${elapsed} dias com registro`}>
      {recorded}/{elapsed}
    </AppText>
  ) : isWeight ? (
    <>
      {goal === null && bounds && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Definir meta de peso"
          onPress={() => setDraft(firstGoal(profile, bounds))}
          style={({ pressed }) => [styles.tool, pressed && styles.pressed]}
        >
          <Phosphor name="flag" size={22} color={colors.muted} />
        </Pressable>
      )}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={plural(count, "pesagem", "pesagens")}
        {...webAttrs({ "aria-haspopup": "dialog" })}
        onPress={onWeighIns}
        style={({ pressed }) => [styles.tool, pressed && styles.pressed]}
      >
        <Phosphor name="scales" size={22} color={colors.muted} />
        <AppText size={fontSize.md} color={colors.muted} style={styles.tabular}>
          {count}
        </AppText>
      </Pressable>
    </>
  ) : mean !== null ? (
    <AppText size={fontSize.md} color={colors.muted} align="right" lineHeight={fontSize.md * 1.15} style={[styles.tabular, styles.aside]} testID="stage-aside">
      média {stageNumber(metric, mean)}
    </AppText>
  ) : null;

  return (
    <View testID="evol-stage">
      <View role="group" accessibilityLabel="O que mostrar" style={styles.metrics}>
        {metrics.map((key) => {
          const isOn = key === metric;
          return (
            <Pressable
              key={key}
              accessibilityRole="button"
              accessibilityLabel={STAGE[key].title}
              accessibilityState={{ selected: isOn }}
              {...webAttrs({ "aria-pressed": isOn })}
              onPress={() => {
                selectionHaptic();
                setDraft(null);
                onChange({ metric: key, from: choice.date });
              }}
              style={[styles.metric, isOn && styles.metricOn]}
            >
              <Phosphor name={STAGE[key].icon} size={28} color={isOn ? colors.text : colors.inkOff} />
            </Pressable>
          );
        })}
      </View>
      {isWeight && hidden ? (
        hiddenWeight
      ) : (
        <>
          {read && <Readout read={read} onHow={onHow} />}
          <View style={styles.chart}>
            <GestureDetector gesture={Gesture.Race(swipe, tap)} touchAction="pan-y">
              <View
                collapsable={false}
                testID="stage-chart"
                {...adjustable({
                  label: `${spec.title}: escolha o dia`,
                  min: 1,
                  max: isCalendar ? elapsed : isWeight ? span.days : slots.length,
                  now: 1 + (isCalendar ? inCells : isWeight ? dayNumber(date) - dayNumber(span.start) : slotIndex),
                  text: read?.spoken,
                  onStep: step,
                })}
                style={styles.plot}
              >
                <View pointerEvents="none" style={styles.layer}>
                  <Svg width={width} height={HEIGHT}>
                    {curve && (
                      <>
                        <Path d={curve.area || "M0 0"} fill={tone} opacity={0.06} />
                        {curve.cone && <Path d={curve.cone} fill={colors.tomato} opacity={0.14} />}
                        {curve.goalY !== null && (
                          <Path d={`M0 ${curve.goalY}H${width}`} stroke={colors.tomato} strokeWidth={1.5} strokeDasharray="3 5" />
                        )}
                        <Path d={`M${curve.knob.x} 0V${HEIGHT}`} stroke={tone} strokeWidth={1} opacity={0.25} />
                        <Path d={curve.line || "M0 0"} fill="none" stroke={tone} strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" />
                        {curve.doses.map((dose) => (
                          <Circle
                            key={dose.date}
                            cx={dose.x}
                            cy={HEIGHT - 8}
                            r={4}
                            fill={dose.date === date ? colors.text : "none"}
                            stroke={colors.text}
                            strokeWidth={1.5}
                          />
                        ))}
                      </>
                    )}
                    {bars?.band && (
                      <Rect x={0} y={bars.band.top} width={width} height={Math.max(2, bars.band.bottom - bars.band.top)} fill={tone} opacity={0.14} />
                    )}
                    {bars?.goalY != null && <Path d={`M0 ${bars.goalY}H${width}`} stroke={tone} strokeWidth={1.5} strokeDasharray="3 5" />}
                  </Svg>
                </View>
                {isCalendar && (
                  <View style={styles.week} {...HIDDEN}>
                    {WEEK_INITIALS.map((initial, i) => (
                      <AppText key={i} size={fontSize.sm} color={colors.muted} align="center" lineHeight={CALENDAR_HEAD - 4} style={styles.weekDay} maxFontSizeMultiplier={1.2}>
                        {initial}
                      </AppText>
                    ))}
                  </View>
                )}
                <Marks marks={marks} selected={isWeight || isCalendar ? date : slot.to} tone={tone} isStill={isHeld} />
                {curve && <View pointerEvents="none" style={[styles.knob, { left: curve.knob.x - KNOB / 2, top: curve.knob.y - KNOB / 2, backgroundColor: tone }]} />}
              </View>
            </GestureDetector>
            {curve && eta && curve.goalY !== null && (
              <View
                pointerEvents="none"
                style={[styles.eta, { left: Math.min(width - ETA_RIGHT[isNarrow ? "narrow" : "wide"], Math.max(curve.end.x + ETA_GAP, curve.coneX)) - ETA_WIDTH / 2, top: curve.goalY + 8 }]}
                testID="stage-eta"
                {...HIDDEN}
              >
                <AppText size={isNarrow ? fontSize.xs : fontSize.base} color={colors.muted} align="center" lineHeight={18} maxFontSizeMultiplier={1.2}>
                  {eta.label}
                </AppText>
              </View>
            )}
            {curve && goal !== null && bounds && (
              <GoalHandle
                kg={goal}
                y={curve.goalY!}
                range={bounds}
                spoken={`${stageNumber("weight", goal)} quilos${eta ? `, ${eta.spoken}` : ""}`}
                onHold={setHeld}
                onChange={(kg) => {
                  selectionHaptic();
                  setDraft(kg);
                }}
              />
            )}
          </View>
          <View style={styles.ranges}>
            {STAGE_RANGES.map((option) => {
              const isOn = !isCalendar && range === option.key;
              return (
                <Pressable
                  key={option.key}
                  accessibilityRole="button"
                  accessibilityLabel={option.spoken}
                  accessibilityState={{ selected: isOn }}
                  {...webAttrs({ "aria-pressed": isOn })}
                  onPress={() => {
                    selectionHaptic();
                    onChange({ range: option.key, isCalendar: false, from: choice.date });
                  }}
                  style={[styles.range, isNarrow && styles.rangeNarrow, isOn && styles.rangeOn]}
                >
                  <AppText size={fontSize.md} color={isOn ? colors.text : colors.muted}>
                    {option.label}
                  </AppText>
                </Pressable>
              );
            })}
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Calendário"
              accessibilityState={{ selected: isCalendar }}
              {...webAttrs({ "aria-pressed": isCalendar })}
              onPress={() => {
                selectionHaptic();
                onChange({ isCalendar: !isCalendar, from: choice.date });
              }}
              style={[styles.range, isNarrow && styles.rangeNarrow, isCalendar && styles.rangeOn]}
            >
              <Phosphor name="calendarDots" size={24} color={isCalendar ? colors.text : colors.muted} />
            </Pressable>
            <View style={styles.side}>{aside}</View>
          </View>
          {read && <AppText style={srOnly}>{read.spoken}</AppText>}
        </>
      )}
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  tabular: { fontVariant: ["tabular-nums"] },
  pressed: { opacity: 0.7 },
  metrics: { flexDirection: "row", borderBottomWidth: 1, borderBottomColor: colors.tableLine },
  metric: { flex: 1, height: 52, marginBottom: -1, alignItems: "center", justifyContent: "center", borderBottomWidth: 2, borderBottomColor: "transparent" },
  metricOn: { borderBottomColor: colors.text },
  read: { flexDirection: "row", alignItems: "flex-end", minHeight: 84, paddingTop: 10 },
  readMain: { flexDirection: "row", alignItems: "flex-end", flexShrink: 1 },
  about: { marginRight: 4 },
  unit: { marginLeft: 8, marginBottom: 6 },
  info: { width: 44, height: 44, marginLeft: -4, alignItems: "center", justifyContent: "center" },
  readDay: { flexGrow: 1, alignItems: "flex-end", marginBottom: 4 },
  note: { flexDirection: "row", alignItems: "center", gap: 5 },
  chart: { height: HEIGHT, marginTop: 6, marginHorizontal: -STAGE_PAD },
  plot: { height: HEIGHT },
  layer: { position: "absolute", top: 0, left: 0 },
  mark: { position: "absolute", top: 0, left: 0 },
  cellOn: { outlineWidth: 2, outlineOffset: 2, outlineStyle: "solid", outlineColor: colors.text },
  knob: { position: "absolute", width: KNOB, height: KNOB, borderRadius: KNOB / 2, boxShadow: `0px 0px 0px 4px ${colors.bg}` },
  week: { flexDirection: "row", height: CALENDAR_HEAD, paddingHorizontal: STAGE_PAD },
  weekDay: { flex: 1 },
  eta: { position: "absolute", width: ETA_WIDTH },
  goal: { position: "absolute", right: 0, height: GOAL_HEIGHT, paddingLeft: 40, justifyContent: "center" },
  goalPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    height: 34,
    paddingHorizontal: 10,
    borderRadius: 11,
    backgroundColor: colors.tomatoTrack,
  },
  ranges: { flexDirection: "row", alignItems: "center", gap: 4, marginTop: 10 },
  range: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, minWidth: 46, height: 44, borderRadius: 11, paddingHorizontal: 4 },
  rangeNarrow: { minWidth: 42, paddingHorizontal: 2 },
  rangeOn: { backgroundColor: colors.surface2 },
  side: { flex: 1, minWidth: 0, flexDirection: "row", alignItems: "center", justifyContent: "flex-end" },
  aside: { flexShrink: 1 },
  tool: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, minWidth: 44, height: 44, paddingHorizontal: 8 },
  save: { paddingHorizontal: 16, backgroundColor: colors.action },
  saveNarrow: { paddingHorizontal: 10 },
}));
