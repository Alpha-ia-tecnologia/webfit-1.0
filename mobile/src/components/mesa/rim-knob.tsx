import { useRef } from "react";
import { View } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import { dialShare, dialValue, rimPoint, rimShareAt, TABLE_PLATE, type DialRange } from "@shared/lib/one-table";
import { adjustable } from "@/components/ui/adjustable";
import { selectionHaptic } from "@/lib/haptics";
import { makeStyles, useThemeColors } from "@/theme/theme";

const HIT = 56;
const KNOB = 32;

/** A ponta da borda do prato: gira com o dedo; no leitor de tela, anda um passo por vez (RimKnob do web). */
export function RimKnob({
  size,
  value,
  range,
  label,
  text,
  onChange,
  onRelease,
}: {
  /** Lado do prato, em px. */
  size: number;
  value: number;
  range: DialRange;
  label: string;
  text: string;
  /** `isHeld`: o dedo ainda está na borda. */
  onChange: (value: number, isHeld: boolean) => void;
  onRelease?: () => void;
}) {
  const styles = useStyles();
  const colors = useThemeColors();
  const scale = size / TABLE_PLATE.size;
  const share = dialShare(value, range);
  const at = rimPoint(share);
  const from = useRef({ x: 0, y: 0 });
  const move = (next: number, isHeld: boolean) => {
    if (next === value) return;
    selectionHaptic();
    onChange(next, isHeld);
  };
  const turn = Gesture.Pan()
    .runOnJS(true)
    .minDistance(1)
    .shouldCancelWhenOutside(false)
    .onBegin(() => {
      from.current = { x: at.x - TABLE_PLATE.center, y: at.y - TABLE_PLATE.center };
    })
    .onUpdate((e) =>
      move(dialValue(rimShareAt(from.current.x + e.translationX / scale, from.current.y + e.translationY / scale, share), range), true),
    )
    .onEnd(() => onRelease?.());
  return (
    <GestureDetector gesture={turn}>
      <View
        collapsable={false}
        testID="plate-knob"
        {...adjustable({
          label,
          min: range.min,
          max: range.max,
          now: value,
          text,
          onStep: (steps) =>
            move(
              Number.isFinite(steps)
                ? Math.round(Math.max(range.min, Math.min(range.max, value + steps * range.step)) * 100) / 100
                : steps > 0
                  ? range.max
                  : range.min,
              false,
            ),
        })}
        style={[styles.hit, { left: at.x * scale - HIT / 2, top: at.y * scale - HIT / 2 }]}
      >
        <View style={[styles.knob, { borderColor: colors.tomato }]} />
      </View>
    </GestureDetector>
  );
}

const useStyles = makeStyles((colors) => ({
  hit: { position: "absolute", zIndex: 2, width: HIT, height: HIT, alignItems: "center", justifyContent: "center" },
  knob: { width: KNOB, height: KNOB, borderRadius: KNOB / 2, borderWidth: 4, backgroundColor: colors.plate },
}));
