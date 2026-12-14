import { Syringe } from "@/components/ui/icons";
import { View } from "react-native";
import Svg, { Circle, Path } from "react-native-svg";
import { arcDash, circumference, ringSegments } from "@shared/lib/charts";
import type { NextDose, NextDoseText } from "@shared/lib/treatment";
import { circlePath } from "@/components/hoje/ring-path";
import { AppText } from "@/components/ui";
import { makeStyles, useThemeColors } from "@/theme/theme";
import { fontSize } from "@/theme/tokens";

/** O desenho é feito em 88 × 88 e escala para `size` (como o viewBox do web). */
const VIEW = 88;
const RING_RADIUS = 38;
const RING_CENTER = 44;
const RING_GAP = 4;
const STROKE = 5;
/** Intervalos de 2 a 14 dias viram segmentos (um por dia); os outros, um arco contínuo. */
const SEGMENT_MIN = 2;
const SEGMENT_MAX = 14;

type Props = {
  next: NextDose;
  text: NextDoseText;
  /** segments: um traço por dia do intervalo (Hoje) · arc: arco contínuo e número maior (Seringa). */
  variant?: "segments" | "arc";
  /** Lado em px (o desenho escala). Hoje 78–88; Seringa 96. */
  size?: number;
  /** "next-dose-ring" (Hoje) ou "next-application-ring" (Seringa). */
  testID?: string;
  /** Cartão da caneta no Hoje: número maior (como o .injection-card do web). */
  isLarge?: boolean;
};

/**
 * Anel da próxima dose estimada (NextDoseRing do web): numa cor só, nunca vermelho nem âmbar, mesmo depois da
 * data. O nome acessível (`text.aria`) diz "estimada" e o dia do ciclo. Sem dose.
 */
export function NextDoseRing({ next, text, variant = "segments", size = VIEW, testID = "next-dose-ring", isLarge = false }: Props) {
  const styles = useStyles();
  const colors = useThemeColors();
  const isArc = variant === "arc";
  const isSegmented = !isArc && next.intervalDays >= SEGMENT_MIN && next.intervalDays <= SEGMENT_MAX;
  const filled = Math.min(next.elapsedDays, next.intervalDays);
  const c = circumference(RING_RADIUS);
  const d = circlePath(RING_CENTER, RING_RADIUS);
  const isWord = !text.unit;
  const numberSize = isArc
    ? isWord
      ? fontSize.xl
      : fontSize["5xl"]
    : isWord
      ? fontSize.lg
      : isLarge
        ? fontSize["4xl"]
        : fontSize["2xl"];
  const unitSize = isArc || isLarge ? fontSize.sm : fontSize.xs;
  return (
    <View style={[styles.ring, { width: size, height: size }]} accessibilityRole="image" accessibilityLabel={text.aria} testID={testID}>
      <Svg width={size} height={size} viewBox={`0 0 ${VIEW} ${VIEW}`}>
        {isSegmented ? (
          ringSegments(RING_RADIUS, next.intervalDays, RING_GAP).map((segment, i) => (
            <Path
              key={i}
              d={d}
              fill="none"
              strokeWidth={STROKE}
              strokeLinecap="butt"
              stroke={i < filled ? colors.text : colors.borderSoft}
              strokeDasharray={`${Math.max(0.5, segment.length)} ${c}`}
              strokeDashoffset={segment.offset}
            />
          ))
        ) : (
          <>
            <Circle cx={RING_CENTER} cy={RING_CENTER} r={RING_RADIUS} fill="none" strokeWidth={STROKE} stroke={colors.borderSoft} />
            {next.progress > 0 ? (
              <Path
                d={d}
                fill="none"
                strokeWidth={STROKE}
                strokeLinecap="round"
                stroke={colors.text}
                strokeDasharray={arcDash(RING_RADIUS, next.progress)}
              />
            ) : null}
          </>
        )}
      </Svg>
      <View style={styles.center}>
        {text.ring ? (
          <>
            <AppText heading size={numberSize} lineHeight={numberSize} style={styles.tabular}>
              {text.ring}
            </AppText>
            {text.unit ? (
              <AppText size={unitSize} color={colors.muted} lineHeight={unitSize + 3}>
                {text.unit}
              </AppText>
            ) : null}
          </>
        ) : (
          <Syringe size={24} color={colors.text} />
        )}
      </View>
    </View>
  );
}

const useStyles = makeStyles(() => ({
  ring: { flexShrink: 0 },
  center: { position: "absolute", top: 0, right: 0, bottom: 0, left: 0, alignItems: "center", justifyContent: "center" },
  tabular: { fontVariant: ["tabular-nums"] },
}));
