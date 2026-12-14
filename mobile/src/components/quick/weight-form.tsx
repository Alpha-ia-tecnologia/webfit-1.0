import { Minus, Plus, type AppIcon } from "@/components/ui/icons";
import { useState } from "react";
import { Pressable, TextInput, View } from "react-native";
import { BODY_PRIVACY_COPY } from "@shared/lib/body-privacy";
import { dialWindow } from "@shared/lib/dial";
import { latestWeight, quickWeight, stepWeight, WEIGHT_MAX, WEIGHT_MIN } from "@shared/lib/diary-day";
import { localDate, uid } from "@shared/lib/domain";
import { fmtKg, fmtNumber } from "@shared/lib/format";
import { bodyNumbers } from "@shared/lib/space";
import { humanDate } from "@shared/lib/today";
import type { AppState } from "@shared/types";
import { useSafeCommit } from "@/components/despensa/safe-commit";
import { webAttrs } from "@/components/refeicao/web-a11y";
import { AppText, Button, Dial } from "@/components/ui";
import { successHaptic } from "@/lib/haptics";
import { useApp } from "@/state/app-context";
import { makeStyles, useTheme, useThemeColors } from "@/theme/theme";
import { fontFamily, fontSize, textSize } from "@/theme/tokens";

const WEIGHT_STEP_KG = 0.1;
/** O anel cobre 5 kg para cada lado do último peso. */
const DIAL_REACH_KG = 5;
const STEP_SIZE = 56;
/** Largura média de um caractere do número (fração da letra) e a folga do campo. */
const CHAR_WIDTH = 0.42;
const INPUT_ROOM = 16;
/** Vazio ou com um algarismo, o campo ainda tem largura de toque. */
const MIN_CHARS = 3;
const SAVE_REFUSED = "Não foi possível salvar o peso. Confira o valor.";
const UNDO_REFUSED = "O peso desse dia mudou depois; nada foi desfeito.";

/** Campo vazio, "," ou "." não é número (Number("") seria 0). */
const parseKg = (text: string) => (text.trim() === "" ? NaN : Number(text.trim().replace(",", ".")));

function StepButton({ icon: Icon, label, disabled, onPress }: { icon: AppIcon; label: string; disabled: boolean; onPress: () => void }) {
  const styles = useStyles();
  const colors = useThemeColors();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [styles.step, pressed && styles.stepPressed, disabled && styles.disabled]}
    >
      <Icon size={22} color={colors.text} />
    </Pressable>
  );
}

/**
 * Peso num anel que se gira, com passos de ±0,1 kg e o número digitável no miolo (WeightForm do web).
 * Parte do último registrado, mostra só o valor e salva na medição do dia; "Desfazer" volta exatamente ao estado
 * anterior, guardado dentro da própria gravação. Com "Ocultar números do corpo" (ESPACO-13) o campo
 * começa vazio, os passos esperam um número digitado (nunca partem do peso salvo, nem com "," ou ".")
 * e o aviso não repete o peso. Recusas de validação são atenção (laranja), nunca o vermelho de falha.
 */
export function WeightForm({ day, onDone }: { day: string; onDone: () => void }) {
  const styles = useStyles();
  const colors = useThemeColors();
  const { state } = useApp();
  const safeCommit = useSafeCommit();
  const today = localDate();
  const hidden = state.profile ? bodyNumbers(state.profile, today) === "hidden" : false;
  const initial = latestWeight(state) ?? state.profile?.weight ?? WEIGHT_MIN;
  const [text, setText] = useState(hidden ? "" : fmtNumber(initial, 1));
  const typed = parseKg(text);
  // Um número digitado fora da volta do anel leva o anel junto.
  const [anchor, setAnchor] = useState(initial);
  if (!hidden && Math.abs(typed - anchor) > DIAL_REACH_KG && typed >= WEIGHT_MIN && typed <= WEIGHT_MAX) setAnchor(typed);
  const reach = dialWindow(anchor, DIAL_REACH_KG, { min: WEIGHT_MIN, max: WEIGHT_MAX });
  const shown = Number.isFinite(typed) ? typed : initial;
  const hasExample = hidden && !text;
  const numberSize = textSize(hasExample ? fontSize["2xl"] : fontSize.hero, useTheme().scheme);
  const chars = hasExample ? BODY_PRIVACY_COPY.weightPlaceholder.length : Math.max(MIN_CHARS, text.length);
  const width = Math.round(chars * numberSize * CHAR_WIDTH) + INPUT_ROOM;
  const canStep = !hidden || Number.isFinite(typed);
  const [error, setError] = useState("");
  const [isBusy, setBusy] = useState(false);
  const step = (delta: number) => {
    // Oculto: sem número digitado, nada muda (partir do peso salvo o revelaria).
    if (!Number.isFinite(typed) && hidden) return;
    setText(fmtNumber(stepWeight(shown, delta), 1));
    setError("");
  };
  const save = async () => {
    const value = parseKg(text);
    if (!(value >= WEIGHT_MIN && value <= WEIGHT_MAX)) {
      setError(`Informe um peso entre ${WEIGHT_MIN} e ${WEIGHT_MAX} kg.`);
      return;
    }
    const weight = Math.round(value * 10) / 10;
    let before: Pick<AppState, "measurements" | "profile" | "goalHistory"> | null = null;
    setBusy(true);
    const saved = await safeCommit(
      (s) => {
        const result = quickWeight(s, { id: uid(), date: day, weight, today });
        if (!result.success) throw new Error(SAVE_REFUSED);
        before = { measurements: s.measurements, profile: s.profile, goalHistory: s.goalHistory };
        return result.state;
      },
      hidden ? BODY_PRIVACY_COPY.weightSaved : `Peso salvo: ${fmtKg(weight)}.`,
      {
        label: "Desfazer",
        onAction: () =>
          void safeCommit((s) => {
            // Só volta ao estado anterior se o peso do dia ainda for o que acabou de ser salvo.
            const snapshot = before;
            if (!snapshot || s.measurements.find((m) => m.date === day)?.weight !== weight) throw new Error(UNDO_REFUSED);
            return { ...s, ...snapshot };
          }, "Peso desfeito."),
      },
      // A folha continua aberta: a recusa aparece no campo, não num aviso escondido sob ela.
      { onRefuse: setError },
    );
    setBusy(false);
    if (!saved) return;
    successHaptic();
    onDone();
  };
  const field = (
    <View style={hidden ? styles.row : styles.value}>
      <TextInput
        value={text}
        onChangeText={(next) => {
          setText(next);
          setError("");
        }}
        editable={!isBusy}
        keyboardType="decimal-pad"
        accessibilityLabel="Peso em kg"
        placeholder={hidden ? BODY_PRIVACY_COPY.weightPlaceholder : undefined}
        placeholderTextColor={colors.muted}
        {...webAttrs({ "aria-invalid": Boolean(error) })}
        maxLength={6}
        selectTextOnFocus
        style={[styles.input, { width, fontSize: numberSize }, error ? styles.inputInvalid : null]}
      />
      <AppText size={fontSize.lg} color={colors.muted} importantForAccessibility="no" style={hidden && (hasExample ? styles.unitLow : styles.unit)}>
        kg
      </AppText>
    </View>
  );
  return (
    <View style={styles.form}>
      <AppText size={fontSize.base} color={colors.muted}>
        {day === today ? "Hoje" : humanDate(day, today)}
      </AppText>
      {hidden ? (
        field
      ) : (
        <Dial
          {...reach}
          value={Math.min(reach.max, Math.max(reach.min, shown))}
          step={WEIGHT_STEP_KG}
          label="Girar para mudar o peso"
          text={`${fmtNumber(shown, 1)} quilos`}
          isDisabled={isBusy}
          onChange={(value) => {
            setText(fmtNumber(value, 1));
            setError("");
          }}
        >
          {field}
        </Dial>
      )}
      {error ? (
        <AppText size={fontSize.base} color={colors.errorText} accessibilityRole="alert">
          {error}
        </AppText>
      ) : null}
      <View style={styles.foot}>
        <StepButton icon={Minus} label="Diminuir 0,1 kg" disabled={isBusy || !canStep} onPress={() => step(-WEIGHT_STEP_KG)} />
        <Button label={isBusy ? "Salvando…" : "Salvar peso"} busy={isBusy} onPress={() => void save()} style={styles.save} />
        <StepButton icon={Plus} label="Aumentar 0,1 kg" disabled={isBusy || !canStep} onPress={() => step(WEIGHT_STEP_KG)} />
      </View>
    </View>
  );
}

const useStyles = makeStyles((colors, scheme) => ({
  form: { gap: 16 },
  foot: { flexDirection: "row", alignItems: "center", gap: 10 },
  save: { flex: 1, minHeight: STEP_SIZE },
  step: {
    width: STEP_SIZE,
    height: STEP_SIZE,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.surface2,
  },
  stepPressed: { backgroundColor: colors.wash },
  disabled: { opacity: 0.45 },
  value: { alignItems: "center" },
  row: { flexDirection: "row", alignItems: "flex-end", justifyContent: "center", gap: 6 },
  input: {
    paddingVertical: 4,
    borderRadius: 12,
    backgroundColor: "transparent",
    textAlign: "center",
    color: colors.text,
    fontFamily: fontFamily(400, true, scheme),
    fontVariant: ["lining-nums"],
    paddingHorizontal: 0,
  },
  inputInvalid: { backgroundColor: colors.sunWash },
  unit: { marginBottom: 14 },
  unitLow: { marginBottom: 5 },
}));
