import type { ReactNode } from "react";
import Animated, { type AnimatedStyle } from "react-native-reanimated";
import type { StyleProp, ViewStyle } from "react-native";
import { View } from "react-native";
import Svg, { Circle, Path } from "react-native-svg";
import { rimLength, TABLE_PLATE } from "@shared/lib/one-table";
import { circlePath } from "@/components/hoje/ring-path";
import { useCountUp } from "@/components/ui/metric";
import { makeStyles, useThemeColors } from "@/theme/theme";
import { mixColors } from "@/theme/tokens";
import { placeOf, type Box } from "./stage";

const { size: BOX, center: CENTER, rim: RIM, rimWidth: WIDTH, well: WELL } = TABLE_PLATE;
/** Sombra chapada, como louça sob a luz da janela. */
const SHADE = 0.036;
const TRACK = 0.2;
const WELL_LINE = 0.09;

/**
 * O prato branco da mesa com a volta na borda: `share` é a parte pintada (0 a 1) e `isSteady` acompanha o dedo sem
 * atraso. Cada forma põe a sua comida por cima.
 */
export function PlateFace({
  box,
  share,
  tone,
  isSteady = false,
  motion,
  children,
  testID,
}: {
  box: Box;
  share: number | null;
  tone: string;
  isSteady?: boolean;
  motion?: StyleProp<AnimatedStyle<ViewStyle>>;
  children?: ReactNode;
  testID?: string;
}) {
  const styles = useStyles();
  const colors = useThemeColors();
  const counted = useCountUp(share);
  const shown = isSteady ? share : counted;
  return (
    <Animated.View
      testID={testID}
      collapsable={false}
      style={[styles.plate, placeOf(box), { boxShadow: `0px ${box.size * SHADE}px 0px ${colors.tableShade}` }, motion]}
    >
      <View pointerEvents="none">
        <Svg width={box.size} height={box.size} viewBox={`0 0 ${BOX} ${BOX}`}>
          <Circle cx={CENTER} cy={CENTER} r={RIM} fill="none" stroke={mixColors(tone, colors.plate, TRACK)} strokeWidth={WIDTH} />
          {shown !== null && shown > 0 && (
            <Path
              d={circlePath(CENTER, RIM)}
              fill="none"
              stroke={tone}
              strokeWidth={WIDTH}
              strokeLinecap="round"
              strokeDasharray={`${shown * rimLength} ${rimLength}`}
            />
          )}
          <Circle cx={CENTER} cy={CENTER} r={WELL} fill="none" stroke={mixColors(colors.plateInk, colors.plate, WELL_LINE)} strokeWidth={1.5} />
        </Svg>
      </View>
      {children}
    </Animated.View>
  );
}

const useStyles = makeStyles((colors) => ({ plate: { position: "absolute", backgroundColor: colors.plate } }));
