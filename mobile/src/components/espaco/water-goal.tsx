import { useRef, useState } from "react";
import { useWindowDimensions, View } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Svg, { Path } from "react-native-svg";
import { CUPS_MIN, cupsToMl, waterCups } from "@shared/lib/space-face";
import { AppText } from "@/components/ui";
import { adjustable } from "@/components/ui/adjustable";
import { Phosphor } from "@/components/ui/icons";
import { selectionHaptic } from "@/lib/haptics";
import { useApp } from "@/state/app-context";
import { makeStyles, useThemeColors } from "@/theme/theme";
import { fontSize } from "@/theme/tokens";
import type { GoalDraftProps } from "./use-goal-draft";

const LABEL = "Meta de água";
const CUP = { height: 36, gap: 3, taper: 0.18 };
/** Quanto o dedo anda de lado para os copos tomarem o gesto, e na vertical para devolvê-lo à rolagem. */
const SWIPE_X = 6;
const SCROLL_Y = 12;
const TAP = { ms: 2000, slop: 10 };
const NARROW_BELOW = 360;

/** Os copos de `from` a `to` num traço só, cada um mais estreito embaixo. */
function cupsPath(from: number, to: number, width: number): string {
  let d = "";
  for (let i = from; i < to; i++) {
    const x = i * (width + CUP.gap);
    const inset = width * CUP.taper;
    d += `M${x} 0H${x + width}L${x + width - inset} ${CUP.height}H${x + inset}Z`;
  }
  return d;
}

/** Meta de água em copos de 250 ml (WaterGoal do web): deslizar o dedo enche ou esvazia. */
export function WaterGoal({ draft, onChange, onSave }: GoalDraftProps) {
  const styles = useStyles();
  const colors = useThemeColors();
  const { state } = useApp();
  const isNarrow = useWindowDimensions().width < NARROW_BELOW;
  const [width, setWidth] = useState(0);
  const isDragging = useRef(false);
  const profile = { ...state.profile!, ...draft };
  const cups = waterCups(profile);
  if (!cups) return null;
  const { count, filled } = cups;
  const put = (next: number, isHeld: boolean) => {
    const manualWater = cupsToMl(next, count);
    if (manualWater === profile.manualWater) return;
    selectionHaptic();
    onChange({ manualWater }, isHeld);
  };
  const under = (x: number) => Math.ceil((x / width) * count);
  // Rolar a página com o dedo em cima não muda nada: só deslizar de lado ou tocar.
  const slide = Gesture.Pan()
    .runOnJS(true)
    .enabled(width > 0)
    .activeOffsetX([-SWIPE_X, SWIPE_X])
    .failOffsetY([-SCROLL_Y, SCROLL_Y])
    .onUpdate((e) => {
      isDragging.current = true;
      put(under(e.x), true);
    })
    .onFinalize(() => {
      if (isDragging.current) onSave();
      isDragging.current = false;
    });
  const tap = Gesture.Tap()
    .runOnJS(true)
    .enabled(width > 0)
    .maxDuration(TAP.ms)
    .maxDistance(TAP.slop)
    .onEnd((e, isDone) => {
      if (isDone) put(under(e.x), false);
    });
  const cup = width > 0 ? (width - CUP.gap * (count - 1)) / count : 0;
  const glasses = cup > 0 && (
    <View pointerEvents="none">
      <Svg width={width} height={CUP.height}>
        {filled > 0 && <Path d={cupsPath(0, filled, cup)} fill={colors.waterDeep} />}
        {filled < count && <Path d={cupsPath(filled, count, cup)} fill={colors.tableLine} />}
      </Svg>
    </View>
  );
  const onLayout = (e: { nativeEvent: { layout: { width: number } } }) => setWidth(e.nativeEvent.layout.width);
  return (
    <View style={styles.water} testID="water-goal">
      <Phosphor name="drop" size={28} color={colors.text} />
      {cups.canSlide ? (
        <GestureDetector gesture={Gesture.Race(slide, tap)} touchAction="pan-y">
          <View
            collapsable={false}
            {...adjustable({
              label: LABEL,
              min: CUPS_MIN,
              max: count,
              now: filled,
              text: cups.speech,
              onStep: (steps) => put(Number.isFinite(steps) ? filled + steps : steps > 0 ? count : CUPS_MIN, false),
            })}
            onLayout={onLayout}
            style={styles.cups}
          >
            {glasses}
          </View>
        </GestureDetector>
      ) : (
        <View accessible accessibilityRole="image" accessibilityLabel={`${LABEL}: ${cups.speech}`} onLayout={onLayout} style={styles.cups}>
          {glasses}
        </View>
      )}
      <AppText
        size={isNarrow ? fontSize.xl : fontSize["2xl"]}
        align="right"
        numberOfLines={1}
        style={[styles.text, isNarrow && styles.textNarrow]}
        aria-hidden
        importantForAccessibility="no"
        accessibilityElementsHidden
      >
        {cups.text}
      </AppText>
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  water: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    marginTop: 20,
    paddingTop: 14,
    borderTopWidth: 1,
    borderTopColor: colors.tableLine,
  },
  cups: { flex: 1, minWidth: 0, height: 52, justifyContent: "center", borderRadius: 8 },
  text: { minWidth: 66, fontVariant: ["tabular-nums"] },
  textNarrow: { minWidth: 56 },
}));
