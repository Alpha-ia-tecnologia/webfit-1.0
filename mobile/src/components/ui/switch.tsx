import { useEffect } from "react";
import { Pressable, View } from "react-native";
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from "react-native-reanimated";
import { spaceKey, webAttrs } from "@/components/refeicao/web-a11y";
import { makeStyles, useThemeColors } from "@/theme/theme";

const WIDTH = 46;
const HEIGHT = 28;
const KNOB = 16;
const INSET = 6;
const TRAVEL = WIDTH - KNOB - INSET * 2;
const SLIDE_MS = 180;
/** 28 pt à vista, toque de 44. */
const HIT = { top: 8, bottom: 8, left: 4, right: 4 } as const;

type Props = {
  value: boolean;
  onValueChange: (value: boolean) => void;
  accessibilityLabel: string;
  disabled?: boolean;
};

/** O desenho do interruptor: desligado é só o contorno com a bolinha pequena; ligado, cheio com a bolinha clara. */
export function SwitchMark({ value }: { value: boolean }) {
  const styles = useStyles();
  const colors = useThemeColors();
  const isReduced = useReducedMotion();
  const on = useSharedValue(value ? 1 : 0);
  useEffect(() => {
    on.value = isReduced ? (value ? 1 : 0) : withTiming(value ? 1 : 0, { duration: SLIDE_MS });
  }, [value, isReduced, on]);
  const knob = useAnimatedStyle(() => ({ transform: [{ translateX: on.value * TRAVEL }, { scale: 1 + on.value * 0.25 }] }));
  return (
    <View
      aria-hidden
      importantForAccessibility="no-hide-descendants"
      style={[styles.track, { borderColor: value ? colors.action : colors.inkOff, backgroundColor: value ? colors.action : colors.surface }]}
    >
      <Animated.View style={[styles.knob, { backgroundColor: value ? colors.onAction : colors.inkOff }, knob]} />
    </View>
  );
}

/** Interruptor (.switch do web). Numa linha que já é o interruptor, use só o `SwitchMark`. */
export function Switch({ value, onValueChange, accessibilityLabel, disabled = false }: Props) {
  const styles = useStyles();
  const toggle = () => onValueChange(!value);
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ checked: value, disabled }}
      {...webAttrs({ "aria-checked": value })}
      disabled={disabled}
      hitSlop={HIT}
      onPress={toggle}
      {...spaceKey(toggle)}
      style={[styles.hit, disabled && styles.disabled]}
    >
      <SwitchMark value={value} />
    </Pressable>
  );
}

const useStyles = makeStyles(() => ({
  hit: { flexShrink: 0, borderRadius: HEIGHT / 2 },
  track: { width: WIDTH, height: HEIGHT, flexShrink: 0, borderRadius: HEIGHT / 2, borderWidth: 1.5, justifyContent: "center" },
  knob: { width: KNOB, height: KNOB, marginLeft: INSET - 1.5, borderRadius: KNOB / 2 },
  disabled: { opacity: 0.6 },
}));
