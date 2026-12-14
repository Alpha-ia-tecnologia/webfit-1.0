import { View } from "react-native";
import Svg, { Circle, Ellipse, G, Path } from "react-native-svg";
import type { Shape } from "@shared/components/injecao/bodySilhouette";
import {
  BACK_DETAILS,
  FACE_SIDE_ORDER,
  FIGURE_VIEWBOX,
  FRONT_DETAILS,
  OUTLINE,
  SPOT_POINTS,
  badgeGroups,
} from "@shared/components/injecao/bodyViews";
import { SIDES, spotLabel } from "@shared/lib/injection";
import { FACE_LABEL, SITE_FACE, type BodyFace, type RotationModel, type Spot } from "@shared/lib/rotation";
import { INJECTION_SITES, type InjectionSide, type InjectionSite } from "@shared/types";
import { AppText } from "@/components/ui";
import { makeStyles, useThemeColors } from "@/theme/theme";
import { fontSize } from "@/theme/tokens";

/** Largura de cada figura (frente e costas); a altura segue a proporção do recorte 100 × 224. */
export const FIGURE_WIDTH = 68;
const FIGURE_ASPECT = 100 / 224;
const FACES: readonly BodyFace[] = ["frente", "costas"];
const HIDDEN = { "aria-hidden": true, importantForAccessibility: "no-hide-descendants", accessibilityElementsHidden: true } as const;

/** Um traço da silhueta gerada; `fallback` completa o que a forma não traz (os detalhes das costas não têm cor). */
export function ShapeElement({ shape, fallback }: { shape: Shape; fallback?: { stroke: string; strokeWidth: number } }) {
  const style = {
    fill: shape.fill ?? (fallback ? "none" : undefined),
    stroke: shape.stroke ?? fallback?.stroke,
    strokeWidth: shape.strokeWidth ?? fallback?.strokeWidth,
    strokeLinejoin: shape.strokeLinejoin,
    strokeLinecap: shape.strokeLinecap ?? (fallback ? "round" : undefined),
    opacity: shape.opacity,
    fillOpacity: shape.fillOpacity,
    strokeOpacity: shape.strokeOpacity,
    strokeDasharray: shape.strokeDasharray,
  } as const;
  if (shape.type === "ellipse") return <Ellipse cx={shape.cx} cy={shape.cy} rx={shape.rx} ry={shape.ry} {...style} />;
  if (shape.type === "circle") return <Circle cx={shape.cx} cy={shape.cy} r={shape.r} {...style} />;
  return <Path d={shape.d} {...style} />;
}

/** Contorno de frente ou de costas, com os detalhes da face. */
export function FigureOutline({ face }: { face: BodyFace }) {
  const colors = useThemeColors();
  const details: readonly Shape[] = face === "frente" ? FRONT_DETAILS : BACK_DETAILS;
  return (
    <>
      {OUTLINE.map((shape, index) => (
        <ShapeElement key={`o${index}`} shape={{ ...shape, fill: colors.surface2, stroke: colors.border, strokeWidth: 1.5 }} />
      ))}
      {details.map((shape, index) => (
        <ShapeElement
          key={`d${index}`}
          shape={
            shape.type === "circle"
              ? { ...shape, fill: colors.inkOff, stroke: undefined }
              : { ...shape, fill: "none", stroke: colors.border, strokeWidth: 1, strokeLinecap: "round" }
          }
        />
      ))}
    </>
  );
}

const matches = (spot: Spot, site: InjectionSite, side: InjectionSide) => spot.site === site && (spot.side === null || spot.side === side);

type Props = {
  site: InjectionSite;
  side: InjectionSide | null;
  model: RotationModel;
};

/** Uma figura (frente ou costas): pontos de cada lado, halo do escolhido, anel do sugerido, selos e letras E/D. */
function Figure({ face, choice, model }: { face: BodyFace; choice: Spot; model: RotationModel }) {
  const styles = useStyles();
  const colors = useThemeColors();
  const sites = INJECTION_SITES.filter((key) => SITE_FACE[key] === face);
  const badges = badgeGroups(model.marks).filter((g) => g.face === face);
  const [leftSide, rightSide] = FACE_SIDE_ORDER[face];
  return (
    <View style={styles.figure}>
      <View style={styles.canvas}>
        <Svg viewBox={FIGURE_VIEWBOX} width="100%" height="100%">
          <FigureOutline face={face} />
          {sites.flatMap((key) =>
            SIDES.map(({ key: sideKey }) => {
              const point = SPOT_POINTS[key][sideKey];
              const isOn = matches(choice, key, sideKey);
              return (
                <G key={`${key}-${sideKey}`}>
                  {isOn && <Circle cx={point.cx} cy={point.cy} r={11} fill={colors.text} opacity={0.16} />}
                  {matches(model.suggested, key, sideKey) && (
                    <Circle cx={point.cx} cy={point.cy} r={7} fill="none" stroke={colors.text} strokeWidth={1.4} strokeDasharray="2 2" />
                  )}
                  <Circle cx={point.cx} cy={point.cy} r={isOn ? 4.5 : 3.5} fill={isOn ? colors.text : colors.muted} stroke={colors.bg} strokeWidth={1.5} />
                </G>
              );
            }),
          )}
        </Svg>
        {badges.map((g) => (
          <View key={`${g.site}-${g.side}`} testID="rotation-badge" pointerEvents="none" style={[styles.badge, { left: `${g.left}%`, top: `${g.top}%` }]} {...HIDDEN}>
            <AppText size={fontSize.sm} color={colors.white} lineHeight={18}>
              {g.text}
            </AppText>
          </View>
        ))}
        <View pointerEvents="none" style={[styles.letter, styles.letterLeft]} {...HIDDEN}>
          <AppText size={fontSize.sm} color={colors.muted}>
            {leftSide === "esquerdo" ? "E" : "D"}
          </AppText>
        </View>
        <View pointerEvents="none" style={[styles.letter, styles.letterRight]} {...HIDDEN}>
          <AppText size={fontSize.sm} color={colors.muted}>
            {rightSide === "esquerdo" ? "E" : "D"}
          </AppText>
        </View>
      </View>
      <View {...HIDDEN}>
        <AppText size={fontSize.sm} color={colors.muted} align="center">
          {FACE_LABEL[face]}
        </AppText>
      </View>
    </View>
  );
}

/**
 * Mapa de rodízio (SERINGA-04): frente (abdômen e coxa) e costas (braço), um ponto por lado da pessoa,
 * selos com as 3 últimas aplicações e o anel tracejado no ponto sugerido. É um resumo visual, sem
 * alvos de toque (local e lado não caberiam em 44 px sem se sobrepor nesta largura): a escolha fica nos
 * rádios "Local de aplicação" e "Lado do corpo". Sugere, nunca bloqueia. O lado é sempre o da pessoa
 * (de frente, o esquerdo fica à direita).
 */
export function BodyMap({ site, side, model }: Props) {
  const styles = useStyles();
  return (
    <View style={styles.body} testID="injection-body-map">
      {/* "Local: Coxa esquerda" evita erro de concordância (coxa selecionada, braço selecionado). */}
      <View accessibilityLiveRegion="polite" aria-live="polite">
        <AppText align="center" testID="injection-site-indicator">
          Local: {spotLabel(site, side)}
        </AppText>
      </View>
      <View style={styles.figures} accessible accessibilityRole="image" accessibilityLabel={model.aria}>
        {FACES.map((face) => (
          <Figure key={face} face={face} choice={{ site, side }} model={model} />
        ))}
      </View>
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  body: { alignItems: "center", gap: 8 },
  figures: { flexDirection: "row", justifyContent: "center", gap: 12 },
  figure: { alignItems: "center", gap: 2 },
  canvas: { width: FIGURE_WIDTH, aspectRatio: FIGURE_ASPECT },
  badge: {
    position: "absolute",
    minWidth: 23,
    height: 23,
    paddingHorizontal: 5,
    marginLeft: 1,
    marginTop: -24,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1.5,
    borderColor: colors.bg,
    backgroundColor: colors.fill,
  },
  letter: { position: "absolute", top: "6%" },
  letterLeft: { left: 0 },
  letterRight: { right: 0 },
}));
