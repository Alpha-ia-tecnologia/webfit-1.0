import { useState } from "react";
import {
  Platform,
  View,
  type AccessibilityActionEvent,
  type GestureResponderEvent,
  type LayoutChangeEvent,
} from "react-native";
import Svg, { Circle, Line, Path, Text as SvgText } from "react-native-svg";
import { weightChartModel, type TrendPoint } from "@shared/lib/evolution";
import { fmtShortDate } from "@shared/lib/format";
import { srOnly } from "@/components/refeicao/web-a11y";
import { AppText } from "@/components/ui";
import { fmtOneDecimal as kg } from "@/lib/format";
import { makeStyles, useThemeColors } from "@/theme/theme";
import { fontFamily, fontSize, radius } from "@/theme/tokens";

const HEIGHT = 220;
const MIN_WIDTH = 240;
const BALLOON_WIDTH = 140;
/** O balão fica a pelo menos esta distância (centro) das bordas do gráfico. */
const BALLOON_HALF = 78;
const BALLOON_LIFT = 64;
/** Pílula do último valor ("72,4"): largura aproximada para ficar dentro do gráfico. */
const LAST_PILL_WIDTH = 46;
const LAST_PILL_HEIGHT = 20;
const LAST_PILL_GAP = 12;
/** Distância vertical em que um rótulo do eixo do peso colidiria com a pílula do último valor. */
const Y_LABEL_CLEARANCE = 14;
const IS_WEB = Platform.OS === "web";
const AXIS = { fontSize: fontSize.sm, fontFamily: fontFamily(), fontFeatureSettings: "'lnum'" } as const;
const HIDDEN = {
  "aria-hidden": true,
  accessibilityElementsHidden: true,
  importantForAccessibility: "no-hide-descendants",
} as const;

type Props = {
  points: TrendPoint[];
  start: string;
  end: string;
};

/** Tecla das setas → nova posição do cursor (null quando a tecla não move). */
function keyStep(key: string, current: number, lastIndex: number): number | null {
  if (key === "ArrowLeft") return Math.max(0, current - 1);
  if (key === "ArrowRight") return Math.min(lastIndex, current + 1);
  if (key === "Home") return 0;
  if (key === "End") return lastIndex;
  return null;
}

/**
 * Peso no chat: pesagens (pontos vazados), tendência e o último valor numa pílula, na largura medida do cartão para os
 * rótulos não encolherem. Tocar ou arrastar (no web também o mouse e as setas) mostra o balão com a data, o peso e a
 * tendência.
 */
export function WeightTrendChart({ points, start, end }: Props) {
  const styles = useStyles();
  const colors = useThemeColors();
  const [width, setWidth] = useState<number | null>(null);
  const [active, setActive] = useState<number | null>(null);
  // Período trocado: zera a seleção no mesmo render (o índice antigo pode apontar outra pesagem).
  const [range, setRange] = useState(`${start}|${end}`);
  if (range !== `${start}|${end}`) {
    setRange(`${start}|${end}`);
    setActive(null);
  }
  const chartWidth = width ?? MIN_WIDTH;
  const model = weightChartModel({ points, start, end, today: end, target: null, width: chartWidth, height: HEIGHT });
  const { dots, plot } = model;
  const last = dots[dots.length - 1];
  const selected = active !== null ? dots[active] : undefined;
  const describe = (d: TrendPoint) => `${fmtShortDate(d.date)}: ${kg(d.weight)} kg, tendência ${kg(d.trend)} kg`;
  const summary =
    dots.length && last
      ? `Peso: ${dots.length} ${dots.length === 1 ? "pesagem" : "pesagens"} no período, de ${kg(dots[0]!.weight)} a ${kg(last.weight)} kg; tendência atual ${kg(last.trend)} kg. ${IS_WEB ? "Use as setas" : "Toque ou arraste"} para ver cada pesagem.`
      : "Sem pesagens neste período.";
  // A pílula do último valor fica à direita do ponto; sem espaço, passa para a esquerda.
  const pillLeft = last
    ? last.x + LAST_PILL_GAP + LAST_PILL_WIDTH > chartWidth
      ? last.x - LAST_PILL_GAP - LAST_PILL_WIDTH
      : last.x + LAST_PILL_GAP
    : 0;
  const pillCoversAxis = pillLeft + LAST_PILL_WIDTH > plot.right;

  const nearest = (x: number) => {
    let best = 0;
    dots.forEach((d, i) => {
      if (Math.abs(d.x - x) < Math.abs(dots[best]!.x - x)) best = i;
    });
    return best;
  };
  const onTouch = (e: GestureResponderEvent) => {
    if (dots.length) setActive(nearest(e.nativeEvent.locationX));
  };
  const step = (key: string) => {
    if (!dots.length) return false;
    const next = keyStep(key, active ?? dots.length - 1, dots.length - 1);
    if (next === null) return false;
    setActive(next);
    return true;
  };
  const onAccessibilityAction = (e: AccessibilityActionEvent) => step(e.nativeEvent.actionName === "increment" ? "ArrowRight" : "ArrowLeft");
  // Só no web: setas do teclado, mouse sobre o gráfico e perda de foco (react-native-web repassa ao DOM).
  const webProps: object = IS_WEB
    ? {
        onKeyDown: (e: { key: string; preventDefault: () => void }) => {
          if (step(e.key)) e.preventDefault();
        },
        onMouseMove: (e: { clientX: number; currentTarget: { getBoundingClientRect: () => { left: number } } }) => {
          if (dots.length) setActive(nearest(e.clientX - e.currentTarget.getBoundingClientRect().left));
        },
        onMouseLeave: () => setActive(null),
        onBlur: () => setActive(null),
      }
    : {};
  const balloonLeft = selected ? Math.min(Math.max(selected.x, BALLOON_HALF), chartWidth - BALLOON_HALF) - BALLOON_WIDTH / 2 : 0;
  return (
    <View style={styles.stack}>
      <View
        testID="weight-chart"
        style={styles.chart}
        onLayout={(e: LayoutChangeEvent) => setWidth(Math.max(MIN_WIDTH, Math.round(e.nativeEvent.layout.width)))}
        role={IS_WEB ? "group" : undefined}
        accessible
        accessibilityRole={IS_WEB ? undefined : "adjustable"}
        accessibilityLabel={summary}
        accessibilityValue={selected ? { text: describe(selected) } : undefined}
        accessibilityActions={dots.length ? [{ name: "increment" }, { name: "decrement" }] : undefined}
        onAccessibilityAction={onAccessibilityAction}
        tabIndex={dots.length ? 0 : -1}
        onStartShouldSetResponder={() => dots.length > 0}
        onMoveShouldSetResponder={() => dots.length > 0}
        onResponderGrant={onTouch}
        onResponderMove={onTouch}
        onResponderTerminationRequest={() => true}
        {...webProps}
      >
        {width !== null && (
          <View pointerEvents="none">
            <Svg width={chartWidth} height={HEIGHT}>
              {model.yTicks.map((tick) => (
                <Line key={`grid-${tick.label}`} x1={plot.left} x2={plot.right} y1={tick.y} y2={tick.y} stroke={colors.borderSoft} strokeWidth={1.5} />
              ))}
              {model.yTicks.map((tick) =>
                // O rótulo que ficaria sob a pílula do último valor sai (a pílula já diz o número).
                pillCoversAxis && last && Math.abs(tick.y - last.y) < Y_LABEL_CLEARANCE ? null : (
                  <SvgText key={`y-${tick.label}`} x={chartWidth - 4} y={tick.y + 4} textAnchor="end" fill={colors.muted} {...AXIS}>
                    {tick.label}
                  </SvgText>
                ),
              )}
              {dots.length > 1 && last && (
                <Path d={`${model.trendPath} L${last.x},${plot.bottom} L${dots[0]!.x},${plot.bottom} Z`} fill={colors.text} fillOpacity={0.07} />
              )}
              {dots.length > 1 && (
                <Path d={model.trendPath} fill="none" stroke={colors.text} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
              )}
              {selected && <Line x1={selected.x} x2={selected.x} y1={plot.top} y2={plot.bottom} stroke={colors.muted} strokeDasharray="2 3" />}
              {dots.map((d, i) => {
                const isLast = i === dots.length - 1;
                const isActive = i === active;
                return (
                  <Circle
                    key={d.id}
                    cx={d.x}
                    cy={d.y}
                    r={isLast ? 5 : isActive ? 5 : 4}
                    fill={isLast ? colors.text : colors.surface}
                    stroke={isActive ? colors.fill : isLast ? colors.surface : colors.inkOff}
                    strokeWidth={isActive ? 2.5 : isLast ? 2 : 1.5}
                  />
                );
              })}
              {model.xTicks.map((tick, i) => {
                const anchor = i === 0 ? "start" : i === model.xTicks.length - 1 ? "end" : "middle";
                const isToday = tick.label === "hoje";
                return (
                  <SvgText
                    key={`x-${tick.label}-${i}`}
                    x={tick.x}
                    y={HEIGHT - 6}
                    textAnchor={anchor}
                    fill={isToday ? colors.text : colors.muted}
                    {...AXIS}
                  >
                    {tick.label}
                  </SvgText>
                );
              })}
            </Svg>
          </View>
        )}
        {width !== null && last ? (
          <View pointerEvents="none" style={[styles.lastPill, { left: Math.max(0, pillLeft), top: last.y - LAST_PILL_HEIGHT / 2 }]} {...HIDDEN}>
            <AppText heading size={fontSize.sm} color={colors.white} style={styles.tabular}>
              {kg(last.weight)}
            </AppText>
          </View>
        ) : null}
        {selected && (
          <View
            testID="weight-balloon"
            pointerEvents="none"
            {...HIDDEN}
            style={[styles.balloon, { left: balloonLeft, top: Math.max(0, Math.min(selected.y, selected.trendY) - BALLOON_LIFT) }]}
          >
            <AppText size={fontSize.sm} color={colors.muted}>
              {fmtShortDate(selected.date)}
            </AppText>
            <View style={styles.balloonRow}>
              <AppText heading size={fontSize.xl} style={styles.tabular}>
                {kg(selected.weight)}{" "}
                <AppText size={fontSize.sm} color={colors.muted}>
                  kg
                </AppText>
              </AppText>
              <AppText size={fontSize.sm} style={styles.tabular}>
                tend. {kg(selected.trend)}
              </AppText>
            </View>
          </View>
        )}
      </View>
      <AppText aria-live="polite" accessibilityLiveRegion="polite" style={srOnly} testID="weight-live">
        {selected ? describe(selected) : ""}
      </AppText>
      <Legend />
    </View>
  );
}

/** Legenda numa linha (o leitor de tela já ouve o resumo do gráfico). */
function Legend() {
  const styles = useStyles();
  return (
    <View style={styles.legend} {...HIDDEN}>
      <View style={styles.legendItem}>
        <View style={styles.dotHollow} />
        <AppText size={fontSize.base}>
          Pesagem
        </AppText>
      </View>
      <View style={styles.legendItem}>
        <View style={styles.lineTrend} />
        <AppText size={fontSize.base}>
          Tendência
        </AppText>
      </View>
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  stack: { gap: 10, minWidth: 0 },
  chart: { width: "100%", height: HEIGHT, borderRadius: radius.sm },
  tabular: { fontVariant: ["tabular-nums"] },
  lastPill: {
    position: "absolute",
    zIndex: 1,
    height: LAST_PILL_HEIGHT,
    paddingHorizontal: 8,
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.fill,
  },
  balloon: {
    position: "absolute",
    zIndex: 2,
    width: BALLOON_WIDTH,
    gap: 2,
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: 14,
    backgroundColor: colors.bg,
    borderWidth: 1,
    borderColor: colors.borderSoft,
  },
  balloonRow: { flexDirection: "row", alignItems: "baseline", gap: 8 },
  legend: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", rowGap: 6, columnGap: 12 },
  legendItem: { flexDirection: "row", alignItems: "center", gap: 6 },
  dotHollow: { width: 9, height: 9, borderRadius: 5, borderWidth: 1.5, borderColor: colors.inkOff },
  lineTrend: { width: 18, height: 2, borderRadius: 1, backgroundColor: colors.text },
}));
