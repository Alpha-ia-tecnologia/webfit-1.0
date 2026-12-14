import { useRef, useState } from "react";
import { Platform, Pressable, useWindowDimensions, View } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Svg, { Circle, Path } from "react-native-svg";
import { FIGURE_VIEWBOX, OUTLINE } from "@shared/components/injecao/bodyViews";
import { sparklinePath } from "@shared/lib/charts";
import { latestWeight, stepWeight } from "@shared/lib/diary-day";
import { localDate, uid } from "@shared/lib/domain";
import { withTape, type TapeKey } from "@shared/lib/evolution-stage";
import { bodyMeasures, measureRuler, type MeasureSeries } from "@shared/lib/measures";
import { tapeEdges, TAPE_PX_PER_CM, tapeWidth } from "@shared/lib/tape";
import { AppText, Button, Sheet } from "@/components/ui";
import { adjustable } from "@/components/ui/adjustable";
import { Phosphor } from "@/components/ui/icons";
import { fmtOneDecimal as cm } from "@/lib/format";
import { selectionHaptic, successHaptic } from "@/lib/haptics";
import { useApp } from "@/state/app-context";
import { makeStyles, useThemeColors } from "@/theme/theme";
import { fontSize } from "@/theme/tokens";

const TAPES: { key: TapeKey; name: string }[] = [
  { key: "waist", name: "Cintura" },
  { key: "hip", name: "Quadril" },
];
const FIGURE_HEIGHT = 380;
const FIGURE_WIDTH = (FIGURE_HEIGHT * 100) / 224;
/** Recuo das folhas dos dois lados. */
const SHEET_PADDING = 40;
/** Sobra nas bordas para a ponta da fita continuar ao alcance do dedo. */
const GRIP_ROOM = 44;
const GRIP = 44;
const GRIP_DOT = 22;
const LINE = 3;
/** Quanto a última medida (pontilhada) fica abaixo da nova. */
const WAS_DROP = 8;
const LABEL_BOX = 120;
const SPARK = { width: 64, height: 24 };
/** Folga do desenho para o ponto da ponta não ser cortado. */
const SPARK_ROOM = 3;
const STEP_CM = 0.1;

function Spark({ series }: { series: MeasureSeries }) {
  const styles = useStyles();
  const colors = useThemeColors();
  const spark = sparklinePath(
    series.points.map((p) => p.value),
    SPARK.width,
    SPARK.height,
  );
  if (!spark) return null;
  return (
    <View accessibilityRole="image" accessibilityLabel={series.aria ?? undefined} testID="measure-sparkline" style={styles.spark}>
      <Svg
        width={SPARK.width + SPARK_ROOM * 2}
        height={SPARK.height + SPARK_ROOM * 2}
        viewBox={`${-SPARK_ROOM} ${-SPARK_ROOM} ${SPARK.width + SPARK_ROOM * 2} ${SPARK.height + SPARK_ROOM * 2}`}
      >
        <Path d={spark.d} fill="none" stroke={colors.inkOff} strokeWidth={1.6} strokeLinejoin="round" />
        <Circle cx={spark.last.x} cy={spark.last.y} r={2.5} fill={colors.text} />
      </Svg>
    </View>
  );
}

/** Uma fita em volta do corpo: puxar a ponta muda o número; a pontilhada é a última medida. */
function Tape({
  tape,
  series,
  value,
  width,
  onChange,
}: {
  tape: (typeof TAPES)[number];
  series: MeasureSeries;
  value: number | null;
  width: number;
  onChange: (value: number) => void;
}) {
  const styles = useStyles();
  const colors = useThemeColors();
  const last = series.points.at(-1)?.value ?? null;
  const ruler = measureRuler(tape.key, last);
  const shown = value ?? ruler.initial;
  const from = useRef(shown);
  const put = (next: number) => {
    const rounded = Math.round(Math.min(ruler.max, Math.max(ruler.min, next)) * 10) / 10;
    if (rounded === value) return;
    selectionHaptic();
    onChange(rounded);
  };
  const pull = Gesture.Pan()
    .runOnJS(true)
    .minDistance(1)
    .onBegin(() => {
      from.current = shown;
    })
    .onUpdate((e) => put(from.current + e.translationX / TAPE_PX_PER_CM));
  const edges = tapeEdges(tape.key, FIGURE_HEIGHT);
  const at = Math.min(width - GRIP_ROOM, tapeWidth(edges.width, shown - ruler.initial));
  const isNew = value !== null;
  const hasValue = isNew || last !== null;
  return (
    <>
      <View pointerEvents="none" style={[styles.was, { top: edges.y + WAS_DROP - 1, left: (width - edges.width) / 2 }]}>
        <Svg width={edges.width} height={2}>
          <Path d={`M1 1H${edges.width}`} stroke={colors.inkOff} strokeWidth={2} strokeLinecap="round" strokeDasharray="0.01 4" />
        </Svg>
      </View>
      <View
        pointerEvents="none"
        style={[styles.line, { top: edges.y - LINE / 2, left: (width - at) / 2, width: at, backgroundColor: isNew ? colors.text : colors.inkOff }]}
      />
      <View pointerEvents="none" style={[styles.label, tape.key === "waist" ? styles.labelLeft : styles.labelRight, { top: edges.y - LABEL_BOX / 2 }]}>
        <AppText size={fontSize.md} color={colors.muted} lineHeight={fontSize.md * 1.2}>
          {tape.name}
        </AppText>
        <AppText size={fontSize["3xl"]} color={hasValue ? colors.text : colors.inkOff} lineHeight={fontSize["3xl"] * 1.2} style={styles.tabular} testID={`tape-${tape.key}`}>
          {hasValue ? cm(shown) : "—"}
        </AppText>
        <Spark series={series} />
      </View>
      <GestureDetector gesture={pull}>
        <View
          collapsable={false}
          {...adjustable({
            label: tape.name,
            min: ruler.min,
            max: ruler.max,
            now: shown,
            text: isNew ? `${cm(shown)} centímetros` : last === null ? "sem medida" : `${cm(shown)} centímetros, última medida`,
            onStep: (steps) => put(Number.isFinite(steps) ? shown + steps * STEP_CM : steps > 0 ? ruler.max : ruler.min),
          })}
          style={[styles.grip, { top: edges.y - GRIP / 2, left: (width + at) / 2 - GRIP / 2 }]}
        >
          <View style={styles.gripDot} />
        </View>
      </GestureDetector>
    </>
  );
}

/**
 * Medidas na silhueta (EVOL-10, TapeSheet do web): cada fita é puxada com o dedo. Só o que a pessoa mexeu é salvo, no
 * dia de hoje; sem pesagem hoje, a folha mostra o peso que vai junto, para conferir. Nunca aparece em perfil calmo nem
 * com os números ocultos (quem chama decide).
 */
export function TapeSheet({ onClose, onMore }: { onClose: () => void; onMore: () => void }) {
  const styles = useStyles();
  const colors = useThemeColors();
  const { state, commit } = useApp();
  const today = localDate();
  const body = bodyMeasures(state.measurements);
  const [width, setWidth] = useState(useWindowDimensions().width - SHEET_PADDING);
  const [tape, setTape] = useState<Partial<Record<TapeKey, number>>>({});
  const [weight, setWeight] = useState(latestWeight(state) ?? state.profile!.weight);
  const [isBusy, setBusy] = useState(false);
  // O iOS só abre outra folha depois que esta terminou de sair.
  const [isLeaving, setLeaving] = useState(false);
  const isWeighed = state.measurements.some((m) => m.date === today);
  const isTouched = Object.keys(tape).length > 0;
  const save = async () => {
    const before = { measurements: state.measurements, profile: state.profile, goalHistory: state.goalHistory };
    setBusy(true);
    const saved = await commit((s) => withTape(s, { ...tape, weight }, { id: uid(), today }), "Medidas salvas.", {
      label: "Desfazer",
      onAction: () => void commit((s) => ({ ...s, ...before })),
    });
    setBusy(false);
    if (!saved) return;
    successHaptic();
    onClose();
  };
  return (
    <Sheet
      visible={!isLeaving}
      title="Medidas"
      onClose={onClose}
      onDismiss={() => isLeaving && onMore()}
      footer={
        <View style={styles.foot}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Outra data, gordura e método"
            onPress={() => (Platform.OS === "ios" ? setLeaving(true) : onMore())}
            style={({ pressed }) => [styles.square, pressed && styles.pressed]}
          >
            <Phosphor name="calendarBlank" size={26} color={colors.text} />
          </Pressable>
          <Button label={isBusy ? "Salvando…" : "Salvar"} disabled={!isTouched} busy={isBusy} onPress={() => void save()} style={styles.save} />
        </View>
      }
    >
      <View
        role="group"
        accessibilityLabel={body.silhouetteAria}
        testID="tape-body"
        onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
        style={styles.body}
      >
        <View pointerEvents="none" style={styles.figure}>
          <Svg viewBox={FIGURE_VIEWBOX} width={FIGURE_WIDTH} height={FIGURE_HEIGHT}>
            {OUTLINE.map((shape, i) => (shape.type === "path" ? <Path key={i} d={shape.d} fill={colors.surface2} stroke={colors.inkOff} strokeWidth={0.6} /> : null))}
          </Svg>
        </View>
        {TAPES.map((item) => (
          <Tape
            key={item.key}
            tape={item}
            series={body[item.key]}
            value={tape[item.key] ?? null}
            width={width}
            onChange={(value) => setTape((current) => ({ ...current, [item.key]: value }))}
          />
        ))}
      </View>
      {body.chips.length > 0 && (
        <View role="list" style={styles.facts}>
          {body.chips.map((chip) => (
            <View key={chip.text} role="listitem" accessibilityLabel={chip.aria}>
              <AppText size={fontSize.md} color={colors.muted}>
                {chip.text}
              </AppText>
            </View>
          ))}
        </View>
      )}
      {isTouched && !isWeighed && (
        <View role="group" accessibilityLabel="Peso de hoje" style={styles.weight}>
          <Phosphor name="scales" size={24} color={colors.text} style={styles.weightIcon} />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Diminuir 0,1 kg"
            onPress={() => setWeight(stepWeight(weight, -0.1))}
            style={({ pressed }) => [styles.square, pressed && styles.pressed]}
          >
            <Phosphor name="minus" size={22} color={colors.text} />
          </Pressable>
          <AppText size={fontSize.xl} align="center" accessibilityLiveRegion="polite" style={[styles.tabular, styles.kg]}>
            {cm(weight)} kg
          </AppText>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Aumentar 0,1 kg"
            onPress={() => setWeight(stepWeight(weight, 0.1))}
            style={({ pressed }) => [styles.square, pressed && styles.pressed]}
          >
            <Phosphor name="plus" size={22} color={colors.text} />
          </Pressable>
        </View>
      )}
    </Sheet>
  );
}

const useStyles = makeStyles((colors) => ({
  body: { height: FIGURE_HEIGHT, overflow: "hidden" },
  figure: { alignItems: "center" },
  was: { position: "absolute" },
  line: { position: "absolute", height: LINE, borderRadius: 2 },
  label: { position: "absolute", height: LABEL_BOX, justifyContent: "center" },
  labelLeft: { left: 0, alignItems: "flex-start" },
  labelRight: { right: 0, alignItems: "flex-end" },
  spark: { marginTop: 4 - SPARK_ROOM, marginHorizontal: -SPARK_ROOM },
  grip: { position: "absolute", width: GRIP, height: GRIP, alignItems: "center", justifyContent: "center" },
  gripDot: {
    width: GRIP_DOT,
    height: GRIP_DOT,
    borderRadius: GRIP_DOT / 2,
    backgroundColor: colors.text,
    boxShadow: `0px 0px 0px 4px ${colors.surface}`,
  },
  facts: { flexDirection: "row", flexWrap: "wrap", justifyContent: "center", columnGap: 18, rowGap: 4 },
  weight: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingVertical: 2,
    paddingLeft: 14,
    paddingRight: 4,
    borderRadius: 14,
    backgroundColor: colors.surface2,
  },
  weightIcon: { marginRight: "auto" },
  kg: { minWidth: 86 },
  square: { width: 48, height: 48, borderRadius: 14, alignItems: "center", justifyContent: "center" },
  pressed: { opacity: 0.6 },
  foot: { flexDirection: "row", alignItems: "center", gap: 10 },
  save: { flex: 1 },
  tabular: { fontVariant: ["tabular-nums"] },
}));
