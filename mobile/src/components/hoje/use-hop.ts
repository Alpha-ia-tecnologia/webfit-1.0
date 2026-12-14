import { useEffect } from "react";
import { Easing, ReduceMotion, useAnimatedStyle, useSharedValue, withDelay, withSequence, withTiming } from "react-native-reanimated";

const STEP = { duration: 210, easing: Easing.bezier(0.16, 1, 0.3, 1), reduceMotion: ReduceMotion.System } as const;
const APART_MS = 110;
const RISE = 5;

/** O pulinho de quem o agente acabou de citar, um depois do outro; `order` null não faz nada. */
export function useHop(order: number | null) {
  const up = useSharedValue(0);
  useEffect(() => {
    if (order === null) return;
    up.value = withDelay(order * APART_MS, withSequence(withTiming(1, STEP), withTiming(-0.2, STEP), withTiming(0, STEP)), ReduceMotion.System);
  }, [order, up]);
  return useAnimatedStyle(() => ({ transform: [{ translateY: -RISE * up.value }, { scale: 1 + 0.14 * up.value }] }));
}
