import { useEffect, useState } from "react";
import { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from "react-native-reanimated";
import { TABLE_PLATE } from "@shared/lib/one-table";

/** Um desenho redondo na mesa: o centro e o lado, em px a partir do canto do pano. */
export interface Box {
  x: number;
  y: number;
  size: number;
}
export interface Stage {
  width: number;
  height: number;
  /** Um centésimo do lado menor da mesa: prato, copo e desenhos crescem juntos (o --u de OneTable.css). */
  unit: number;
}

const MAX_UNIT = 5.2;
const PLATE = 66;
/** O prato fica um pouco acima do meio, para a fileira de baixo caber. */
const PLATE_Y = 0.48;
const EASE = Easing.bezier(0.16, 1, 0.3, 1);
const MORPH_MS = 520;

export const stageOf = (width: number, height: number): Stage => ({
  width,
  height,
  unit: Math.min(width / 100, (height * 0.82) / 100, MAX_UNIT),
});
export const plateBox = ({ width, height, unit }: Stage): Box => ({ x: width / 2, y: height * PLATE_Y, size: unit * PLATE });
/** Um ponto do quadro do prato (284 × 284) em px da mesa. */
export const onPlate = (plate: Box, spot: { x: number; y: number }): { x: number; y: number } => ({
  x: plate.x - plate.size / 2 + (spot.x / TABLE_PLATE.size) * plate.size,
  y: plate.y - plate.size / 2 + (spot.y / TABLE_PLATE.size) * plate.size,
});
export const placeOf = ({ x, y, size }: Box) => ({ left: x - size / 2, top: y - size / 2, width: size, height: size, borderRadius: size / 2 });

/** O mesmo prato em outra forma: a nova sai do lugar e do tamanho da antiga. */
export function useMorph(from: Box | null, to: Box) {
  const isReduced = useReducedMotion();
  const [start] = useState(() => (from && !isReduced ? { x: from.x - to.x, y: from.y - to.y, scale: from.size / to.size } : null));
  const progress = useSharedValue(start ? 0 : 1);
  useEffect(() => {
    if (start) progress.value = withTiming(1, { duration: MORPH_MS, easing: EASE });
  }, [progress, start]);
  return useAnimatedStyle(() => {
    const left = 1 - progress.value;
    return {
      transform: [
        { translateX: (start?.x ?? 0) * left },
        { translateY: (start?.y ?? 0) * left },
        { scale: 1 + ((start?.scale ?? 1) - 1) * left },
      ],
    };
  });
}
