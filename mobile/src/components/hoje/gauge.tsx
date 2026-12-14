import type { ReactNode } from "react";
import { View } from "react-native";
import Svg, { Path } from "react-native-svg";
import { arcLength } from "@shared/lib/charts";
import { makeStyles, useThemeColors } from "@/theme/theme";

const RADIUS = 80;
const STROKE = 10;
const ARC = `M 20 100 A ${RADIUS} ${RADIUS} 0 0 1 180 100`;
/** Comprimento do semicírculo: metade do anel na gramática de gráficos (@shared/lib/charts). */
const ARC_LENGTH = arcLength(RADIUS, 50);

type Props = {
  percent: number | null;
  label: string;
  children: ReactNode;
};

/** Medidor em meio círculo (.gauge): o consumido no tomate do app sobre o trilho claro, com o número no centro. */
export function Gauge({ percent, label, children }: Props) {
  const styles = useStyles();
  const colors = useThemeColors();
  const clamped = percent === null ? 0 : Math.min(100, Math.max(0, percent));
  return (
    <View style={styles.gauge} accessibilityRole="image" accessibilityLabel={label}>
      <Svg viewBox="0 0 200 110" width="100%" height="100%" preserveAspectRatio="xMidYMid meet">
        <Path d={ARC} fill="none" stroke={colors.tomatoTrack} strokeWidth={STROKE} strokeLinecap="round" />
        {clamped > 0 ? (
          <Path
            d={ARC}
            fill="none"
            stroke={colors.tomato}
            strokeWidth={STROKE}
            strokeLinecap="round"
            strokeDasharray={`${ARC_LENGTH}`}
            strokeDashoffset={ARC_LENGTH - arcLength(RADIUS, clamped / 2)}
          />
        ) : null}
      </Svg>
      <View style={styles.center}>{children}</View>
    </View>
  );
}

const useStyles = makeStyles(() => ({
  gauge: { width: "100%", maxWidth: 236, aspectRatio: 200 / 110, alignSelf: "center", marginTop: 6 },
  center: { position: "absolute", left: 0, right: 0, bottom: 2, alignItems: "center" },
}));
