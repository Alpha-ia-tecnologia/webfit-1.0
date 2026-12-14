import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Pressable, useWindowDimensions, View } from "react-native";
import Animated, { cubicBezier, useReducedMotion } from "react-native-reanimated";
import {
  askAllergens,
  askArts,
  askDial,
  askIsAllergy,
  askPortion,
  askProtein,
  confirmAsk,
  dropAsk,
  editAsk,
  withCategory,
  type MealAsk,
} from "@shared/lib/chat-ask";
import { foodChoices, swapFood } from "@shared/lib/chat-foods";
import { askItemName, plateArtSize, withGrams } from "@shared/lib/chat-view";
import { isSensitive } from "@shared/lib/day";
import { localDate, uid } from "@shared/lib/domain";
import { foodArt } from "@shared/lib/food-art";
import { fmtKg, fmtMl, fmtNumber } from "@shared/lib/format";
import { mealChoices } from "@shared/lib/meals";
import { bodyNumbers } from "@shared/lib/space";
import type { AppState, ChatAsk, ChatAskItem, ChatMessage } from "@shared/types";
import { webAttrs } from "@/components/refeicao/web-a11y";
import { AppText, Dial } from "@/components/ui";
import { ClothStripes } from "@/components/ui/cloth-stripes";
import { FoodArt } from "@/components/ui/food-art";
import { Phosphor } from "@/components/ui/icons";
import { TablePill } from "@/components/ui/table-pill";
import { selectionHaptic } from "@/lib/haptics";
import { useApp } from "@/state/app-context";
import { makeStyles, useThemeColors } from "@/theme/theme";
import { fontSize, mixColors } from "@/theme/tokens";
import { PromptPill, PromptPills } from "./prompt-pill";
import { SquareButton } from "./square-button";

const PAGE_PADDING = 16;
const CLOTH_HEIGHT = 244;
const PLATE = 170;
const RIM_INSET = 18;
const SHADE = 8;
const RING = { size: 236, stroke: 6, track: 0.6 } as const;
/** Os que esperam a vez ficam menores e apagados; o escolhido, inteiro. */
const IDLE = { opacity: 0.42, scale: 0.88 } as const;
const PICK_MS = 200;
const EASE = cubicBezier(0.16, 1, 0.3, 1);
const SAVE_AFTER_MS = 500;
const WATER_STEP_ML = 50;
const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

/** A correção aparece na hora e é gravada quando a mão para: girar a porção não grava a cada passo. */
function useAskDraft(message: ChatMessage, saved: ChatAsk) {
  const { commit } = useApp();
  const [draft, setDraft] = useState<ChatAsk | null>(null);
  const pending = useRef<ChatAsk | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const { id } = message;
  const save = useCallback(async () => {
    clearTimeout(timer.current);
    const next = pending.current;
    if (!next) return;
    pending.current = null;
    await commit((s) => editAsk(s, id, () => next), "");
    if (!pending.current) setDraft(null);
  }, [commit, id]);
  const latest = useRef(save);
  useEffect(() => {
    latest.current = save;
  }, [save]);
  useEffect(() => () => void latest.current(), []);
  const edit = (next: ChatAsk) => {
    pending.current = next;
    setDraft(next);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => void latest.current(), SAVE_AFTER_MS);
  };
  return { ask: draft ?? saved, edit, save };
}

/** A borda do prato muda a porção do alimento escolhido, na medida de casa dele. Os limites saem da porção de antes. */
function PortionRing({ item, name, onChange }: { item: ChatAskItem; name: string; onChange: (grams: number) => void }) {
  const colors = useThemeColors();
  const [{ gramsPer, min, max, step }] = useState(() => askDial(item));
  return (
    <Dial
      value={clamp(Math.round(item.grams / gramsPer / step) * step, min, max)}
      min={min}
      max={max}
      step={step}
      label={`Porção de ${name}`}
      text={askPortion(item)}
      color={colors.tomato}
      trackColor={mixColors(colors.plate, colors.tableCloth, RING.track)}
      stroke={RING.stroke}
      size={RING.size}
      onChange={(next) => onChange(Math.round(next * gramsPer * 10) / 10)}
    />
  );
}

function MealAskCard({ ask, message, onEdit }: { ask: MealAsk; message: ChatMessage; onEdit: (ask: MealAsk) => void }) {
  const styles = useStyles();
  const colors = useThemeColors();
  const width = useWindowDimensions().width;
  const isReduced = useReducedMotion();
  const { state } = useApp();
  const profile = state.profile!;
  const sensitive = isSensitive(profile);
  // Começa pelo alimento cuja porção a pessoa não disse: é o que mais vale conferir.
  const [picked, setPicked] = useState(() => Math.max(0, ask.items.findIndex((item) => item.isGuess)));
  const [panel, setPanel] = useState<"food" | "meal" | null>(null);
  const at = Math.min(picked, ask.items.length - 1);
  const item = ask.items[at]!;
  const name = askItemName(item);
  const arts = askArts(ask);
  const choices = useMemo(() => foodChoices(item, state.foods), [item, state.foods]);
  const protein = askProtein(ask, profile);
  const allergens = askAllergens(ask, profile.allergyDetails);
  const canSwap = choices.length > 1;
  const isFoodOpen = panel === "food";
  const isMealOpen = panel === "meal";

  const setItem = (next: ChatAskItem) => onEdit({ ...ask, items: ask.items.map((other, i) => (i === at ? next : other)) });
  const removeItem = () => {
    setPanel(null);
    setPicked(0);
    onEdit({ ...ask, items: ask.items.filter((_, i) => i !== at) });
  };
  const toggle = (next: "food" | "meal") => setPanel((open) => (open === next ? null : next));

  return (
    <>
      <View style={styles.cloth}>
        <ClothStripes width={width} />
        <View role="group" accessibilityLabel="No prato" style={styles.plate}>
          <View pointerEvents="none" collapsable={false} style={styles.rim} />
          {ask.items.map((food, i) => {
            const isPicked = i === at;
            return (
              <Pressable
                key={`${food.food.id}-${i}`}
                accessibilityRole="button"
                accessibilityLabel={`${askItemName(food)}, ${askPortion(food)}`}
                accessibilityState={{ selected: isPicked }}
                {...webAttrs({ "aria-pressed": isPicked })}
                hitSlop={4}
                onPress={() => {
                  selectionHaptic();
                  setPicked(i);
                  setPanel(null);
                }}
                style={styles.food}
              >
                <Animated.View
                  style={{
                    opacity: isPicked ? 1 : IDLE.opacity,
                    transform: [{ scale: isPicked ? 1 : IDLE.scale }],
                    transitionProperty: ["opacity", "transform"],
                    transitionDuration: isReduced ? 0 : PICK_MS,
                    transitionTimingFunction: EASE,
                  }}
                >
                  <FoodArt art={arts[i]!} size={plateArtSize(ask.items.length)} />
                </Animated.View>
              </Pressable>
            );
          })}
        </View>
        {/* O anel fica por cima do prato: só a alça recebe o toque, o resto passa para os alimentos. */}
        {!sensitive && (
          <View pointerEvents="box-none" style={styles.ring}>
            <PortionRing
              key={`${at}:${item.food.id}`}
              item={item}
              name={name}
              onChange={(grams) => setItem(withGrams(item, grams))}
            />
          </View>
        )}
      </View>
      <View style={styles.line}>
        <Pressable
          accessibilityRole={canSwap ? "button" : "text"}
          accessibilityLabel={name}
          accessibilityState={{ expanded: canSwap ? isFoodOpen : undefined }}
          {...webAttrs({ "aria-expanded": canSwap ? isFoodOpen : undefined })}
          disabled={!canSwap}
          onPress={() => toggle("food")}
          style={styles.name}
        >
          <AppText size={fontSize.xl} heading style={styles.shrink}>
            {name}
          </AppText>
          {canSwap && <Phosphor name={isFoodOpen ? "caretUp" : "caretDown"} size={20} color={colors.muted} />}
        </Pressable>
        <AppText size={fontSize.lg} color={colors.muted} style={styles.portion} testID="ask-portion">
          {askPortion(item)}
        </AppText>
        {ask.items.length > 1 && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Tirar ${name}`}
            onPress={removeItem}
            style={({ pressed }) => [styles.remove, pressed && styles.pressed]}
          >
            <Phosphor name="trash" size={22} color={colors.muted} />
          </Pressable>
        )}
      </View>
      {isFoodOpen && (
        <PromptPills label={`Trocar ${name}`} inset={PAGE_PADDING}>
          {choices.map((food) => (
            <PromptPill
              key={food.id}
              text={askItemName({ food })}
              art={foodArt(food)}
              isSelected={food.id === item.food.id}
              onPress={() => {
                setItem(swapFood(item, food));
                setPanel(null);
              }}
            />
          ))}
        </PromptPills>
      )}
      <View style={styles.line}>
        <TablePill label={`${ask.category}, ${ask.time}`} icon="clock" isExpanded={isMealOpen} onPress={() => toggle("meal")} />
        {protein !== null && protein > 0 && (
          <View accessible accessibilityLabel={`${fmtNumber(protein)} g de proteína`} style={styles.protein}>
            <Phosphor name="egg" size={22} color={colors.text} />
            <AppText size={fontSize.lg} style={styles.tabular}>
              {`${fmtNumber(protein)} g`}
            </AppText>
          </View>
        )}
      </View>
      {isMealOpen && (
        <PromptPills label="Qual refeição" inset={PAGE_PADDING}>
          {mealChoices(ask.category).map((category) => (
            <PromptPill
              key={category}
              text={category}
              isSelected={category === ask.category}
              onPress={() => {
                onEdit(withCategory(ask, category, profile, message));
                setPanel(null);
              }}
            />
          ))}
        </PromptPills>
      )}
      {allergens.length > 0 && (
        <View style={styles.allergen}>
          <Phosphor name="warning" size={22} color={colors.tomato} />
          <AppText size={fontSize.md} style={styles.shrink}>
            {`Possível alérgeno: ${allergens.join(", ")}`}
          </AppText>
        </View>
      )}
    </>
  );
}

/** Um número com menos e mais ao lado: o peso de 0,1 em 0,1 kg, a água de 50 em 50 ml. */
function NumberAsk({ label, text, onStep }: { label: string; text: string; onStep: (direction: -1 | 1) => void }) {
  const styles = useStyles();
  const colors = useThemeColors();
  const step = (direction: -1 | 1) => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={direction < 0 ? "Diminuir" : "Aumentar"}
      onPress={() => {
        selectionHaptic();
        onStep(direction);
      }}
      style={({ pressed }) => [styles.step, pressed && styles.pressed]}
    >
      <Phosphor name={direction < 0 ? "minus" : "plus"} size={24} color={colors.text} />
    </Pressable>
  );
  return (
    <View role="group" accessibilityLabel={label} style={styles.number}>
      {step(-1)}
      <AppText size={fontSize["4xl"]} heading accessibilityLiveRegion="polite" style={styles.tabular}>
        {text}
      </AppText>
      {step(1)}
    </View>
  );
}

/**
 * A pergunta que espera o "sim", sem prazo (TurnAsk do web): o prato desenhado, o peso ou a água, com a correção feita
 * ali mesmo. "Anotar" grava com a data e a hora em que a pessoa contou; "Não é isso" fecha sem gravar.
 */
export function TurnAsk({ message, ask: saved }: { message: ChatMessage; ask: ChatAsk }) {
  const styles = useStyles();
  const colors = useThemeColors();
  const { state, commit, notify } = useApp();
  const { ask, edit, save } = useAskDraft(message, saved);
  const [isBusy, setBusy] = useState(false);
  const busy = useRef(false);
  const hideBody = bodyNumbers(state.profile!, localDate()) === "hidden";
  const { id } = message;

  const answer = async (change: (s: AppState) => AppState) => {
    if (busy.current) return;
    busy.current = true;
    setBusy(true);
    await save();
    let isDone = false;
    const isSaved = await commit((s) => {
      const next = change(s);
      isDone = next !== s;
      return next;
    }, "");
    busy.current = false;
    setBusy(false);
    if (isSaved && !isDone) notify("Não foi possível anotar. Confira os números.", "warning");
  };
  const confirm = () => void answer((s) => confirmAsk(s, id, { now: new Date(), uid }));

  if (ask.kind === "gosto")
    return (
      <View style={styles.actions}>
        <TablePill label="É só gosto" isDisabled={isBusy} onPress={confirm} />
        <TablePill label="É alergia" isDisabled={isBusy} onPress={() => void answer((s) => askIsAllergy(s, id))} />
      </View>
    );
  return (
    <View style={styles.ask}>
      {ask.kind === "refeicao" && <MealAskCard ask={ask} message={message} onEdit={edit} />}
      {ask.kind === "agua" && (
        <NumberAsk
          label="Água"
          text={fmtMl(ask.ml)}
          onStep={(direction) => edit({ ...ask, ml: clamp(ask.ml + direction * WATER_STEP_ML, WATER_STEP_ML, 5000) })}
        />
      )}
      {ask.kind === "medida" && !hideBody && (
        <NumberAsk
          label="Peso"
          text={fmtKg(ask.weight)}
          onStep={(direction) => edit({ ...ask, weight: clamp(Math.round((ask.weight + direction * 0.1) * 10) / 10, 20, 350) })}
        />
      )}
      <View style={styles.actions}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Anotar"
          accessibilityState={{ disabled: isBusy, busy: isBusy }}
          disabled={isBusy}
          onPress={confirm}
          style={({ pressed }) => [styles.confirm, pressed && styles.confirmPressed]}
        >
          <AppText size={fontSize.lg} color={colors.onAction}>
            Anotar
          </AppText>
        </Pressable>
        <SquareButton icon="x" label="Não é isso" isBusy={isBusy} onPress={() => void answer((s) => dropAsk(s, id))} />
      </View>
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  ask: { gap: 12 },
  cloth: {
    height: CLOTH_HEIGHT,
    marginHorizontal: -PAGE_PADDING,
    overflow: "hidden",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.tableCloth,
  },
  plate: {
    width: PLATE,
    height: PLATE,
    padding: 12,
    borderRadius: PLATE / 2,
    flexDirection: "row",
    flexWrap: "wrap",
    alignContent: "center",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.plate,
    boxShadow: `0px ${SHADE}px 0px ${colors.tableShade}`,
  },
  rim: {
    position: "absolute",
    top: RIM_INSET,
    right: RIM_INSET,
    bottom: RIM_INSET,
    left: RIM_INSET,
    borderRadius: PLATE / 2,
    borderWidth: 1,
    borderColor: colors.plateTrack,
  },
  food: { padding: 2 },
  ring: { position: "absolute", top: 0, right: 0, bottom: 0, left: 0, alignItems: "center", justifyContent: "center" },
  line: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: 48 },
  name: { flex: 1, minWidth: 0, minHeight: 44, flexDirection: "row", alignItems: "center", gap: 8 },
  shrink: { flexShrink: 1 },
  portion: { flexShrink: 0, fontVariant: ["tabular-nums"] },
  remove: { flexShrink: 0, width: 44, height: 44, marginRight: -10, borderRadius: 14, alignItems: "center", justifyContent: "center" },
  protein: { flexDirection: "row", alignItems: "center", gap: 5, marginLeft: "auto" },
  allergen: { flexDirection: "row", alignItems: "center", gap: 8 },
  number: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
    padding: 10,
    borderRadius: 20,
    backgroundColor: colors.surface2,
  },
  step: { flexShrink: 0, width: 52, height: 52, borderRadius: 26, alignItems: "center", justifyContent: "center", backgroundColor: colors.surface },
  actions: { flexDirection: "row", gap: 8 },
  confirm: { flex: 1, minWidth: 0, minHeight: 48, alignItems: "center", justifyContent: "center", borderRadius: 14, backgroundColor: colors.action },
  confirmPressed: { transform: [{ scale: 0.98 }] },
  pressed: { transform: [{ scale: 0.94 }] },
  tabular: { fontVariant: ["tabular-nums"] },
}));
