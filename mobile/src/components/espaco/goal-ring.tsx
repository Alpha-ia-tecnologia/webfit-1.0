import { useRouter } from "expo-router";
import { useRef, useState, type ReactNode } from "react";
import { Pressable, useWindowDimensions, View } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Svg, { Path } from "react-native-svg";
import { goalsFor } from "@shared/lib/domain";
import { MACRO_ART } from "@shared/lib/food-art";
import { fmtNumber } from "@shared/lib/format";
import { gramsOf, MACRO_MIN_PCT, splitOf, type MacroSplit } from "@shared/lib/goal-editor";
import { goalReasonAction } from "@shared/lib/goal-reason";
import {
  calorieGoals,
  dragRing,
  moveRing,
  RING,
  RING_MACROS,
  ringHandleText,
  ringKnobs,
  ringSlices,
  splitGoals,
  type MacroRing,
  type RingHandle,
} from "@shared/lib/macro-ring";
import { sectionIndexOf } from "@shared/lib/profile-summary";
import { canAdjustGoals, goalSteppers } from "@shared/lib/space";
import { calorieSpeech } from "@shared/lib/space-face";
import { srOnly, webAttrs } from "@/components/refeicao/web-a11y";
import { AppText, Button } from "@/components/ui";
import { adjustable } from "@/components/ui/adjustable";
import { FoodArt } from "@/components/ui/food-art";
import { Phosphor } from "@/components/ui/icons";
import { selectionHaptic } from "@/lib/haptics";
import { useApp } from "@/state/app-context";
import { makeStyles, useTheme, useThemeColors } from "@/theme/theme";
import { fontSize, textSize, themeMacroColor } from "@/theme/tokens";
import { GoalsHowSheet } from "./goals-how-sheet";
import { GoalsSheet } from "./goals-sheet";
import type { GoalDraftProps } from "./use-goal-draft";

const HANDLES: readonly RingHandle[] = [0, 1, 2];
const CALORIE_STEP = 25;
const MACRO_NAME: Record<keyof MacroSplit, string> = { protein: "Proteína", carbs: "Carboidratos", fat: "Gorduras" };
/** Recuo da página dos dois lados. */
const PAGE_PADDING = 32;
/** Alvo em volta da alça. */
const HIT = 60;
const GRIP = 32;
const BUTTON = 48;
/** Quanto os botões dos cantos sobem e saem para o lado do anel, quando há espaço. */
const CORNER = { up: 10, out: 20 };
const KCAL_WIDTH = 0.17;

interface Macro {
  key: keyof MacroSplit;
  grams: number | null;
  percent: number | null;
}

/** As três metas em gramas, com o alimento de cada uma. */
function MacroColumns({ macros }: { macros: Macro[] }) {
  const styles = useStyles();
  const colors = useThemeColors();
  return (
    <View style={styles.macros} testID="ring-macros">
      {macros.map(({ key, grams, percent }) => (
        <View
          key={key}
          style={styles.macro}
          accessible
          accessibilityLabel={`${MACRO_NAME[key]}: ${grams === null ? "sem meta" : `${fmtNumber(grams)} gramas`}${percent === null ? "" : `, ${percent}%`}`}
        >
          <FoodArt art={MACRO_ART[key]} size={32} isIdle={grams === null} />
          <AppText size={fontSize["2xl"]} heading numberOfLines={1} style={styles.tabular}>
            {grams === null ? "—" : `${fmtNumber(grams)} g`}
          </AppText>
          {percent !== null && (
            <AppText size={fontSize.base} color={colors.muted}>
              {percent}%
            </AppText>
          )}
        </View>
      ))}
    </View>
  );
}

/** A alça entre dois macronutrientes: segue o dedo, e o leitor de tela passa 1% por vez. */
function RingKnob({
  ring,
  handle,
  scale,
  left,
  label,
  text,
  onPut,
  onSave,
}: {
  ring: MacroRing;
  handle: RingHandle;
  scale: number;
  left: number;
  label: string;
  text: string;
  onPut: (next: MacroRing, isHeld: boolean) => void;
  onSave: () => void;
}) {
  const styles = useStyles();
  const from = useRef({ x: 0, y: 0 });
  const isDragging = useRef(false);
  const knob = ringKnobs(ring)[handle]!;
  const before = RING_MACROS[handle];
  const after = RING_MACROS[(handle + 1) % RING_MACROS.length]!;
  const pull = Gesture.Pan()
    .runOnJS(true)
    .minDistance(1)
    .onBegin(() => {
      from.current = { x: knob.x - RING.center, y: knob.y - RING.center };
    })
    .onUpdate((e) => {
      isDragging.current = true;
      onPut(dragRing(ring, handle, from.current.x + e.translationX / scale, from.current.y + e.translationY / scale), true);
    })
    .onFinalize(() => {
      if (isDragging.current) onSave();
      isDragging.current = false;
    });
  return (
    <GestureDetector gesture={pull}>
      <View
        collapsable={false}
        testID={`ring-knob-${handle}`}
        {...adjustable({
          label,
          min: MACRO_MIN_PCT,
          max: ring.split[before] + ring.split[after] - MACRO_MIN_PCT,
          now: ring.split[before],
          text,
          onStep: (steps) => onPut(moveRing(ring, handle, Number.isFinite(steps) ? steps : Math.sign(steps) * 100), false),
        })}
        style={[styles.hit, { left: left + knob.x * scale - HIT / 2, top: CORNER.up + knob.y * scale - HIT / 2 }]}
      >
        <View style={styles.grip}>
          <View style={styles.line} />
          <View style={styles.line} />
        </View>
      </View>
    </GestureDetector>
  );
}

/** Botão de ícone do anel: 48 pt, sem caixa. */
function RingButton({ name, size, color, label, hasPopup = false, onPress }: {
  name: "minus" | "plus" | "info" | "pencilSimple";
  size: number;
  color: string;
  label: string;
  hasPopup?: boolean;
  onPress: () => void;
}) {
  const styles = useStyles();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      {...webAttrs({ "aria-haspopup": hasPopup ? "dialog" : undefined })}
      onPress={onPress}
      style={({ pressed }) => [styles.button, pressed && styles.pressed]}
    >
      <Phosphor name={name} size={size} color={color} />
    </Pressable>
  );
}

/**
 * As metas num anel que se puxa (GoalRing do web): cada alça passa energia de um macronutriente para o outro e as gramas
 * acompanham; − e + mudam a energia. Com as calorias ocultas ficam só as gramas. Sem meta estimada, ou em perfil
 * sensível, o anel dá lugar ao aviso calmo e ao que um profissional informou.
 */
export function GoalRing({ draft, onChange, onSave }: GoalDraftProps) {
  const styles = useStyles();
  const { scheme, colors } = useTheme();
  const macroColor = themeMacroColor(scheme);
  const { state } = useApp();
  const router = useRouter();
  const room = useWindowDimensions().width - PAGE_PADDING;
  const [ring, setRing] = useState<MacroRing | null>(null);
  const [sheet, setSheet] = useState<"how" | "edit" | null>(null);
  const saved = state.profile!;
  const profile = { ...saved, ...draft };
  const goals = goalsFor(profile);
  const hide = profile.hideCalories;
  const canAdjust = canAdjustGoals(profile);
  const { calories } = goals;
  const own = ring && calories !== null ? gramsOf(calories, ring.split) : null;
  // As porcentagens escolhidas no anel valem enquanto baterem com as gramas; senão, saem das metas.
  const split = own && RING_MACROS.every((key) => own[key] === goals[key]) ? ring!.split : splitOf(goals);
  const edit = () => {
    if (canAdjust) return setSheet("edit");
    router.push({ pathname: "/anamnese", params: { secao: String(Math.max(0, sectionIndexOf("eatingDisorder"))) } });
  };
  const macros: Macro[] = RING_MACROS.map((key) => ({
    key,
    grams: goals[key],
    percent: split && canAdjust && !hide ? split[key] : null,
  }));
  const columns: ReactNode = macros.some((m) => m.grams !== null) && <MacroColumns macros={macros} />;
  const sheets = (
    <>
      {sheet === "how" && <GoalsHowSheet onClose={() => setSheet(null)} />}
      {sheet === "edit" && <GoalsSheet onClose={() => setSheet(null)} />}
    </>
  );
  if (calories === null || split === null || !canAdjust) {
    return (
      <View role="group" accessibilityLabel="Suas metas" testID="ring-calm">
        {goals.reason ? (
          <AppText size={fontSize.md} color={colors.muted} style={styles.note}>
            {goals.reason}
          </AppText>
        ) : null}
        {calories !== null && !hide ? (
          <AppText size={fontSize.md} color={colors.muted} lineHeight={fontSize["4xl"] * 1.2} style={styles.calmKcal}>
            <AppText size={fontSize["4xl"]} heading style={styles.tabular}>
              {fmtNumber(calories)}
            </AppText>{" "}
            kcal por dia
          </AppText>
        ) : null}
        {columns}
        <Button
          label={goalReasonAction(goals) ?? (canAdjust ? "Editar metas" : "Ver minhas respostas")}
          variant="link"
          onPress={edit}
          style={styles.calmLink}
        />
        {sheets}
      </View>
    );
  }
  const shown: MacroRing = { split, start: ring?.start ?? 0 };
  const side = Math.min(RING.size, room);
  const left = (room - side) / 2;
  const limits = goalSteppers(profile).find((s) => s.field === "manualCalories")?.config;
  const grams = { protein: goals.protein ?? 0, carbs: goals.carbs ?? 0, fat: goals.fat ?? 0 };
  const put = (next: MacroRing, isHeld: boolean) => {
    if (RING_MACROS.every((key) => next.split[key] === split[key])) return;
    selectionHaptic();
    setRing(next);
    onChange(splitGoals(calories, next.split), isHeld);
  };
  const addCalories = (delta: number) => {
    if (!limits) return;
    const next = Math.min(limits.max, Math.max(limits.min, calories + delta));
    if (next === calories) return;
    selectionHaptic();
    onChange(calorieGoals(profile, next));
  };
  const kcalSize = Math.min(side * KCAL_WIDTH, textSize(fontSize["6xl"], scheme));
  return (
    <View role="group" accessibilityLabel="Suas metas" testID="goal-ring">
      {goals.reason ? (
        <AppText size={fontSize.md} color={colors.muted} style={styles.note}>
          {goals.reason}
        </AppText>
      ) : null}
      {/* Da largura da página: no Android, o que sai da caixa não recebe o toque. */}
      <View style={[styles.ring, { width: room, height: side + CORNER.up }]}>
        <View pointerEvents="none" style={[styles.drawing, { left }]}>
          <Svg width={side} height={side} viewBox={`0 0 ${RING.size} ${RING.size}`}>
            {ringSlices(shown).map(({ key, d }) => (
              <Path key={key} d={d} fill="none" stroke={macroColor[key]} strokeWidth={RING.stroke} />
            ))}
          </Svg>
        </View>
        {/* Só os botões do miolo recebem o toque: o resto é do anel. */}
        <View pointerEvents="box-none" style={[styles.center, { left: left + side * 0.18, top: CORNER.up + side * 0.2, width: side * 0.64, height: side * 0.66 }]}>
          {hide ? (
            <Phosphor name="forkKnife" size={56} color={colors.inkOff} />
          ) : (
            <>
              <View accessible accessibilityLabel={calorieSpeech(calories)} style={styles.kcal}>
                <AppText size={kcalSize} isExact heading lineHeight={kcalSize * 1.1} numberOfLines={1} style={styles.tabular} testID="ring-kcal">
                  {fmtNumber(calories)}
                </AppText>
                <AppText size={fontSize.md} color={colors.muted} lineHeight={fontSize.md * 1.2}>
                  kcal por dia
                </AppText>
              </View>
              {/* O valor novo é dito a cada toque em − e +. */}
              <AppText style={srOnly} accessibilityLiveRegion="polite">
                {draft.manualCalories ? calorieSpeech(calories) : ""}
              </AppText>
              <View style={styles.steps}>
                <RingButton name="minus" size={24} color={colors.text} label={`Menos ${CALORIE_STEP} kcal`} onPress={() => addCalories(-CALORIE_STEP)} />
                <RingButton name="plus" size={24} color={colors.text} label={`Mais ${CALORIE_STEP} kcal`} onPress={() => addCalories(CALORIE_STEP)} />
              </View>
            </>
          )}
        </View>
        {HANDLES.map((handle) => (
          <RingKnob
            key={handle}
            ring={shown}
            handle={handle}
            scale={side / RING.size}
            left={left}
            {...ringHandleText(shown, handle, grams, hide)}
            onPut={put}
            onSave={onSave}
          />
        ))}
        <View style={[styles.corner, { left: Math.max(-PAGE_PADDING / 4, left - CORNER.out) }]}>
          <RingButton name="info" size={26} color={colors.muted} label="Como calculamos?" hasPopup onPress={() => setSheet("how")} />
        </View>
        <View style={[styles.corner, { right: Math.max(-PAGE_PADDING / 4, left - CORNER.out) }]}>
          <RingButton name="pencilSimple" size={26} color={colors.muted} label="Editar metas" hasPopup onPress={edit} />
        </View>
      </View>
      {columns}
      {sheets}
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  tabular: { fontVariant: ["tabular-nums"] },
  note: { marginTop: 16 },
  ring: { marginTop: 22 - CORNER.up },
  drawing: { position: "absolute", top: CORNER.up },
  center: { position: "absolute", alignItems: "center", justifyContent: "center" },
  kcal: { alignItems: "center" },
  steps: { flexDirection: "row", gap: 24, marginTop: 4 },
  button: { width: BUTTON, height: BUTTON, borderRadius: 14, alignItems: "center", justifyContent: "center" },
  pressed: { backgroundColor: colors.surface2 },
  corner: { position: "absolute", top: 0 },
  hit: { position: "absolute", width: HIT, height: HIT, alignItems: "center", justifyContent: "center" },
  grip: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    width: GRIP,
    height: GRIP,
    borderRadius: GRIP / 2,
    borderWidth: 2.5,
    borderColor: colors.text,
    backgroundColor: colors.surface,
  },
  line: { width: 1.8, height: 10, borderRadius: 1, backgroundColor: colors.text },
  macros: { flexDirection: "row", marginTop: 18 },
  macro: { flex: 1, minWidth: 0, alignItems: "center", gap: 2 },
  calmKcal: { marginTop: 14 },
  calmLink: { marginTop: 10 },
}));
