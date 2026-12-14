import { useState } from "react";
import { View, type LayoutChangeEvent } from "react-native";
import Svg, { G, Line, Path, Rect } from "react-native-svg";
import { fmtMl, syringeTicks, volumeMl, type SyringeProfile } from "@shared/lib/injection";
import {
  lensView,
  pillPercent,
  scaleLabels,
  slimPercent,
  syringePercent,
  syringeX,
  SLIM_VIEW,
  SYRINGE_VIEW,
} from "@shared/lib/syringe-geometry";
import { AppText } from "@/components/ui";
import { makeStyles, useThemeColors } from "@/theme/theme";
import { fontSize } from "@/theme/tokens";
import { ART, artColors, useArtColors } from "./art-colors";

const V = SYRINGE_VIEW;
const TICK_LENGTH = { major: 12, mid: 8, minor: 5 } as const;
const STOPPER_W = 12;
/**
 * Seringa fina da receita (conceito 10, recorte SLIM_VIEW; o SLIM do web): cilindro a 60% da altura e mais
 * arredondado, flange mais curta, traços só na borda de cima (cinza) e o líquido na cor da água.
 */
const SLIM = { barrel: 0.6, flangeExtra: 20, thumb: 46, rx: 8 } as const;
const SLIM_TICK_LENGTH = { major: 13, mid: 8, minor: 5 } as const;
/** Largura do cilindro antes da primeira medição (px), como no web. */
const INITIAL_BARREL_PX = 200;
/** Largura estimada da pílula "Aspire até aqui" antes de medi-la. */
const PILL_ESTIMATE = 150;
/** Distância mínima entre o centro de um número da lupa e a borda (px). */
const LENS_EDGE = 14;
/** Desenho decorativo para o leitor de tela: o nome da figura já diz o valor. */
const HIDDEN = {
  accessibilityElementsHidden: true,
  importantForAccessibility: "no-hide-descendants",
  "aria-hidden": true,
} as const;

/** Janela horizontal da lupa (unidades do viewBox). */
type Clip = { x0: number; x1: number };
type RectProps = React.ComponentProps<typeof Rect>;

/**
 * Retângulo recortado na janela da lupa: o que fica fora nem é desenhado, para nenhuma forma do desenho
 * ampliado passar das bordas da tela (o recorte do SVG esconderia, mas a caixa ainda contaria).
 */
function ClipRect({ x, width, clip, ...rest }: Omit<RectProps, "x" | "width"> & { x: number; width: number; clip?: Clip }) {
  const from = clip ? Math.max(x, clip.x0) : x;
  const to = clip ? Math.min(x + width, clip.x1) : x + width;
  if (to <= from) return null;
  return <Rect {...rest} x={from} width={to - from} />;
}

/** Tampa laranja da calculadora. */
function Cap() {
  return (
    <>
      <Rect x={14} y={V.midY - 16} width={46} height={32} rx={5} fill={ART.cap} stroke={ART.capLine} />
      <G stroke={ART.capGrip} strokeOpacity={0.7} strokeWidth={1.2}>
        {[V.midY - 8, V.midY, V.midY + 8].map((y) => (
          <Line key={y} x1={26} x2={48} y1={y} y2={y} />
        ))}
      </G>
      <Rect x={60} y={V.midY - 5} width={12} height={10} fill={ART.cap} stroke={ART.capLine} />
    </>
  );
}

/** Agulha fina e canhão, no lugar da tampa (receita, conceito 10). */
function Needle() {
  const art = useArtColors();
  return (
    <>
      <Line x1={6} x2={56} y1={V.midY} y2={V.midY} stroke={art.artMuted} strokeWidth={2.4} strokeLinecap="round" />
      <Path
        d={`M54 ${V.midY - 7} L${V.barrelX} ${V.midY - 11} L${V.barrelX} ${V.midY + 11} L54 ${V.midY + 7} Z`}
        fill={art.artMid}
        stroke={art.artLine}
        strokeWidth={1.2}
        strokeLinejoin="round"
      />
    </>
  );
}

type BodyProps = { profile: SyringeProfile; units: number | null; tip: "cap" | "needle"; slim: boolean };

/** Traços da escala, sem números: os rótulos são texto de verdade, fora do desenho. Na seringa fina, só em cima. */
function Ticks({ profile, top, h, slim = false, clip }: { profile: SyringeProfile; top: number; h: number; slim?: boolean; clip?: Clip }) {
  const lengths = slim ? SLIM_TICK_LENGTH : TICK_LENGTH;
  return (
    <G stroke={slim ? ART.artMuted : ART.artInk}>
      {syringeTicks(profile).map((t) => {
        const x = syringeX(t.units, profile);
        if (clip && (x < clip.x0 || x > clip.x1)) return null;
        const len = lengths[t.kind];
        const width = t.kind === "major" ? 1.6 : slim ? 1.2 : 1;
        return (
          <G key={t.units}>
            <Line x1={x} x2={x} y1={top + 2} y2={top + 2 + len} strokeWidth={width} />
            {!slim && <Line x1={x} x2={x} y1={top + h - 2 - len} y2={top + h - 2} strokeWidth={width} />}
          </G>
        );
      })}
    </G>
  );
}

/**
 * A seringa inteira no viewBox 400×120 (geometria compartilhada com o web). A borda do êmbolo do lado
 * da agulha fica sobre o valor.
 */
function SyringeBody({ profile, units, tip, slim }: BodyProps) {
  const colors = useThemeColors();
  const art = useArtColors();
  const h = slim ? Math.round(profile.barrel * SLIM.barrel) : profile.barrel;
  const top = V.midY - h / 2;
  const stopperX = syringeX(units ?? 0, profile);
  const fillW = stopperX - V.barrelX;
  const flangeH = h + (slim ? SLIM.flangeExtra : 32);
  const rodX = stopperX + STOPPER_W;
  const rodEnd = slim ? SLIM_VIEW.rodEnd : V.rodEnd;
  const thumbH = slim ? SLIM.thumb : 48;
  const rx = slim ? SLIM.rx : 4;
  const edge = slim ? art.artLine : art.artMuted;
  return (
    <>
      {tip === "needle" ? <Needle /> : <Cap />}
      <Rect x={rodX} y={V.midY - 6} width={Math.max(0, rodEnd - rodX)} height={12} rx={2} fill={art.artSoft} stroke={art.artLine} />
      <Rect
        x={rodEnd - 12}
        y={V.midY - thumbH / 2}
        width={12}
        height={thumbH}
        rx={slim ? 6 : 3}
        fill={slim ? art.artMid : art.artFaint}
        stroke={edge}
      />
      <Rect
        x={V.barrelX}
        y={top}
        width={V.barrelW}
        height={h}
        rx={rx}
        fill={art.artPaper}
        stroke={edge}
        strokeWidth={2}
        {...{ "data-testid": "syringe-barrel" }}
      />
      {fillW > 0 && <Rect x={V.barrelX} y={top + 2} width={fillW} height={h - 4} rx={slim ? rx - 2 : 0} fill={art.liquid} />}
      <Rect x={stopperX} y={top + 4} width={STOPPER_W} height={h - 8} rx={slim ? 3 : 2} fill={art.artInk} />
      {units !== null && (
        <Line x1={stopperX} x2={stopperX} y1={top - 6} y2={tip === "needle" ? V.height : top + h + 6} stroke={colors.fill} strokeWidth={2} />
      )}
      <Ticks profile={profile} top={top} h={h} slim={slim} />
      <Rect x={V.flangeX} y={V.midY - flangeH / 2} width={12} height={flangeH} rx={slim ? 6 : 3} fill={art.artMid} stroke={edge} strokeWidth={1.5} />
    </>
  );
}

/**
 * Rótulo centrado num ponto x (px): âncora de largura zero, o texto transborda igual para os dois lados.
 * Sem numberOfLines: no react-native-web ele vira max-width: 100% (0 px aqui) e esconderia o número.
 */
function Anchored({ left, children }: { left: number; children: React.ReactNode }) {
  const styles = useStyles();
  return <View style={[styles.anchor, { left }]}>{children}</View>;
}

type FigureProps = {
  profile: SyringeProfile;
  units: number | null;
  /** cap: tampa laranja (calculadora); needle: agulha fina (receita, conceito 10). */
  tip?: "cap" | "needle";
  /** Rótulo "0" no início da escala (receita). */
  showZero?: boolean;
  /** Seringa fina da receita: recorte SLIM_VIEW, rótulos e pílula maiores (os do .inj-recipe-syringe do web). */
  slim?: boolean;
};

/**
 * Seringa calibrada (SERINGA-03): escala em texto de 12 px acima do cilindro (densidade conforme a largura),
 * marcador "Aspire até aqui" dentro da figura e o nome acessível com o valor a aspirar.
 */
export function SyringeFigure({ profile, units, tip = "cap", showZero = false, slim = false }: FigureProps) {
  const styles = useStyles();
  const colors = useThemeColors();
  const [width, setWidth] = useState(0);
  const [pillWidth, setPillWidth] = useState(PILL_ESTIMATE);
  const viewW = slim ? SLIM_VIEW.width : V.width;
  const percentOf = slim ? slimPercent : syringePercent;
  const barrelPx = width > 0 ? (width * V.barrelW) / viewW : INITIAL_BARREL_PX;
  const labels = scaleLabels(profile, barrelPx, percentOf);
  const scale = showZero ? [{ units: 0, percent: percentOf(0, profile) }, ...labels] : labels;
  const label =
    units !== null
      ? `Seringa de ${profile.title}: aspire até ${units} UI, ${fmtMl(volumeMl(units))}`
      : `Seringa de ${profile.title} vazia`;
  const center = units !== null ? (width * pillPercent(percentOf(units, profile))) / 100 : 0;
  const pillLeft = Math.min(Math.max(0, center - pillWidth / 2), Math.max(0, width - pillWidth));
  const viewBox = slim ? `${SLIM_VIEW.x} ${SLIM_VIEW.y} ${SLIM_VIEW.width} ${SLIM_VIEW.height}` : `0 0 ${V.width} ${V.height}`;
  return (
    <View
      accessibilityRole="image"
      accessibilityLabel={label}
      style={styles.figure}
      onLayout={(event: LayoutChangeEvent) => setWidth(event.nativeEvent.layout.width)}
    >
      <View style={[styles.scale, slim && styles.scaleSlim]} testID="syringe-scale" {...HIDDEN}>
        {width > 0 &&
          scale.map((l) => {
            const isCurrent = l.units === units;
            return (
              <Anchored key={l.units} left={(width * l.percent) / 100}>
                <AppText
                  size={slim && isCurrent ? fontSize.lg : fontSize.sm}
                  color={isCurrent ? colors.text : colors.muted}
                  lineHeight={slim ? 22 : 18}
                  style={styles.tabular}
                >
                  {l.units}
                </AppText>
              </Anchored>
            );
          })}
      </View>
      <View style={[styles.drawing, slim && styles.drawingSlim]} {...HIDDEN}>
        <Svg viewBox={viewBox} width="100%" height="100%">
          <SyringeBody profile={profile} units={units} tip={tip} slim={slim} />
        </Svg>
      </View>
      {units !== null && width > 0 && (
        <View style={[styles.markerRow, slim && styles.markerRowSlim]} {...HIDDEN}>
          <View
            testID="syringe-marker"
            style={[styles.pill, slim && styles.pillSlim, { left: pillLeft }]}
            onLayout={(event: LayoutChangeEvent) => setPillWidth(event.nativeEvent.layout.width)}
          >
            <AppText size={slim ? fontSize.md : fontSize.base} color={colors.white} numberOfLines={1} lineHeight={slim ? 20 : 18}>
              Aspire até aqui · {units} UI
            </AppText>
          </View>
        </View>
      )}
    </View>
  );
}

/**
 * Lupa da seringa de 100 UI: um recorte ampliado (viewBox de lensView) com os traços em volta do valor e os
 * números da escala por cima, na base. Decorativa: o valor já está no nome da figura.
 */
export function SyringeLens({ profile, units }: { profile: SyringeProfile; units: number }) {
  const styles = useStyles();
  const colors = useThemeColors();
  const art = useArtColors();
  const [width, setWidth] = useState(0);
  const view = lensView(units, profile);
  const clip = { x0: view.x, x1: view.x + view.width };
  const top = V.midY - profile.barrel / 2;
  const x = syringeX(units, profile);
  return (
    <View testID="syringe-lens" style={styles.lens} onLayout={(event: LayoutChangeEvent) => setWidth(event.nativeEvent.layout.width)} {...HIDDEN}>
      <Svg viewBox={`${view.x} ${view.y} ${view.width} ${view.height}`} width="100%" height="100%" preserveAspectRatio="xMidYMid slice">
        <ClipRect clip={clip} x={V.barrelX} y={top} width={V.barrelW} height={profile.barrel} fill={art.artPaper} />
        <ClipRect clip={clip} x={V.barrelX} y={top + 2} width={x - V.barrelX} height={profile.barrel - 4} fill={art.liquid} />
        <ClipRect clip={clip} x={x} y={top + 4} width={STOPPER_W} height={profile.barrel - 8} fill={art.artInk} />
        <Ticks profile={profile} top={top} h={profile.barrel} clip={clip} />
        <Line x1={x} x2={x} y1={view.y} y2={view.y + view.height} stroke={colors.fill} strokeWidth={0.8} />
      </Svg>
      {width > 0 &&
        view.labels.map((l) => (
          <View key={l.units} style={[styles.lensLabel, { left: Math.min(Math.max(LENS_EDGE, (width * l.percent) / 100), width - LENS_EDGE) }]}>
            <View style={styles.lensNumber}>
              <AppText size={fontSize.sm} color={l.units === units ? ART.artInk : colors.plateInk2} lineHeight={18} style={styles.tabular}>
                {l.units}
              </AppText>
            </View>
          </View>
        ))}
    </View>
  );
}

/** O desenho é igual nos dois temas (art-colors); números e legendas usam a tinta do tema. */
const useStyles = makeStyles((colors, scheme) => ({
  figure: { width: "100%", gap: 2 },
  scale: { height: 18, width: "100%" },
  scaleSlim: { height: 22 },
  anchor: { position: "absolute", top: 0, width: 0, alignItems: "center" },
  tabular: { fontVariant: ["tabular-nums"] },
  drawing: { width: "100%", aspectRatio: V.width / V.height },
  drawingSlim: { aspectRatio: SLIM_VIEW.width / SLIM_VIEW.height },
  markerRow: { height: 28, width: "100%" },
  markerRowSlim: { height: 30 },
  pill: {
    position: "absolute",
    top: 2,
    paddingVertical: 3,
    paddingHorizontal: 10,
    borderRadius: 8,
    backgroundColor: colors.fill,
  },
  pillSlim: { paddingVertical: 4, paddingHorizontal: 12 },
  lens: {
    alignSelf: "center",
    width: "100%",
    maxWidth: 260,
    aspectRatio: 10 / 3,
    marginTop: 6,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: artColors(scheme).artPaper,
    overflow: "hidden",
  },
  lensLabel: { position: "absolute", bottom: 4, width: 0, alignItems: "center" },
  lensNumber: { paddingHorizontal: 4, borderRadius: 6, backgroundColor: `${artColors(scheme).artPaper}e0` },
}));
