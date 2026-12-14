import { ChevronDown, Minus, Plus, type AppIcon } from "@/components/ui/icons";
import { useEffect, useRef, useState, type ReactNode, type Ref } from "react";
import { Pressable, TextInput, View } from "react-native";
import Svg, { Rect } from "react-native-svg";
import {
  CONCENTRATION_MAX,
  CONCENTRATION_MIN,
  CONCENTRATION_QUICK,
  CONCENTRATION_STEP,
  MEDICATIONS,
  fmtConcentration,
  fmtMg,
  fmtNumber2,
  parseDoseMg,
  type DoseRuler as Ruler,
  type MedicationKey,
} from "@shared/lib/injection";
import { webAttrs } from "@/components/refeicao/web-a11y";
import { AppText, Card } from "@/components/ui";
import { focusNode } from "@/lib/focus";
import { makeStyles, useThemeColors } from "@/theme/theme";
import { fontFamily, fontSize, radius, textSize } from "@/theme/tokens";
import { DoseRuler } from "./dose-ruler";

const STEP_LABEL = CONCENTRATION_STEP.toLocaleString("pt-BR");
const fmtConcentrationValue = (value: number) => value.toLocaleString("pt-BR", { maximumFractionDigits: 2 });
const PEN_HEIGHT = 88;

type Props = {
  isPen: boolean;
  medKey: MedicationKey;
  medLabel: (key: MedicationKey) => string;
  onMedication: (key: MedicationKey) => void;
  concentration: number;
  onConcentration: (value: number) => void;
  isFrascoOpen: boolean;
  onFrascoToggle: () => void;
  frascoToggleRef: Ref<View>;
  doseValue: number | null;
  /** Atalho ligado: no frasco, a UI atual é a marca mais próxima dele (presetMatches); na caneta, a dose. */
  isPresetOn: (mg: number) => boolean;
  /** "50 UI é a marca mais próxima de 2,52 mg na seringa (2,50 mg)." (nearestMarkText) ou null. */
  nearestMark: string | null;
  onDose: (mg: number) => void;
  onInvalidDose: () => void;
  /** ±0,05 mg (só no frasco; null esconde os botões). */
  onStep: ((direction: 1 | -1) => void) | null;
  canStep: boolean;
  /** "Diminuir 0,05 mg": falso na menor marca da seringa (1 UI); sem ela, vale canStep. */
  canDecrease?: boolean;
  overflowText: string | null;
  ruler: Ruler | null;
  aboveText: string;
  /** Nota neutra da concentração personalizada (sem régua da bula). */
  customNote: string | null;
  doseButtonRef: Ref<View>;
  /** "Ler rótulo por foto" (INJECAO-X2) no editor do frasco, logo após "Confira no rótulo (mg/ml)". */
  labelAction?: ReactNode;
};

/** Chip com estado ligado anunciado (aria-pressed) e 44 px reais de toque. */
export function PressChip({ label, accessibilityLabel, isOn, onPress }: { label: string; accessibilityLabel?: string; isOn: boolean; onPress: () => void }) {
  const styles = useStyles();
  const colors = useThemeColors();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ selected: isOn }}
      {...webAttrs({ "aria-pressed": isOn })}
      onPress={onPress}
      style={({ pressed }) => [styles.chip, isOn && styles.chipOn, pressed && styles.pressed]}
    >
      <AppText size={fontSize.md} color={isOn ? colors.white : colors.text}>
        {label}
      </AppText>
    </Pressable>
  );
}

function RoundButton({ icon: Icon, label, disabled, onPress }: { icon: AppIcon; label: string; disabled: boolean; onPress: () => void }) {
  const styles = useStyles();
  const colors = useThemeColors();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [styles.round, pressed && styles.pressed, disabled && styles.disabled]}
    >
      <Icon size={18} color={colors.text} />
    </Pressable>
  );
}

/**
 * Valor da dose em mg: um botão grande que vira campo de digitação. Enter ou sair do campo aplica,
 * Esc cancela; o foco volta ao botão. Enter nunca abre a confirmação nem registra.
 */
function DoseValue({
  value,
  onApply,
  onInvalid,
  buttonRef,
  onPen,
}: {
  value: number | null;
  onApply: (mg: number) => void;
  onInvalid: () => void;
  buttonRef: Ref<View>;
  onPen: boolean;
}) {
  const styles = useStyles();
  const colors = useThemeColors();
  const [isTyping, setTyping] = useState(false);
  const [text, setText] = useState("");
  const [shouldRefocus, setRefocus] = useState(false);
  const isDone = useRef(false);
  const input = useRef<TextInput>(null);
  const button = useRef<View | null>(null);
  useEffect(() => {
    if (isTyping) input.current?.focus();
  }, [isTyping]);
  useEffect(() => {
    if (!shouldRefocus) return;
    setRefocus(false);
    focusNode(button.current);
  }, [shouldRefocus]);
  const finish = (apply: boolean) => {
    if (isDone.current) return;
    isDone.current = true;
    setTyping(false);
    setRefocus(true);
    const typed = text.trim();
    if (!apply || !typed) return;
    const mg = parseDoseMg(typed);
    if (mg === null) onInvalid();
    else onApply(mg);
  };
  if (isTyping)
    return (
      <TextInput
        ref={input}
        value={text}
        onChangeText={setText}
        inputMode="decimal"
        keyboardType="decimal-pad"
        accessibilityLabel="Dose prescrita em mg"
        placeholder="Ex.: 2,5"
        placeholderTextColor={colors.muted}
        returnKeyType="done"
        onSubmitEditing={() => finish(true)}
        onBlur={() => finish(true)}
        onKeyPress={(event) => {
          if (event.nativeEvent.key === "Escape") finish(false);
        }}
        style={[styles.input, onPen && styles.inputOnPen]}
      />
    );
  return (
    <Pressable
      ref={(node: View | null) => {
        button.current = node;
        if (typeof buttonRef === "function") buttonRef(node);
        else if (buttonRef) (buttonRef as { current: View | null }).current = node;
      }}
      accessibilityRole="button"
      accessibilityLabel={value === null ? "Digitar a dose prescrita" : `Dose prescrita: ${fmtMg(value)}. Digitar outra dose`}
      onPress={() => {
        isDone.current = false;
        setText("");
        setTyping(true);
      }}
      style={({ pressed }) => [styles.value, pressed && styles.valuePressed]}
    >
      <AppText heading size={fontSize.hero} lineHeight={fontSize.hero} testID="injection-dose" style={styles.tabular}>
        {value === null ? "—" : fmtNumber2(value)}
      </AppText>
      <AppText size={fontSize.base} color={colors.muted}>
        mg
      </AppText>
    </Pressable>
  );
}

/** Caneta desenhada com a janela da dose; o valor (texto de verdade) fica sobre a janela. */
function PenWindow({ children }: { children: React.ReactNode }) {
  const styles = useStyles();
  const colors = useThemeColors();
  return (
    <View style={styles.pen}>
      <Svg
        viewBox="0 0 320 64"
        width="100%"
        height={64}
        preserveAspectRatio="none"
        {...{ accessibilityElementsHidden: true, importantForAccessibility: "no-hide-descendants", "aria-hidden": true }}
      >
        <Rect x={18} y={14} width={262} height={36} rx={18} fill={colors.surface2} stroke={colors.text} strokeWidth={2} />
        <Rect x={280} y={18} width={26} height={28} rx={8} fill={colors.text} />
        <Rect x={4} y={24} width={16} height={16} rx={4} fill={colors.border} />
      </Svg>
      <View style={styles.penValue}>
        <View style={styles.penWindow}>{children}</View>
      </View>
    </View>
  );
}

/**
 * Medicação, frasco (concentração) e a dose prescrita num único valor (SERINGA-06): atalhos da receita,
 * digitação livre e ±0,05 mg no frasco. Nada é sugerido nem grampeado; a régua da bula só informa.
 */
export function DoseCard(props: Props) {
  const styles = useStyles();
  const colors = useThemeColors();
  const { isPen, medKey, concentration, doseValue } = props;
  const value = (
    <DoseValue value={doseValue} onApply={props.onDose} onInvalid={props.onInvalidDose} buttonRef={props.doseButtonRef} onPen={isPen} />
  );
  const presets = MEDICATIONS.find((m) => m.key === medKey)?.presetsMg ?? [];
  return (
    <Card>
      <View accessibilityRole="radiogroup" accessibilityLabel="Medicação" style={styles.meds}>
        {MEDICATIONS.map((m) => {
          const isOn = m.key === medKey;
          const label = props.medLabel(m.key);
          return (
            <Pressable
              key={m.key}
              accessibilityRole="radio"
              accessibilityLabel={label}
              accessibilityState={{ checked: isOn }}
              aria-checked={isOn}
              onPress={() => props.onMedication(m.key)}
              style={({ pressed }) => [styles.medOption, isOn && styles.medOn, pressed && styles.pressed]}
            >
              <AppText size={fontSize.md} color={isOn ? colors.text : colors.muted} align="center">
                {label}
              </AppText>
            </Pressable>
          );
        })}
      </View>

      {!isPen && (
        <View style={styles.frasco}>
          <View style={styles.frascoRow}>
            <AppText size={fontSize.md} style={styles.grow}>
              Frasco:{" "}
              <AppText size={fontSize.lg} testID={props.isFrascoOpen ? undefined : "injection-concentration"}>
                {fmtConcentrationValue(concentration)}
              </AppText>{" "}
              mg/ml
            </AppText>
            <Pressable
              ref={props.frascoToggleRef}
              accessibilityRole="button"
              accessibilityLabel="Alterar a concentração do frasco"
              accessibilityState={{ expanded: props.isFrascoOpen }}
              aria-expanded={props.isFrascoOpen}
              onPress={props.onFrascoToggle}
              style={({ pressed }) => [styles.toggle, pressed && styles.togglePressed]}
            >
              <AppText size={fontSize.md}>
                Alterar
              </AppText>
              <View style={props.isFrascoOpen && styles.chevronOpen}>
                <ChevronDown size={16} color={colors.text} />
              </View>
            </Pressable>
          </View>
          {props.isFrascoOpen && (
            <View style={styles.frascoEditor}>
              <AppText color={colors.muted} align="center">
                Confira no rótulo (mg/ml)
              </AppText>
              {props.labelAction ? <View style={styles.labelAction}>{props.labelAction}</View> : null}
              <View style={styles.stepper}>
                <RoundButton
                  icon={Minus}
                  label={`Diminuir ${STEP_LABEL} mg/ml`}
                  disabled={concentration <= CONCENTRATION_MIN}
                  onPress={() => props.onConcentration(concentration - CONCENTRATION_STEP)}
                />
                <View style={styles.stepValue}>
                  <AppText heading size={fontSize["4xl"]} lineHeight={36} testID="injection-concentration" style={styles.tabular}>
                    {fmtConcentrationValue(concentration)}
                  </AppText>
                  <AppText size={fontSize.sm} color={colors.muted}>
                    mg/ml
                  </AppText>
                </View>
                <RoundButton
                  icon={Plus}
                  label={`Aumentar ${STEP_LABEL} mg/ml`}
                  disabled={concentration >= CONCENTRATION_MAX}
                  onPress={() => props.onConcentration(concentration + CONCENTRATION_STEP)}
                />
              </View>
              <View style={[styles.wrapRow, styles.center]}>
                {CONCENTRATION_QUICK.map((c) => (
                  <PressChip key={c} label={fmtConcentration(c)} isOn={Math.abs(c - concentration) < 0.001} onPress={() => props.onConcentration(c)} />
                ))}
              </View>
            </View>
          )}
        </View>
      )}

      <View style={styles.dose}>
        <AppText heading size={fontSize["2xl"]} accessibilityRole="header">
          Dose prescrita
        </AppText>
        <AppText color={colors.muted} style={styles.doseNote}>
          Da sua prescrição: o app não sugere nem ajusta doses.
        </AppText>
        {isPen ? (
          <PenWindow>{value}</PenWindow>
        ) : (
          <View style={styles.valueRow}>
            {props.onStep && (
              <RoundButton icon={Minus} label="Diminuir 0,05 mg" disabled={!(props.canDecrease ?? props.canStep)} onPress={() => props.onStep?.(-1)} />
            )}
            {value}
            {props.onStep && (
              <RoundButton icon={Plus} label="Aumentar 0,05 mg" disabled={!props.canStep} onPress={() => props.onStep?.(1)} />
            )}
          </View>
        )}
        {props.nearestMark && (
          <AppText color={colors.muted} align="center" testID="injection-nearest-mark">
            {props.nearestMark}
          </AppText>
        )}
        <View style={[styles.wrapRow, styles.center]}>
          {presets.map((mg) => (
            <PressChip
              key={mg}
              label={fmtMg(mg)}
              accessibilityLabel={`Dose de ${fmtMg(mg)}`}
              isOn={props.isPresetOn(mg)}
              onPress={() => props.onDose(mg)}
            />
          ))}
        </View>
        {doseValue === null && (
          <AppText size={fontSize.base} color={colors.muted} align="center">
            Escolha a dose da receita ou digite o valor em mg.
          </AppText>
        )}
        {props.overflowText && (
          <View role="status" style={styles.note}>
            <AppText size={fontSize.md}>
              {props.overflowText}
            </AppText>
          </View>
        )}
        {props.ruler && <DoseRuler ruler={props.ruler} aboveText={props.aboveText} />}
        {props.customNote && (
          <View style={styles.note}>
            <AppText size={fontSize.md}>
              {props.customNote}
            </AppText>
          </View>
        )}
      </View>
    </Card>
  );
}

const useStyles = makeStyles((colors, scheme) => ({
  grow: { flex: 1, minWidth: 0 },
  wrapRow: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  center: { justifyContent: "center" },
  tabular: { fontVariant: ["tabular-nums"] },
  pressed: { transform: [{ scale: 0.97 }] },
  disabled: { opacity: 0.4 },
  meds: { flexDirection: "row", gap: 4 },
  medOption: { flex: 1, minWidth: 0, minHeight: 44, alignItems: "center", justifyContent: "center", paddingHorizontal: 2, borderRadius: radius.sm },
  medOn: { backgroundColor: colors.surface2 },
  frasco: { gap: 4 },
  frascoRow: { flexDirection: "row", alignItems: "center", gap: 8, minHeight: 44 },
  toggle: { flexDirection: "row", alignItems: "center", gap: 4, minHeight: 44, paddingHorizontal: 4, borderRadius: radius.sm },
  togglePressed: { backgroundColor: colors.wash },
  chevronOpen: { transform: [{ rotate: "180deg" }] },
  frascoEditor: { gap: 10 },
  labelAction: { flexDirection: "row", justifyContent: "center" },
  stepper: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 16 },
  stepValue: { alignItems: "center", minWidth: 96 },
  round: {
    width: 48,
    height: 48,
    borderRadius: 14,
    backgroundColor: colors.surface2,
    alignItems: "center",
    justifyContent: "center",
  },
  chip: { minHeight: 44, justifyContent: "center", paddingHorizontal: 14, borderRadius: radius.sm, backgroundColor: colors.surface2 },
  chipOn: { backgroundColor: colors.fill },
  dose: { gap: 12, paddingTop: 12, borderTopWidth: 1, borderTopColor: colors.borderSoft },
  doseNote: { marginTop: -8 },
  valueRow: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 12 },
  value: {
    flexDirection: "row",
    alignItems: "baseline",
    justifyContent: "center",
    gap: 4,
    minHeight: 64,
    flexShrink: 1,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 14,
  },
  valuePressed: { backgroundColor: colors.surface2 },
  input: {
    minHeight: 64,
    minWidth: 140,
    maxWidth: 200,
    paddingHorizontal: 14,
    borderRadius: 18,
    backgroundColor: colors.surface2,
    color: colors.text,
    fontFamily: fontFamily(),
    fontSize: textSize(fontSize["3xl"], scheme),
    textAlign: "center",
  },
  inputOnPen: { alignSelf: "center" },
  pen: { alignSelf: "center", width: "100%", maxWidth: 360, height: PEN_HEIGHT, justifyContent: "center" },
  penValue: { position: "absolute", top: 0, right: 0, bottom: 0, left: 0, alignItems: "center", justifyContent: "center" },
  penWindow: { borderRadius: 14, backgroundColor: colors.bg },
  note: { paddingVertical: 14, paddingHorizontal: 16, borderRadius: radius.md, backgroundColor: colors.surface2 },
}));
