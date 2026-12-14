import Svg, { G, Line, Rect } from "react-native-svg";
import type { InjectionMethod } from "@shared/types";
import { useThemeColors } from "@/theme/theme";
import { ART, useArtColors } from "./art-colors";

const HIDDEN = {
  accessibilityElementsHidden: true,
  importantForAccessibility: "no-hide-descendants",
  "aria-hidden": true,
} as const;

/** Frasco com tampa e uma seringa de insulina ao lado. */
function VialArt() {
  const colors = useThemeColors();
  const art = useArtColors();
  return (
    <>
      <Rect x={6} y={14} width={16} height={26} rx={4} fill={colors.surface2} stroke={colors.text} strokeWidth={2} />
      <Rect x={8} y={8} width={12} height={7} rx={2} fill={colors.text} />
      <Rect x={9} y={26} width={10} height={11} rx={2} fill={colors.text} opacity={0.35} />
      <G transform="rotate(-35 34 26)">
        <Rect x={30} y={8} width={8} height={28} rx={2} fill={art.artPaper} stroke={ART.artMuted} strokeWidth={1.8} />
        <Rect x={31.5} y={22} width={5} height={12.5} fill={colors.text} opacity={0.55} />
        <Line x1={34} x2={34} y1={2} y2={8} stroke={ART.artMuted} strokeWidth={1.6} strokeLinecap="round" />
        <Rect x={31} y={36} width={6} height={6} rx={1} fill={ART.artLine} />
        <Rect x={28} y={42} width={12} height={3} rx={1.5} fill={ART.artMuted} />
      </G>
    </>
  );
}

/** Caneta com seletor: corpo longo, janela da dose e o botão giratório. */
function PenArt() {
  const colors = useThemeColors();
  const art = useArtColors();
  return (
    <G transform="rotate(-35 24 24)">
      <Rect x={4} y={19} width={34} height={10} rx={5} fill={colors.surface2} stroke={colors.text} strokeWidth={2} />
      <Rect x={20} y={21.5} width={9} height={5} rx={1.5} fill={art.artPaper} stroke={colors.text} strokeWidth={1.4} />
      <Rect x={38} y={20} width={6} height={8} rx={2} fill={colors.text} />
      <Rect x={1} y={21} width={4} height={6} rx={1} fill={ART.artLine} stroke={ART.artMuted} strokeWidth={1} />
      <Line x1={10} x2={10} y1={21} y2={27} stroke={ART.artMuted} strokeWidth={1.2} />
      <Line x1={13} x2={13} y1={21} y2={27} stroke={ART.artMuted} strokeWidth={1.2} />
    </G>
  );
}

/** Caneta de dose única (autoinjetor): corpo largo, visor e a base de acionamento. */
function SingleDoseArt() {
  const colors = useThemeColors();
  const art = useArtColors();
  return (
    <G transform="rotate(-35 24 24)">
      <Rect x={6} y={16} width={30} height={16} rx={8} fill={colors.surface2} stroke={colors.text} strokeWidth={2} />
      <Rect x={15} y={20.5} width={10} height={7} rx={3.5} fill={art.artPaper} stroke={colors.text} strokeWidth={1.4} />
      <Rect x={36} y={18} width={7} height={12} rx={3} fill={colors.text} />
      <Rect x={2} y={19} width={5} height={10} rx={2} fill={ART.artLine} stroke={ART.artMuted} strokeWidth={1} />
    </G>
  );
}

/** Desenho de 48 × 48 de cada modo de aplicação, em tinta, com os traços cinza da arte. */
export function MethodArt({ method, size = 48 }: { method: InjectionMethod; size?: number }) {
  return (
    <Svg viewBox="0 0 48 48" width={size} height={size} {...HIDDEN}>
      {method === "frasco" ? <VialArt /> : method === "caneta" ? <PenArt /> : <SingleDoseArt />}
    </Svg>
  );
}
