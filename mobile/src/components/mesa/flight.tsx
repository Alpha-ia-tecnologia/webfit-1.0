import { useCallback, useEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import { View } from "react-native";
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";
import { makeStyles } from "@/theme/theme";
import type { Box } from "./stage";

const SAVE_MS = 620;
/** Altura da curva no meio do caminho. */
const ARC = 30;
/** Quadros à espera do lugar de chegada, que só existe depois que o registro entra no dia. */
const LANDING_TRIES = 30;

/** Centro e altura de um elemento na janela; null fora da tela. */
export function measureBox(ref: RefObject<View | null>): Promise<Box | null> {
  return new Promise((resolve) => {
    if (!ref.current) return resolve(null);
    ref.current.measureInWindow((x, y, width, height) => resolve(height ? { x: x + width / 2, y: y + height / 2, size: height } : null));
  });
}
const nextFrame = () => new Promise((resolve) => requestAnimationFrame(resolve));

interface Flight {
  id: number;
  node: ReactNode;
  from: Box;
  to: Box;
}

function Flying({ flight: { node, from, to }, onLanded }: { flight: Flight; onLanded: () => void }) {
  const styles = useStyles();
  const way = useSharedValue(0);
  useEffect(() => {
    way.value = withTiming(1, { duration: SAVE_MS, easing: Easing.inOut(Easing.quad) }, () => {
      scheduleOnRN(onLanded);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- o voo acontece uma vez
  }, []);
  const size = to.size / from.size;
  const motion = useAnimatedStyle(() => {
    const t = way.value;
    return {
      transform: [
        { translateX: (to.x - from.x) * t },
        { translateY: (to.y - from.y) * t - ARC * 4 * t * (1 - t) },
        { scale: 1 + (size - 1) * t },
      ],
    };
  });
  return (
    <Animated.View
      style={[styles.copy, { left: from.x - from.size / 2, top: from.y - from.size / 2, width: from.size, height: from.size }, motion]}
    >
      {node}
    </Animated.View>
  );
}

/**
 * O que vai da mesa para o fio do dia: uma cópia que voa por cima da tela e encolhe até o lugar novo. `fly` recebe de
 * onde sai (medido antes de gravar) e como achar a chegada.
 */
export function useFlights(root: RefObject<View | null>) {
  const isReduced = useReducedMotion();
  const [flights, setFlights] = useState<Flight[]>([]);
  const count = useRef(0);
  const fly = useCallback(
    async (node: ReactNode, from: Box | null, landing: () => Promise<Box | null>) => {
      if (!from || isReduced) return;
      const frame = await new Promise<{ x: number; y: number } | null>((resolve) => {
        if (!root.current) return resolve(null);
        root.current.measureInWindow((x, y) => resolve({ x, y }));
      });
      let to: Box | null = null;
      for (let i = 0; i < LANDING_TRIES && !to; i++) {
        await nextFrame();
        to = await landing();
      }
      if (!to || !frame) return;
      const inside = (box: Box): Box => ({ ...box, x: box.x - frame.x, y: box.y - frame.y });
      const id = ++count.current;
      setFlights((all) => [...all, { id, node, from: inside(from), to: inside(to) }]);
    },
    [isReduced, root],
  );
  const layer = flights.length ? (
    <View pointerEvents="none" aria-hidden importantForAccessibility="no-hide-descendants" accessibilityElementsHidden style={LAYER} testID="table-flight">
      {flights.map((flight) => (
        <Flying key={flight.id} flight={flight} onLanded={() => setFlights((all) => all.filter(({ id }) => id !== flight.id))} />
      ))}
    </View>
  ) : null;
  return { fly, layer };
}

const LAYER = { position: "absolute", top: 0, right: 0, bottom: 0, left: 0, zIndex: 60 } as const;
const useStyles = makeStyles(() => ({ copy: { position: "absolute" } }));
