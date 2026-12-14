import { useEffect, type RefObject } from "react";
import { View } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated from "react-native-reanimated";
import Svg, { Circle, Path } from "react-native-svg";
import { dayNumber } from "@shared/lib/dates";
import { shiftDate } from "@shared/lib/domain";
import type { TrendPoint } from "@shared/lib/evolution";
import { goalRange, goalWindow, stageNumber, weightDateAt, weightDays, weightStage } from "@shared/lib/evolution-stage";
import type { Profile } from "@shared/types";
import { AppText } from "@/components/ui";
import { adjustable } from "@/components/ui/adjustable";
import { Phosphor } from "@/components/ui/icons";
import { selectionHaptic } from "@/lib/haptics";
import { makeStyles, useThemeColors } from "@/theme/theme";
import { fontSize, mixColors } from "@/theme/tokens";
import { placeOf, useMorph, type Box, type Stage } from "./stage";

const DOT = 46;
const MARK = 3.5;
const ETA = { width: 96, gap: 8 } as const;

/** A curva do peso (WeightScene do web): o prato vira o ponto que o dedo leva, e o balão diz o número. */
export function WeightScene({
  stage: { width, height },
  from,
  shape,
  points,
  profile,
  today,
  date,
  text,
  onDate,
}: {
  stage: Stage;
  from: Box | null;
  shape: RefObject<Box | null>;
  points: readonly TrendPoint[];
  profile: Profile;
  today: string;
  date: string;
  /** O que o balão diz do dia escolhido. */
  text: string;
  onDate: (date: string) => void;
}) {
  const styles = useStyles();
  const colors = useThemeColors();
  const { start, days } = weightDays(points, "tudo", today);
  const goal = goalRange(profile, today) ? (profile.targetWeight ?? null) : null;
  const eta = goal === null ? null : goalWindow(profile, goal, today);
  const curve = weightStage({ points, start, days, date, goal, eta, width, height });
  const dot: Box = { ...curve.knob, size: DOT };
  const morph = useMorph(from, dot);
  useEffect(() => {
    shape.current = dot;
  });
  const pick = (next: string) => {
    if (next === date) return;
    selectionHaptic();
    onDate(next);
  };
  const under = (x: number) => pick(weightDateAt(x, width, start, days, goal !== null));
  const swipe = Gesture.Pan()
    .runOnJS(true)
    .minDistance(4)
    .onUpdate((e) => under(e.x));
  const tap = Gesture.Tap()
    .runOnJS(true)
    .onEnd((e) => under(e.x));
  return (
    <GestureDetector gesture={Gesture.Race(swipe, tap)}>
      <View
        collapsable={false}
        testID="weight-scene"
        {...adjustable({
          label: "Dia da curva de peso",
          min: 0,
          max: days - 1,
          now: Math.max(0, dayNumber(date) - dayNumber(start)),
          text,
          onStep: (steps) => {
            const to = Number.isFinite(steps) ? shiftDate(date, steps) : steps > 0 ? today : start;
            pick(to < start ? start : to > today ? today : to);
          },
        })}
        style={styles.scene}
      >
        <Svg width={width} height={height}>
          <Path d={curve.area || "M0 0"} fill={colors.wash} />
          {curve.cone && <Path d={curve.cone} fill={mixColors(colors.tomato, colors.bg, 0.18)} />}
          {curve.goalY !== null && (
            <Path d={`M0 ${curve.goalY}H${width}`} fill="none" stroke={colors.tomato} strokeWidth={2} strokeDasharray="3 6" />
          )}
          <Path d={curve.line || "M0 0"} fill="none" stroke={colors.text} strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" />
          {curve.marks.map((mark) => (
            <Circle key={mark.key} cx={mark.x + mark.width / 2} cy={mark.y + mark.height / 2} r={MARK} fill={colors.text} />
          ))}
        </Svg>
        {curve.goalY !== null && goal !== null && (
          <AppText size={fontSize.md} maxFontSizeMultiplier={1.2} style={[styles.text, { left: 16, bottom: height - curve.goalY + 4 }]}>
            {stageNumber("weight", goal)}
          </AppText>
        )}
        {eta && curve.goalY !== null && (
          <AppText
            size={fontSize.md}
            align="center"
            maxFontSizeMultiplier={1.1}
            style={[
              styles.text,
              { width: ETA.width, left: Math.min(width - ETA.width, curve.coneX - ETA.width / 2), top: curve.goalY + ETA.gap },
            ]}
          >
            {eta.label}
          </AppText>
        )}
        <Animated.View collapsable={false} pointerEvents="none" style={[styles.dot, placeOf(dot), morph]}>
          <Phosphor name="scales" size={22} color={colors.plateInk} />
        </Animated.View>
      </View>
    </GestureDetector>
  );
}

const useStyles = makeStyles((colors) => ({
  scene: { position: "absolute", top: 0, right: 0, bottom: 0, left: 0 },
  text: { position: "absolute" },
  dot: {
    position: "absolute",
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 3,
    borderColor: colors.text,
    backgroundColor: colors.plate,
  },
}));
