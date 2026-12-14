import { View } from "react-native";
import Svg, { Circle } from "react-native-svg";
import { FIGURE_VIEWBOX, SPOT_POINTS } from "@shared/components/injecao/bodyViews";
import { SIDES } from "@shared/lib/injection";
import { SITE_FACE } from "@shared/lib/rotation";
import type { InjectionSide, InjectionSite } from "@shared/types";
import { useThemeColors } from "@/theme/theme";
import { FigureOutline } from "./body-map";

const WIDTH = 28;
const HEIGHT = 40;
/** Raio do ponto no desenho (sistema 0 0 180 230): legível mesmo na figura de 28 px. */
const DOT_RADIUS = 5;

/**
 * Pictograma decorativo do ponto (28 × 40): a face do local e o ponto em tinta; sem lado conhecido,
 * os dois pontos do local vazados.
 */
export function SitePictogram({ site, side }: { site: InjectionSite; side: InjectionSide | null }) {
  const colors = useThemeColors();
  return (
    <View aria-hidden importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
      <Svg viewBox={FIGURE_VIEWBOX} width={WIDTH} height={HEIGHT}>
        <FigureOutline face={SITE_FACE[site]} />
        {side ? (
          <Circle cx={SPOT_POINTS[site][side].cx} cy={SPOT_POINTS[site][side].cy} r={DOT_RADIUS} fill={colors.text} />
        ) : (
          SIDES.map(({ key }) => (
            <Circle
              key={key}
              cx={SPOT_POINTS[site][key].cx}
              cy={SPOT_POINTS[site][key].cy}
              r={DOT_RADIUS}
              fill={colors.bg}
              stroke={colors.text}
              strokeWidth={1.5}
            />
          ))
        )}
      </Svg>
    </View>
  );
}
