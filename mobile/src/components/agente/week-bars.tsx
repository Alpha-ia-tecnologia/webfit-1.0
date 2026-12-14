import { useState } from "react";
import { Pressable, View } from "react-native";
import Animated, { cubicBezier, useReducedMotion } from "react-native-reanimated";
import { weekMetrics, weekOpening, weekView, type WeekMetric } from "@shared/lib/agent-day";
import { WEEKDAYS, weekdayOf } from "@shared/lib/dates";
import { localDate } from "@shared/lib/domain";
import { STAGE } from "@shared/lib/evolution-stage";
import { toneOf } from "@/components/evolucao/evol-stage";
import { srOnly, webAttrs } from "@/components/refeicao/web-a11y";
import { AppText } from "@/components/ui";
import { Phosphor } from "@/components/ui/icons";
import { selectionHaptic } from "@/lib/haptics";
import { useApp } from "@/state/app-context";
import { makeStyles, useTheme } from "@/theme/theme";
import { fontSize, themeMacroColor } from "@/theme/tokens";

const HEIGHT = 104;
const GROW_MS = 500;
const EASE = cubicBezier(0.16, 1, 0.3, 1);
/** Os outros dias recuam; o escolhido fica cheio. */
const FADED = 0.42;
const HIDDEN = { "aria-hidden": true, importantForAccessibility: "no-hide-descendants", accessibilityElementsHidden: true } as const;

/**
 * A semana do agente em sete barras: o ícone troca o assunto, tocar num dia mostra o número dele e tocar de novo volta
 * à média. Tudo sai dos registros locais dos 7 dias que terminam na data da mensagem.
 */
export function WeekBars({
  title,
  isTitleHidden = false,
  said = null,
  opening,
  endDate,
}: {
  title: string;
  /** O parágrafo de cima já diz o que o título diria. */
  isTitleHidden?: boolean;
  /** O que o agente disse: as barras abrem no assunto citado. */
  said?: string | null;
  /** Assunto pedido pelo agente; vale mais que o citado. */
  opening?: WeekMetric;
  endDate: string;
}) {
  const styles = useStyles();
  const { colors, scheme } = useTheme();
  const isReduced = useReducedMotion();
  const { state, clock } = useApp();
  const metrics = weekMetrics(state, endDate);
  const [picked, setPicked] = useState<WeekMetric | null>(null);
  const [day, setDay] = useState<string | null>(null);
  if (!metrics.length) return null;
  const first = opening && metrics.includes(opening) ? opening : weekOpening(`${title} ${said ?? ""}`, metrics);
  const metric = picked && metrics.includes(picked) ? picked : first;
  const view = weekView(state, metric, endDate, localDate(clock));
  const readout = day ? (view.bars.find((bar) => bar.date === day)?.readout ?? view.average) : view.average;
  const tone = toneOf(metric, colors, themeMacroColor(scheme).protein);
  return (
    <View role="region" aria-label={`${title}, ${view.range}`} testID="week-bars">
      <AppText size={fontSize.xl} heading accessibilityRole="header" accessibilityLabel={`${title}, ${view.range}`} style={isTitleHidden ? srOnly : undefined}>
        {title}
      </AppText>
      <View role="group" accessibilityLabel={`${STAGE[metric].title} por dia`} style={styles.days}>
        {view.bars.map((bar) => {
          const isOn = bar.date === day;
          return (
            <Pressable
              key={bar.date}
              accessibilityRole="button"
              accessibilityLabel={bar.readout.spoken}
              accessibilityState={{ selected: isOn }}
              {...webAttrs({ "aria-pressed": isOn })}
              onPress={() => {
                selectionHaptic();
                setDay(isOn ? null : bar.date);
              }}
              style={styles.day}
            >
              <View style={styles.track}>
                <Animated.View
                  style={{
                    height: (HEIGHT * bar.percent) / 100,
                    opacity: isOn ? 1 : FADED,
                    backgroundColor: tone,
                    transitionProperty: ["height", "opacity", "backgroundColor"],
                    transitionDuration: isReduced ? 0 : GROW_MS,
                    transitionTimingFunction: EASE,
                  }}
                />
              </View>
              <AppText size={fontSize.md} color={isOn ? colors.text : colors.muted} align="center">
                {WEEKDAYS[weekdayOf(bar.date)]!.short}
              </AppText>
            </Pressable>
          );
        })}
      </View>
      <View style={styles.foot}>
        {metrics.length > 1 && (
          <View role="group" accessibilityLabel="O que a semana mostra" style={styles.metrics}>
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
                    setPicked(key);
                  }}
                  collapsable={false}
                  style={[styles.metric, isOn && styles.metricOn]}
                >
                  <Phosphor name={STAGE[key].icon} size={24} color={isOn ? colors.text : colors.muted} />
                </Pressable>
              );
            })}
          </View>
        )}
        <View style={styles.read}>
          <AppText aria-live="polite" accessibilityLiveRegion="polite" style={srOnly} testID="week-live">
            {readout?.spoken ?? "Semana sem registro"}
          </AppText>
          <View {...HIDDEN}>
            <AppText size={fontSize["3xl"]} heading align="right" numberOfLines={1} style={styles.tabular} testID="week-value">
              {readout?.value ?? "—"}
              {readout && (
                <AppText size={fontSize.md} color={colors.muted}>
                  {` ${readout.unit}`}
                </AppText>
              )}
            </AppText>
            <AppText size={fontSize.md} color={colors.muted} align="right" lineHeight={fontSize.md * 1.2}>
              {readout?.when ?? "sem registro"}
            </AppText>
          </View>
        </View>
      </View>
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  days: { flexDirection: "row", gap: 8, marginTop: 12 },
  day: { flex: 1, minWidth: 0, gap: 6 },
  track: { height: HEIGHT, justifyContent: "flex-end", borderRadius: 10, overflow: "hidden", backgroundColor: colors.surface2 },
  foot: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8, minHeight: 44, marginTop: 6 },
  metrics: { flexDirection: "row", gap: 2 },
  metric: { width: 44, height: 44, borderRadius: 11, alignItems: "center", justifyContent: "center" },
  metricOn: { backgroundColor: colors.surface2 },
  read: { flex: 1, minWidth: 0, alignItems: "flex-end" },
  tabular: { fontVariant: ["tabular-nums"] },
}));
