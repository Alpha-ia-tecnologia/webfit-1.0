import { useEffect, type RefObject } from "react";
import { View } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, { cubicBezier, useReducedMotion } from "react-native-reanimated";
import Svg, { Circle, Path } from "react-native-svg";
import { arcDash } from "@shared/lib/charts";
import { WEEK_SPOTS, weekPlateAt, type WeekPlate } from "@shared/lib/one-table";
import { circlePath } from "@/components/hoje/ring-path";
import { AppText } from "@/components/ui";
import { adjustable } from "@/components/ui/adjustable";
import { FoodArt } from "@/components/ui/food-art";
import { selectionHaptic } from "@/lib/haptics";
import { makeStyles, useThemeColors } from "@/theme/theme";
import { fontSize, mixColors } from "@/theme/tokens";
import { placeOf, useMorph, type Box, type Stage } from "./stage";

const VIEW = 86;
const CENTER = VIEW / 2;
const RADIUS = 40;
const STROKE = 4;
const SIZE = 21;
const BIG = 1.3;
const EASE = cubicBezier(0.16, 1, 0.3, 1);

function Dish({ plate, box, from, isOn }: { plate: WeekPlate; box: Box; from: Box | null; isOn: boolean }) {
  const styles = useStyles();
  const colors = useThemeColors();
  const isReduced = useReducedMotion();
  const morph = useMorph(from, { ...box, size: box.size * BIG });
  return (
    <Animated.View style={[styles.place, placeOf(box), isOn && styles.on, morph]}>
      <Animated.View
        collapsable={false}
        style={[
          styles.dish,
          { borderRadius: box.size / 2, transform: [{ scale: isOn ? BIG : 1 }] },
          { transitionProperty: "transform", transitionDuration: isReduced ? 0 : 350, transitionTimingFunction: EASE },
        ]}
      >
        <View style={styles.ring}>
          <Svg width={box.size} height={box.size} viewBox={`0 0 ${VIEW} ${VIEW}`}>
            <Circle cx={CENTER} cy={CENTER} r={RADIUS} fill="none" stroke={mixColors(colors.tomato, colors.plate, 0.2)} strokeWidth={STROKE} />
            {plate.percent !== null && plate.percent > 0 && (
              <Path
                d={circlePath(CENTER, RADIUS)}
                fill="none"
                stroke={colors.tomato}
                strokeWidth={STROKE}
                strokeLinecap="round"
                strokeDasharray={arcDash(RADIUS, plate.percent)}
              />
            )}
          </Svg>
        </View>
        {plate.art && <FoodArt art={plate.art} size={box.size / 2} />}
        <AppText size={fontSize.sm} align="center" maxFontSizeMultiplier={1.2} style={styles.label}>
          {plate.label}
        </AppText>
      </Animated.View>
    </Animated.View>
  );
}

/** Os últimos sete dias em sete pratos (WeekScene do web): o dedo passa por eles e o balão conta. */
export function WeekScene({
  stage,
  from,
  shape,
  plates,
  selected,
  onSelect,
}: {
  stage: Stage;
  from: Box | null;
  shape: RefObject<Box | null>;
  plates: readonly WeekPlate[];
  selected: number;
  onSelect: (index: number) => void;
}) {
  const styles = useStyles();
  const boxOf = (i: number): Box => ({
    x: (WEEK_SPOTS[i]!.x / 100) * stage.width,
    y: (WEEK_SPOTS[i]!.y / 100) * stage.height,
    size: stage.unit * SIZE,
  });
  useEffect(() => {
    const box = boxOf(selected);
    shape.current = { ...box, size: box.size * BIG };
  });
  const pick = (index: number | null) => {
    if (index === null || index === selected) return;
    selectionHaptic();
    onSelect(index);
  };
  const under = (x: number, y: number) => pick(weekPlateAt(x, y, stage.width, stage.height));
  const swipe = Gesture.Pan()
    .runOnJS(true)
    .minDistance(4)
    .onUpdate((e) => under(e.x, e.y));
  const tap = Gesture.Tap()
    .runOnJS(true)
    .onEnd((e) => under(e.x, e.y));
  return (
    <GestureDetector gesture={Gesture.Race(swipe, tap)}>
      <View
        collapsable={false}
        testID="week-scene"
        {...adjustable({
          label: "Dia da semana",
          min: 1,
          max: plates.length,
          now: selected + 1,
          text: plates[selected]!.text,
          onStep: (steps) => pick(Math.max(0, Math.min(plates.length - 1, selected + steps))),
        })}
        style={styles.scene}
      >
        {plates.map((plate, i) => (
          <Dish key={plate.date} plate={plate} box={boxOf(i)} from={i === selected ? from : null} isOn={i === selected} />
        ))}
      </View>
    </GestureDetector>
  );
}

const useStyles = makeStyles((colors) => ({
  scene: { position: "absolute", top: 0, right: 0, bottom: 0, left: 0 },
  place: { position: "absolute" },
  on: { zIndex: 1 },
  dish: { flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: colors.plate, boxShadow: `0px 5px 0px ${colors.tableShade}` },
  ring: { position: "absolute", top: 0, left: 0 },
  label: { position: "absolute", top: "100%", left: -10, right: -10, marginTop: 7 },
}));
