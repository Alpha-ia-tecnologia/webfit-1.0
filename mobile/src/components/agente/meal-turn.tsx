import { useMemo, useRef, useState } from "react";
import { Pressable, ScrollView, useWindowDimensions, View, type NativeScrollEvent, type NativeSyntheticEvent } from "react-native";
import Animated, { cubicBezier, useReducedMotion } from "react-native-reanimated";
import type { PhosphorName } from "@shared/design/phosphor";
import { consideredChips, mealPrep, optionsTitle, type ChatBlock, type MealOption } from "@shared/lib/agent-blocks";
import { isCalmOn } from "@shared/lib/day";
import { dailyTargets, localDate, totalsFor, uid } from "@shared/lib/domain";
import { fmtNumber } from "@shared/lib/format";
import {
  portionItems,
  portionLabel,
  turnAllergens,
  turnArts,
  turnFacts,
  turnLeft,
  turnLines,
  TURN_PORTION,
} from "@shared/lib/meal-turn";
import { saveMealFavorite } from "@shared/lib/meals";
import { plannedPreset, plateGroups, plateLabel, resolvePlanned, type ResolvedItem } from "@shared/lib/taco-match";
import { usePlannedMealLog } from "@/components/dieta/use-planned-meal";
import { webAttrs } from "@/components/refeicao/web-a11y";
import { AppText, Dial } from "@/components/ui";
import { ClothStripes } from "@/components/ui/cloth-stripes";
import { FoodArt } from "@/components/ui/food-art";
import { Phosphor } from "@/components/ui/icons";
import { selectionHaptic } from "@/lib/haptics";
import { useApp } from "@/state/app-context";
import { makeStyles, useThemeColors } from "@/theme/theme";
import { fontSize, mixColors } from "@/theme/tokens";
import { SquareButton } from "./square-button";

type OptionsBlock = Extract<ChatBlock, { tipo: "opcoes_refeicao" }>;

const PAGE_PADDING = 16;
const CLOTH_HEIGHT = 292;
/** Um prato por passo da roda; o vizinho aparece na borda da tela. */
const SLIDE = 260;
const PLATE = 204;
const RIM_INSET = 20;
const SHADE = 8;
const RING = { size: 280, stroke: 5, track: 0.6 } as const;
const artSize = (count: number) => (count === 1 ? 92 : count > 3 ? 44 : 56);
/** O desenho cresce com a porção: 100% na porção inteira. */
const artScale = (portion: number) => 0.72 + 0.28 * portion;
const GROW_MS = 200;
const EASE = cubicBezier(0.16, 1, 0.3, 1);

/** O que o agente considerou (só dados locais), acima dos pratos. */
function Considered({ allergyDetails }: { allergyDetails: string }) {
  const styles = useStyles();
  const colors = useThemeColors();
  const chips = consideredChips({ allergyDetails, kcalGoal: null });
  if (!chips.length) return null;
  return (
    <View role="list" aria-label="O que considerei" style={styles.considered}>
      {chips.map((chip) => (
        <View key={chip.text} role="listitem" style={styles.consideredChip}>
          <Phosphor name="prohibit" size={18} color={colors.muted} />
          <AppText size={fontSize.base} color={colors.muted}>
            {chip.text}
          </AppText>
        </View>
      ))}
    </View>
  );
}

/** Um prato da roda: os alimentos desenhados e, no verso, o nome e quanto de cada um. */
function TurnPlate({
  option,
  resolved,
  meal,
  portion,
  sensitive,
  isSelected,
  isOpen,
  onPress,
}: {
  option: MealOption;
  resolved: readonly ResolvedItem[];
  meal: string;
  portion: number;
  sensitive: boolean;
  isSelected: boolean;
  isOpen: boolean;
  onPress: () => void;
}) {
  const styles = useStyles();
  const colors = useThemeColors();
  const isReduced = useReducedMotion();
  const arts = turnArts(option, resolved, meal);
  const lines = turnLines(portionItems(resolved, portion), sensitive);
  const spoken = lines.map(({ name, amount }) => (amount ? `${name}, ${amount}` : name)).join("; ");
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${option.nome}: ${spoken}`}
      accessibilityState={{ selected: isSelected, expanded: isSelected ? isOpen : undefined }}
      {...webAttrs({ "aria-current": isSelected || undefined, "aria-expanded": isSelected ? isOpen : undefined })}
      onPress={onPress}
      testID="turn-plate"
      style={styles.plate}
    >
      <View pointerEvents="none" collapsable={false} style={styles.rim} />
      {isOpen ? (
        <View style={styles.lines} testID="turn-lines">
          {lines.map(({ name, amount }) => (
            <View key={name} style={styles.line}>
              <AppText size={fontSize.sm} color={colors.plateInk} numberOfLines={1} lineHeight={fontSize.sm * 1.3} style={styles.lineName}>
                {name}
              </AppText>
              {amount && (
                <AppText size={fontSize.sm} color={colors.plateInk2} lineHeight={fontSize.sm * 1.3} style={styles.tabular}>
                  {amount}
                </AppText>
              )}
            </View>
          ))}
        </View>
      ) : (
        <View style={styles.arts}>
          {arts.map((art) => (
            <Animated.View
              key={art}
              style={{
                transform: [{ scale: artScale(portion) }],
                transitionProperty: "transform",
                transitionDuration: isReduced ? 0 : GROW_MS,
                transitionTimingFunction: EASE,
              }}
            >
              <FoodArt art={art} size={artSize(arts.length)} />
            </Animated.View>
          ))}
        </View>
      )}
    </Pressable>
  );
}

/** Um dado do prato: o ícone e o número à vista, a frase inteira para o leitor de tela. */
function Fact({ icon, text, spoken }: { icon: PhosphorName; text: string; spoken: string }) {
  const styles = useStyles();
  const colors = useThemeColors();
  return (
    <View role="listitem" accessible accessibilityLabel={spoken} style={styles.fact}>
      <Phosphor name={icon} size={22} color={colors.text} />
      <AppText size={fontSize.lg} style={styles.tabular}>
        {text}
      </AppText>
    </View>
  );
}

/**
 * As opções de refeição do agente num prato sobre o pano (MealTurn do web): passar para o lado troca a opção, girar a
 * borda muda a porção e tocar no prato vira para os alimentos e as quantidades. "Registrar" grava agora, com Desfazer;
 * quando falta um alimento na tabela ou há possível alérgeno, abre Registrar refeição para conferir. Números só da
 * tabela de alimentos; perfil sensível vê o prato, sem números nem anel.
 */
export function MealTurn({ block, sensitive }: { block: OptionsBlock; sensitive: boolean }) {
  const styles = useStyles();
  const colors = useThemeColors();
  const width = useWindowDimensions().width;
  const isReduced = useReducedMotion();
  const { state, commit, notify } = useApp();
  const log = usePlannedMealLog();
  const track = useRef<ScrollView>(null);
  const [index, setIndex] = useState(0);
  const [portion, setPortion] = useState(1);
  const [isOpen, setOpen] = useState(false);
  const [loggedId, setLoggedId] = useState<string | null>(null);
  const [isBusy, setBusy] = useState(false);
  const busy = useRef(false);
  const profile = state.profile!;
  const today = localDate();
  const { hideCalories, allergyDetails } = profile;
  const plates = useMemo(
    () => block.opcoes.map((option) => resolvePlanned(option.itens, { allergyDetails })),
    [block.opcoes, allergyDetails],
  );
  const last = block.opcoes.length - 1;
  const at = Math.min(index, last);
  const option = block.opcoes[at]!;
  const resolved = plates[at]!;
  const items = portionItems(resolved, portion);
  const facts = turnFacts(resolved, portion, { sensitive, hideCalories });
  const allergens = turnAllergens(resolved);
  const groups = sensitive ? plateGroups(resolved) : [];
  const isLogged = loggedId !== null && state.diary.some((entry) => entry.id === loggedId);
  const goal = hideCalories || isCalmOn(profile, today) ? null : dailyTargets(state, today).calories;
  const left = goal ? goal - totalsFor(state.diary, today).calories : null;
  const rest = isLogged ? null : turnLeft(facts.kcal, left);
  const saveItems = plannedPreset(block.refeicao, resolvePlanned(items, { allergyDetails })).items;
  const approx = facts.isPartial ? "≈ " : "";
  const about = facts.isPartial ? "cerca de " : "";

  const select = (next: number) => {
    if (next === at) return;
    selectionHaptic();
    setIndex(next);
    setOpen(false);
    setLoggedId(null);
  };
  const goTo = (next: number) => track.current?.scrollTo({ x: Math.min(last, Math.max(0, next)) * SLIDE, animated: !isReduced });
  const onScroll = (event: NativeSyntheticEvent<NativeScrollEvent>) =>
    select(Math.min(last, Math.max(0, Math.round(event.nativeEvent.contentOffset.x / SLIDE))));
  /** Um toque por vez: o segundo, no mesmo instante, não grava de novo. */
  const once = async (action: () => Promise<void>) => {
    if (busy.current) return;
    busy.current = true;
    setBusy(true);
    try {
      await action();
    } finally {
      busy.current = false;
      setBusy(false);
    }
  };
  const register = () => {
    if (isLogged) return;
    void once(async () =>
      setLoggedId(await log(block.refeicao, items, (time) => `Refeição registrada: ${block.refeicao}, hoje às ${time}.`)),
    );
  };
  const save = () =>
    once(async () => {
      const input = { id: uid(), name: option.nome, categoryTag: block.refeicao, items: saveItems };
      try {
        saveMealFavorite(state, input);
      } catch (error) {
        notify((error as Error).message, "warning");
        return;
      }
      await commit((s) => saveMealFavorite(s, input), "Salvo em Seus pratos.", {
        label: "Desfazer",
        onAction: () =>
          void commit((s) => ({ ...s, savedMeals: s.savedMeals.filter((meal) => meal.id !== input.id) }), "Removido de Seus pratos."),
      });
    });

  return (
    <View role="group" accessibilityLabel={optionsTitle(block)} testID="meal-options">
      <Considered allergyDetails={allergyDetails} />
      <View style={styles.cloth}>
        <ClothStripes width={width} />
        <ScrollView
          ref={track}
          horizontal
          scrollEnabled={last > 0}
          showsHorizontalScrollIndicator={false}
          snapToInterval={SLIDE}
          disableIntervalMomentum
          decelerationRate="fast"
          scrollEventThrottle={16}
          onScroll={onScroll}
          contentContainerStyle={{ paddingHorizontal: (width - SLIDE) / 2 }}
          testID="turn-track"
        >
          {block.opcoes.map((item, i) => (
            <View key={`${item.nome}-${i}`} style={styles.slide}>
              <TurnPlate
                option={item}
                resolved={plates[i]!}
                meal={block.refeicao}
                portion={portion}
                sensitive={sensitive}
                isSelected={i === at}
                isOpen={i === at && isOpen}
                onPress={() => (i === at ? setOpen(!isOpen) : goTo(i))}
              />
            </View>
          ))}
        </ScrollView>
        {/* O anel fica por cima do prato do meio: só a alça recebe o toque, o resto passa para a roda de pratos. */}
        {!sensitive && (
          <View pointerEvents="box-none" style={styles.ring}>
            <Dial
              value={portion}
              {...TURN_PORTION}
              label={`Porção de ${option.nome}`}
              text={portionLabel(portion)}
              color={colors.tomato}
              trackColor={mixColors(colors.plate, colors.tableCloth, RING.track)}
              stroke={RING.stroke}
              size={RING.size}
              onChange={setPortion}
            />
          </View>
        )}
      </View>
      <View style={styles.title}>
        <AppText size={fontSize["2xl"]} heading style={styles.name} testID="turn-name">
          {option.nome}
        </AppText>
        {!sensitive && (
          <AppText size={fontSize.lg} color={colors.muted} style={styles.portion}>
            {portionLabel(portion)}
          </AppText>
        )}
      </View>
      <View role="list" style={styles.facts} testID={facts.kcal !== null || facts.protein !== null ? "macro-estimate" : undefined}>
        {facts.kcal !== null && (
          <Fact icon="fireSimple" text={`${approx}${fmtNumber(facts.kcal)}`} spoken={`Estimativa ${facts.source}: ${about}${fmtNumber(facts.kcal)} kcal`} />
        )}
        {facts.protein !== null && (
          <Fact icon="egg" text={`${approx}${fmtNumber(facts.protein)} g`} spoken={`${about}${fmtNumber(facts.protein)} g de proteína`} />
        )}
        {groups.length > 0 && (
          <View role="listitem" style={styles.groups}>
            <AppText size={fontSize.lg}>{plateLabel(groups)}</AppText>
          </View>
        )}
        {option.minutos !== null && <Fact icon="timer" text={`${option.minutos} min`} spoken={`Preparo de cerca de ${option.minutos} min`} />}
        {rest && (
          <View role="listitem" style={styles.left}>
            <AppText size={fontSize.lg} color={colors.muted} style={styles.tabular} testID="turn-left">
              {rest}
            </AppText>
          </View>
        )}
      </View>
      {allergens.length > 0 && (
        <View style={styles.allergen}>
          <Phosphor name="warning" size={22} color={colors.tomato} />
          <AppText size={fontSize.md} style={styles.allergenText}>
            {`Possível alérgeno: ${allergens.join(", ")}`}
          </AppText>
        </View>
      )}
      <View style={styles.actions}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${isLogged ? "Registrado" : "Registrar"} ${mealPrep(block.refeicao)}: ${option.nome}`}
          accessibilityState={{ disabled: isLogged || isBusy, busy: isBusy }}
          aria-disabled={isLogged || isBusy}
          onPress={register}
          style={({ pressed }) => [styles.register, isLogged && styles.registered, pressed && !isLogged && styles.pressed]}
        >
          {isLogged && <Phosphor name="check" size={22} color={colors.text} />}
          <AppText size={fontSize.lg} color={isLogged ? colors.text : colors.onAction} numberOfLines={1}>
            {isLogged ? "Registrado" : "Registrar"}
          </AppText>
        </Pressable>
        {saveItems.length > 0 && <SquareButton icon="bookmarkSimple" label={`Salvar ${option.nome} em Seus pratos`} isBusy={isBusy} onPress={() => void save()} />}
        {last > 0 && (
          <>
            <SquareButton icon="caretLeft" label="Prato anterior" isDisabled={at === 0} onPress={() => goTo(at - 1)} />
            <SquareButton icon="caretRight" label="Próximo prato" isDisabled={at === last} onPress={() => goTo(at + 1)} />
          </>
        )}
      </View>
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  considered: { flexDirection: "row", flexWrap: "wrap", rowGap: 4, columnGap: 16, marginBottom: 10 },
  consideredChip: { flexDirection: "row", alignItems: "center", gap: 6, minHeight: 24 },
  cloth: { height: CLOTH_HEIGHT, marginHorizontal: -PAGE_PADDING, overflow: "hidden", backgroundColor: colors.tableCloth },
  slide: { width: SLIDE, height: CLOTH_HEIGHT, alignItems: "center", justifyContent: "center" },
  plate: {
    width: PLATE,
    height: PLATE,
    borderRadius: PLATE / 2,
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
  arts: { width: 136, flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "center", gap: 2 },
  lines: { width: 142, gap: 3 },
  line: { flexDirection: "row", justifyContent: "space-between", gap: 8 },
  lineName: { flexShrink: 1 },
  ring: { position: "absolute", top: 0, right: 0, bottom: 0, left: 0, alignItems: "center", justifyContent: "center" },
  title: { flexDirection: "row", alignItems: "baseline", justifyContent: "space-between", gap: 12, marginTop: 16 },
  name: { flex: 1, minWidth: 0 },
  portion: { flexShrink: 0 },
  facts: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", rowGap: 4, columnGap: 18, marginTop: 8 },
  fact: { flexDirection: "row", alignItems: "center", gap: 5 },
  groups: { maxWidth: "100%" },
  left: { marginLeft: "auto" },
  allergen: { flexDirection: "row", alignItems: "center", gap: 8, marginTop: 10 },
  allergenText: { flex: 1, minWidth: 0 },
  actions: { flexDirection: "row", gap: 8, marginTop: 14 },
  register: {
    flex: 1,
    minWidth: 0,
    minHeight: 48,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    borderRadius: 14,
    backgroundColor: colors.action,
  },
  registered: { backgroundColor: colors.wash },
  pressed: { transform: [{ scale: 0.98 }] },
  tabular: { fontVariant: ["tabular-nums"] },
}));
