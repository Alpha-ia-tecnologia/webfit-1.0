import { useRef, useState, type ReactNode } from "react";
import { useWindowDimensions, View } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Svg, { Circle, Path } from "react-native-svg";
import { DIAL, dialAngle, dialArc, dialPoint, dialTurn, dialValue } from "@shared/lib/dial";
import { selectionHaptic } from "@/lib/haptics";
import { makeStyles, useThemeColors } from "@/theme/theme";
import { adjustable } from "./adjustable";

const MAX_SIZE = 280;
/** Recuo das folhas dos dois lados. */
const SHEET_PADDING = 40;
const STROKE = 10;
const GRIP = 36;
/** Alvo em volta da alça. */
const HIT = 60;
const INSET = 0.22;

/**
 * Anel que se gira com o dedo para escolher um número (o Dial do web); o miolo é de quem usa (um valor digitável, um
 * prato). A alça acompanha o dedo, o valor anda em passos, e ao soltar ela encaixa no passo. O leitor de tela anda um
 * passo por vez.
 */
export function Dial({
  value,
  min,
  max,
  step,
  label,
  text,
  onChange,
  color,
  trackColor,
  stroke = STROKE,
  size,
  isDisabled = false,
  children,
}: {
  value: number;
  min: number;
  max: number;
  step: number;
  label: string;
  /** O valor por extenso, para o leitor de tela. */
  text: string;
  onChange: (value: number) => void;
  color?: string;
  /** O que falta do anel; padrão: o fio da mesa. */
  trackColor?: string;
  /** Espessura do anel, na medida de 280. */
  stroke?: number;
  size?: number;
  isDisabled?: boolean;
  children?: ReactNode;
}) {
  const styles = useStyles();
  const colors = useThemeColors();
  const window = useWindowDimensions().width;
  const side = size ?? Math.min(MAX_SIZE, window - SHEET_PADDING);
  const scale = side / DIAL.size;
  const ink = color ?? colors.fill;
  const bounds = { min, max, step };
  /** O ângulo da alça enquanto o dedo a segura; solta, ela fica no valor. */
  const [held, setHeld] = useState<number | null>(null);
  const angle = held ?? dialAngle(value, bounds);
  const knob = dialPoint(angle);
  const from = useRef({ x: 0, y: 0 });
  const put = (next: number) => {
    if (isDisabled || Math.abs(next - value) < step / 2) return;
    selectionHaptic();
    onChange(next);
  };
  const turn = Gesture.Pan()
    .runOnJS(true)
    .enabled(!isDisabled)
    .minDistance(1)
    .onBegin(() => {
      from.current = { x: knob.x - DIAL.center, y: knob.y - DIAL.center };
    })
    .onUpdate((e) => {
      const next = dialTurn(from.current.x + e.translationX / scale, from.current.y + e.translationY / scale, angle);
      setHeld(next);
      put(dialValue(next, bounds));
    })
    .onFinalize(() => setHeld(null));
  return (
    <View pointerEvents="box-none" style={[styles.dial, { width: side, height: side }]}>
      <View pointerEvents="none">
        <Svg width={side} height={side} viewBox={`0 0 ${DIAL.size} ${DIAL.size}`}>
          <Circle cx={DIAL.center} cy={DIAL.center} r={DIAL.radius} fill="none" stroke={trackColor ?? colors.tableLine} strokeWidth={stroke} />
          <Path d={dialArc(angle) || "M0 0"} fill="none" stroke={ink} strokeWidth={stroke} strokeLinecap="round" />
        </Svg>
      </View>
      {/* O miolo não cobre o anel: só o que está dentro dele recebe o toque. */}
      <View pointerEvents="box-none" style={[styles.center, { top: side * INSET, left: side * INSET, width: side * (1 - INSET * 2), height: side * (1 - INSET * 2) }]}>
        {children}
      </View>
      <GestureDetector gesture={turn}>
        <View
          collapsable={false}
          {...adjustable({
            label,
            min,
            max,
            now: Number(value.toFixed(2)),
            text,
            isDisabled,
            onStep: (steps) => put(Number.isFinite(steps) ? Math.min(max, Math.max(min, value + steps * step)) : steps > 0 ? max : min),
          })}
          style={[styles.hit, { left: knob.x * scale - HIT / 2, top: knob.y * scale - HIT / 2 }]}
        >
          <View style={[styles.grip, { borderColor: ink }]}>
            <View style={[styles.line, { backgroundColor: ink }]} />
            <View style={[styles.line, { backgroundColor: ink }]} />
          </View>
        </View>
      </GestureDetector>
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  dial: { alignSelf: "center" },
  center: { position: "absolute", alignItems: "center", justifyContent: "center" },
  hit: { position: "absolute", width: HIT, height: HIT, alignItems: "center", justifyContent: "center" },
  grip: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    width: GRIP,
    height: GRIP,
    borderRadius: GRIP / 2,
    borderWidth: 4,
    backgroundColor: colors.surface,
  },
  line: { width: 2, height: 10, borderRadius: 1 },
}));
