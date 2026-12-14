import { useWindowDimensions, View } from "react-native";
import Svg, { Circle, Line } from "react-native-svg";
import type { FoodArt as FoodArtName } from "@shared/lib/food-art";
import { artSpots, PLATE, sliceArcs } from "@shared/lib/plate";
import { LogoMark } from "@/components/brand/logo";
import { FoodArt } from "@/components/ui/food-art";
import { makeStyles, useThemeColors } from "@/theme/theme";
import { mixColors } from "@/theme/tokens";

/** Um dia de comida: café, almoço, lanche e jantar, nos lugares em que aparecem no prato do Hoje. */
const DAY: readonly (readonly FoodArtName[])[] = [
  ["hot-beverage", "bread"],
  ["cooked-rice", "beans", "leafy-green"],
  ["banana"],
  ["fish", "broccoli"],
];
/** Nível do copo no desenho (a água abre do centro até a borda). */
const CUP_LEVEL = 0.72;
/** Pano menor que o do Hoje, para os botões da abertura caberem na primeira tela. */
const MAX_CLOTH = 290;
const CLOTH_RATIO = 334 / 346;
const PAGE_PADDING = 16;
const FRINGE = 7;
/** Listras de cada lado do pano: distância da borda e espessura. */
const STRIPES = [
  [12, 3],
  [19, 1],
] as const;
/** Medidas em fração da largura do pano, as mesmas do Hoje. */
const OF_CLOTH = { plate: 0.786, plateAt: 0.04, art: 0.101, mark: 0.25, cup: 0.3, cupRight: 0.023, cupBottom: 0.18 } as const;

/** A mesa do Hoje como desenho de abertura: o prato servido, com a marca no miolo, e o copo. Só enfeite. */
export function TableArt() {
  const styles = useStyles();
  const colors = useThemeColors();
  const cloth = Math.min(MAX_CLOTH, useWindowDimensions().width - (PAGE_PADDING + FRINGE) * 2);
  const height = cloth * CLOTH_RATIO;
  const plate = cloth * OF_CLOTH.plate;
  const art = cloth * OF_CLOTH.art;
  const cup = cloth * OF_CLOTH.cup;
  const arcs = sliceArcs(DAY.length);
  return (
    <View
      pointerEvents="none"
      aria-hidden
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      testID="table-art"
      style={[styles.cloth, { width: cloth, height }]}
    >
      {STRIPES.flatMap(([at, thick]) => [
        <View key={`l${at}`} style={[styles.stripe, { left: at, width: thick }]} />,
        <View key={`r${at}`} style={[styles.stripe, { right: at, width: thick }]} />,
      ])}
      {[-FRINGE, cloth].map((left) => (
        <View key={left} style={[styles.layer, { left }]}>
          <Svg width={FRINGE} height={height}>
            <Line x1={FRINGE / 2} x2={FRINGE / 2} y1={1} y2={height - 1} stroke={colors.tableCloth} strokeWidth={FRINGE} strokeDasharray="2.5 2.5" />
          </Svg>
        </View>
      ))}
      <View style={[styles.layer, { top: cloth * OF_CLOTH.plateAt, left: cloth * OF_CLOTH.plateAt, width: plate, height: plate }]}>
        <Shade size={plate} x={3} y={8} />
        <Svg width={plate} height={plate} viewBox={`0 0 ${PLATE.size} ${PLATE.size}`} style={styles.layer}>
          <Circle cx={PLATE.center} cy={PLATE.center} r={PLATE.rim} fill={colors.plate} />
        </Svg>
        {DAY.flatMap((arts, i) =>
          artSpots(arcs[i]!.middle, arts.length).map((spot, at) => (
            <View key={arts[at]} style={[styles.layer, { left: (spot.left / 100) * plate - art / 2, top: (spot.top / 100) * plate - art / 2 }]}>
              <FoodArt art={arts[at]!} size={art} />
            </View>
          )),
        )}
        <View style={[styles.layer, styles.center, { width: plate, height: plate }]}>
          <LogoMark size={cloth * OF_CLOTH.mark} />
        </View>
      </View>
      <View style={[styles.cup, { right: cloth * OF_CLOTH.cupRight, bottom: cloth * OF_CLOTH.cupBottom, width: cup, height: cup }]}>
        <Shade size={cup} x={2} y={6} />
        <Svg width={cup} height={cup} viewBox="0 0 100 100" style={styles.layer}>
          <Circle cx={50} cy={50} r={46.5} fill={mixColors(colors.water, colors.plate, 0.2)} stroke={colors.plate} strokeWidth={7} />
          <Circle cx={50} cy={50} r={41 * CUP_LEVEL} fill={colors.water} />
        </Svg>
      </View>
    </View>
  );
}

/** Sombra chapada e deslocada sob a louça, como no prato do Hoje. */
function Shade({ size, x, y }: { size: number; x: number; y: number }) {
  const styles = useStyles();
  const inset = size * 0.02;
  const side = size - inset * 2;
  return <View style={[styles.shade, { top: inset + y, left: inset + x, width: side, height: side, borderRadius: side / 2 }]} />;
}

const useStyles = makeStyles((colors) => ({
  cloth: { alignSelf: "center", backgroundColor: colors.tableCloth },
  layer: { position: "absolute", top: 0, left: 0 },
  stripe: { position: "absolute", top: 0, bottom: 0, backgroundColor: colors.tableStripe },
  shade: { position: "absolute", backgroundColor: colors.tableShade },
  center: { alignItems: "center", justifyContent: "center" },
  cup: { position: "absolute" },
}));
