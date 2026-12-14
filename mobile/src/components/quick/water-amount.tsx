import { useEffect, useState } from "react";
import { Pressable, TextInput, useWindowDimensions, View } from "react-native";
import Animated, { Easing, useAnimatedProps, useSharedValue, withTiming } from "react-native-reanimated";
import Svg, { ClipPath, Defs, Ellipse, G, Path, Rect } from "react-native-svg";
import { fmtNumber } from "@shared/lib/format";
import { glassLevel } from "@shared/lib/water-entry";
import { srOnly, webAttrs } from "@/components/refeicao/web-a11y";
import { AppText } from "@/components/ui";
import { Phosphor } from "@/components/ui/icons";
import { makeStyles, useThemeColors } from "@/theme/theme";
import { fontFamily, fontSize, mixColors, textSize } from "@/theme/tokens";
import { usePour } from "./use-pour";

const WATER_STEP_ML = 50;
const WATER_MIN_ML = 50;
const WATER_MAX_ML = 5000;
const WATER_PRESETS = [150, 200, 250, 300, 500, 750] as const;
/** Abaixo desta largura o número e os botões descem um degrau (o @media 359px do web). */
const NARROW_BELOW = 360;

/** O vidro por fora e a parte de dentro, onde entra a água (o mesmo desenho do web, 170 × 224). */
const GLASS_W = 170;
const GLASS_H = 224;
const GLASS_OUTER = "M6 2h158l-15 206a14 14 0 0 1-14 13H35a14 14 0 0 1-14-13Z";
const GLASS_INNER = "M18 8h134l-13 195a10 10 0 0 1-10 9H41a10 10 0 0 1-10-9Z";
const GLASS_CLIP = "wf-water-glass";
/** Superfície da água com o copo cheio e o quanto ela desce até o copo vazio. */
const WATER_TOP = 22;
const WATER_DEPTH = 190;
const FILL_MS = 350;
const FILL_EASE = Easing.bezier(0.16, 1, 0.3, 1);

const AnimatedRect = Animated.createAnimatedComponent(Rect);
const AnimatedEllipse = Animated.createAnimatedComponent(Ellipse);

const between = (min: number, value: number, max: number) => Math.min(max, Math.max(min, value));

/** O copo da folha: enche na proporção do volume escolhido (750 ml = cheio). */
function Glass({ ml, width }: { ml: number; width: number }) {
  const colors = useThemeColors();
  const target = WATER_TOP + (1 - glassLevel(ml)) * WATER_DEPTH;
  const top = useSharedValue(target);
  useEffect(() => {
    top.value = withTiming(target, { duration: FILL_MS, easing: FILL_EASE });
  }, [top, target]);
  const water = useAnimatedProps(() => ({ y: top.value }));
  const surface = useAnimatedProps(() => ({ cy: top.value }));
  return (
    <View aria-hidden importantForAccessibility="no-hide-descendants" accessibilityElementsHidden testID="water-glass">
      <Svg width={width} height={(width * GLASS_H) / GLASS_W} viewBox={`0 0 ${GLASS_W} ${GLASS_H}`}>
        <Defs>
          <ClipPath id={GLASS_CLIP}>
            <Path d={GLASS_INNER} />
          </ClipPath>
        </Defs>
        <Path d={GLASS_OUTER} fill={colors.glassRim} />
        <G clipPath={`url(#${GLASS_CLIP})`}>
          <Rect width={GLASS_W} height={GLASS_H} fill={colors.glass} />
          <AnimatedRect animatedProps={water} width={GLASS_W} height={GLASS_H} fill={colors.waterDeep} />
          <AnimatedEllipse animatedProps={surface} cx={85} rx={66} ry={5} fill={mixColors(colors.waterDeep, colors.plate, 0.64)} />
        </G>
      </Svg>
    </View>
  );
}

function StepButton({ icon, label, disabled, onPress }: { icon: "minus" | "plus"; label: string; disabled: boolean; onPress: () => void }) {
  const styles = useStyles();
  const colors = useThemeColors();
  const isNarrow = useWindowDimensions().width < NARROW_BELOW;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [styles.step, isNarrow && styles.stepNarrow, pressed && !disabled && styles.stepPressed, disabled && styles.disabled]}
    >
      <Phosphor name={icon} size={28} color={colors.text} />
    </Pressable>
  );
}

/**
 * Quanto a pessoa bebeu (WaterAmount do web): o copo que enche, o número grande (digitável, com ±50 ml), "Segure e
 * encha" e os tamanhos comuns em um toque. O leitor de tela também ouve como fica o total do dia.
 */
export function WaterAmount({
  value,
  preview,
  onChange,
}: {
  value: string;
  preview: string | null;
  onChange: (value: string) => void;
}) {
  const styles = useStyles();
  const colors = useThemeColors();
  const { width } = useWindowDimensions();
  const isNarrow = width < NARROW_BELOW;
  const [isTyping, setTyping] = useState(false);
  const current = Number(value) || 0;
  const pour = usePour((ml) => onChange(String(ml)));
  const step = (delta: number) => onChange(String(between(WATER_MIN_ML, current + delta, WATER_MAX_ML)));
  return (
    <View style={styles.editor}>
      <View style={[styles.pour, { gap: between(12, width * 0.05, 22) }]}>
        <Glass ml={current} width={Math.round(between(76, width * 0.29, 112))} />
        <View style={styles.side}>
          <View style={styles.row}>
            <StepButton
              icon="minus"
              label={`Diminuir ${WATER_STEP_ML} ml`}
              disabled={current <= WATER_MIN_ML}
              onPress={() => step(-WATER_STEP_ML)}
            />
            <View style={styles.number}>
              <TextInput
                value={value}
                onChangeText={(text) => onChange(text.replace(/\D/g, ""))}
                onFocus={() => setTyping(true)}
                onBlur={() => setTyping(false)}
                keyboardType="number-pad"
                accessibilityLabel="Volume (ml)"
                maxLength={4}
                maxFontSizeMultiplier={1.15}
                selectTextOnFocus
                style={[styles.input, isNarrow && styles.inputNarrow, isTyping && styles.inputOn]}
              />
              <AppText size={fontSize.lg} lineHeight={20} color={colors.muted} aria-hidden importantForAccessibility="no">
                ml
              </AppText>
            </View>
            <StepButton
              icon="plus"
              label={`Aumentar ${WATER_STEP_ML} ml`}
              disabled={current >= WATER_MAX_ML}
              onPress={() => step(WATER_STEP_ML)}
            />
          </View>
          <Pressable
            accessibilityRole="button"
            onPressIn={pour.start}
            onPressOut={pour.stop}
            style={[styles.hold, pour.isPouring && styles.holdOn]}
          >
            <AppText size={fontSize.lg} color={pour.isPouring ? colors.plateInk : colors.text} numberOfLines={1}>
              {pour.isPouring ? "Solte para parar" : "Segure e encha"}
            </AppText>
          </Pressable>
        </View>
      </View>
      <View style={styles.presets} role="group" aria-label="Volumes comuns">
        {WATER_PRESETS.map((ml) => {
          const isOn = current === ml;
          return (
            <Pressable
              key={ml}
              accessibilityRole="button"
              accessibilityLabel={`${fmtNumber(ml)} ml`}
              accessibilityState={{ selected: isOn }}
              {...webAttrs({ "aria-pressed": isOn })}
              onPress={() => onChange(String(ml))}
              style={({ pressed }) => [styles.preset, isOn && styles.presetOn, pressed && styles.presetPressed]}
            >
              <AppText size={fontSize.lg} numberOfLines={1} maxFontSizeMultiplier={1.2}>
                {fmtNumber(ml)}
              </AppText>
            </Pressable>
          );
        })}
      </View>
      {/* Enquanto o copo enche, o leitor de tela espera: fala só o total final. */}
      <AppText style={srOnly} accessibilityLiveRegion={pour.isPouring ? "none" : "polite"} testID="water-preview">
        {preview ?? ""}
      </AppText>
    </View>
  );
}

const useStyles = makeStyles((colors, scheme) => ({
  editor: { gap: 20 },
  pour: { flexDirection: "row", alignItems: "center" },
  side: { flex: 1, minWidth: 0, gap: 14 },
  row: { flexDirection: "row", alignItems: "center" },
  step: { width: 44, height: 48, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  stepNarrow: { width: 40 },
  stepPressed: { transform: [{ scale: 0.9 }], backgroundColor: colors.waterWash },
  disabled: { opacity: 0.4 },
  number: { flex: 1, minWidth: 0, alignItems: "center" },
  input: {
    width: "100%",
    paddingVertical: 0,
    paddingHorizontal: 0,
    borderRadius: 12,
    // O fundo já nasce pintado: no Android, pintá-lo só ao digitar trocaria o padding pelo do sistema (ver TextField).
    backgroundColor: colors.surface,
    textAlign: "center",
    color: colors.text,
    fontFamily: fontFamily(400, true, scheme),
    fontSize: textSize(fontSize.hero, scheme),
    letterSpacing: -1,
    fontVariant: ["lining-nums"],
    includeFontPadding: false,
  },
  inputNarrow: { fontSize: textSize(fontSize["6xl"], scheme) },
  inputOn: { backgroundColor: colors.waterWash },
  hold: {
    minHeight: 50,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 8,
    borderRadius: 12,
    backgroundColor: colors.waterWash,
  },
  holdOn: { backgroundColor: colors.waterDeep },
  /** Seis volumes numa linha só; o escolhido leva o traço azul embaixo. */
  presets: { flexDirection: "row", marginHorizontal: -6 },
  preset: {
    flex: 1,
    minWidth: 0,
    minHeight: 46,
    alignItems: "center",
    justifyContent: "center",
    borderBottomWidth: 3,
    borderBottomColor: "transparent",
  },
  presetOn: { borderBottomColor: colors.waterDeep },
  presetPressed: { backgroundColor: colors.waterWash },
}));
