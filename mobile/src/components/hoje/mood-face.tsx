import Svg, { Circle, Path } from "react-native-svg";
import { useTheme } from "@/theme/theme";
import { isTableLook, type ThemeColors } from "@/theme/tokens";

/** Tons sem julgamento: nenhum rosto usa vermelho. Na mesa são todos amarelos: a boca diz a nota, a cor não. */
const faceTones = (colors: ThemeColors) =>
  [
    { fill: colors.surface2, ink: colors.text },
    { fill: colors.surface2, ink: colors.text },
    { fill: colors.surface2, ink: colors.muted },
    { fill: colors.wash, ink: colors.text },
    { fill: colors.border, ink: colors.text },
  ] as const;

/** Rosto desenhado: a boca vai de triste (1) a sorrindo (5). */
export function MoodFace({ rating, size = 40 }: { rating: number; size?: number }) {
  const { scheme, colors } = useTheme();
  const level = Math.min(5, Math.max(1, rating));
  const tone = isTableLook(scheme) ? { fill: colors.sun, ink: colors.plateInk } : faceTones(colors)[level - 1]!;
  const curve = (level - 3) * 4;
  return (
    <Svg width={size} height={size} viewBox="0 0 40 40">
      <Circle cx={20} cy={20} r={18} fill={tone.fill} stroke={isTableLook(scheme) ? "none" : tone.ink} strokeWidth={1.5} />
      <Circle cx={14} cy={16} r={2} fill={tone.ink} />
      <Circle cx={26} cy={16} r={2} fill={tone.ink} />
      <Path
        d={`M12 ${26 - curve / 2} Q20 ${26 + curve} 28 ${26 - curve / 2}`}
        fill="none"
        stroke={tone.ink}
        strokeWidth={2}
        strokeLinecap="round"
      />
    </Svg>
  );
}
