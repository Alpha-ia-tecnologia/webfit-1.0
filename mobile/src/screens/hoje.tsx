import { useFocusEffect, useIsFocused, useRouter } from "expo-router";
import { useCallback, useMemo, useRef, useState, type ReactNode } from "react";
import { BackHandler, Platform, Pressable, ScrollView, useWindowDimensions, View } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import { useReducedMotion } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { activityCard, showsActivity } from "@shared/lib/activity";
import { dayRings } from "@shared/lib/agent-day";
import * as understand from "@shared/lib/chat-understand";
import { isCalmOn, type InsightSheetAction } from "@shared/lib/day";
import { nextMetric, plateMetrics, plateReadout, type PlateMetric } from "@shared/lib/day-plate";
import { pendingMealSlots } from "@shared/lib/diary-day";
import { isDietPlanStale } from "@shared/lib/diet";
import { dailyTargets, localDate, localTime, totalsFor, uid } from "@shared/lib/domain";
import { stageTrend, weightReadout } from "@shared/lib/evolution-stage";
import { fmtNumber } from "@shared/lib/format";
import { guideTalk, todayInsight } from "@shared/lib/guide";
import { parseHomeLayout, type HomeSectionKey } from "@shared/lib/home-layout";
import { homeTools, type HomeToolKey } from "@shared/lib/home-tools";
import { calorieGoals } from "@shared/lib/macro-ring";
import { mealSchedule } from "@shared/lib/meal-schedule";
import { defaultMealCategory } from "@shared/lib/meals";
import {
  dayThread,
  goalEffect,
  goalRim,
  tableIdeas,
  tableOrbs,
  weekPlates,
  type TableMode,
  type TableOrb,
  type ThreadItem,
} from "@shared/lib/one-table";
import { tableAt } from "@shared/lib/plate";
import { dismissSignal } from "@shared/lib/signals";
import { bodyNumbers, commitManualGoals } from "@shared/lib/space";
import { tableDock, tableSay, type TableAct } from "@shared/lib/table-voice";
import { injectionCardModel, shouldShowTreatment } from "@shared/lib/treatment";
import { expiringSoon } from "@shared/lib/use-first";
import { useReaction, wasTold } from "@shared/lib/use-guide";
import { useInlineUndo } from "@shared/lib/use-inline-undo";
import { useTable } from "@shared/lib/use-table";
import { useTableTalk } from "@shared/lib/use-table-talk";
import { QUICK_WATER_ML, waterOfGoal } from "@shared/lib/water-entry";
import { isRecapDay, weekRecap } from "@shared/lib/week-recap";
import { canCelebrate } from "@shared/lib/wellbeing";
import { habitSchema, type HabitItem } from "@shared/types";
import { KeyboardRoom } from "@/components/ui/keyboard-room";
import { DayRings } from "@/components/agente/agent-header";
import { useSpokenReplies } from "@/components/agente/use-spoken-replies";
import { useVoice } from "@/components/agente/use-voice";
import { ActivitySheet } from "@/components/hoje/activity-sheet";
import { BalanceExplain } from "@/components/hoje/balance-explain";
import { Balloon, BalloonPlace, Replies, Thinking } from "@/components/hoje/balloon";
import { Deals } from "@/components/hoje/deals";
import { HomeLayoutSheet } from "@/components/hoje/home-layout-sheet";
import { HomeTools } from "@/components/hoje/home-tools";
import { NextStepCard } from "@/components/hoje/next-step-card";
import { OpenAsk } from "@/components/hoje/open-ask";
import { PenSheet } from "@/components/hoje/pen-sheet";
import { RestFoot } from "@/components/hoje/rest-foot";
import { StartCard } from "@/components/hoje/start-card";
import { ConfirmDoseSheet, recipeDose } from "@/components/injecao/confirm-dose-sheet";
import { recipeInput, useInjectionSave, type InjectionWhen } from "@/components/injecao/use-injection-save";
import { AppHeader } from "@/components/layout/app-header";
import { DayThread } from "@/components/mesa/day-thread";
import { Dock, DockInput, useDockSize } from "@/components/mesa/dock";
import { measureBox, useFlights } from "@/components/mesa/flight";
import { GoalScene } from "@/components/mesa/goal-scene";
import { IdeasScene } from "@/components/mesa/ideas-scene";
import { MealPlate, PlateCopy } from "@/components/mesa/meal-plate";
import { Orbs } from "@/components/mesa/orbs";
import { plateBox, stageOf, type Box } from "@/components/mesa/stage";
import { useTableSupply } from "@/components/mesa/use-table-supply";
import { CupCopy, WaterCup } from "@/components/mesa/water-cup";
import { WeekScene } from "@/components/mesa/week-scene";
import { WeightScene } from "@/components/mesa/weight-scene";
import { QuickEntryForm } from "@/components/quick/quick-entry-form";
import { srOnly, webAttrs } from "@/components/refeicao/web-a11y";
import { WeekStories } from "@/components/semana/week-stories";
import { AppText, Sheet } from "@/components/ui";
import { ClothStripes } from "@/components/ui/cloth-stripes";
import { Phosphor } from "@/components/ui/icons";
import { espacoFrontHref, espacoHref } from "@/lib/espaco-link";
import { focusNode } from "@/lib/focus";
import { selectionHaptic } from "@/lib/haptics";
import { MEAL_PHOTO_MAX_BYTES, pickPhoto } from "@/lib/storage";
import { useTimeouts } from "@/lib/timeouts";
import { useApp } from "@/state/app-context";
import { useDiaryActions } from "@/state/use-diary-actions";
import { LookProvider, makeStyles, useThemeColors } from "@/theme/theme";
import { fontSize } from "@/theme/tokens";

/** O painel some com esmaecimento (~0,3 s): o foco volta ao ícone da caneta depois dele. */
const SHEET_FADE_MS = 350;
/** Um alimento que acabou de sair de algum lugar da tela ainda está voando até o prato. */
const FLYING_MS = 2500;
const TOAST_GAP = 10;
/** Altura da mesa antes da primeira medida. */
const FIRST_HEIGHT = 420;
/** Quanto puxar a alça para cima abre a gaveta. */
const PULL = 18;
const load = () => Promise.resolve(understand);

type SheetKind = "water" | "mood" | "explain" | "layout" | "activity" | "pen" | "dose" | "week" | "rest";

/** O Hoje sobre a mesa: a cor do jogo americano muda com a hora. */
export function HojeScreen() {
  const { clock } = useApp();
  return (
    <LookProvider look={tableAt(localTime(clock))}>
      <OneTable />
    </LookProvider>
  );
}

/**
 * Uma mesa só (ScreenHoje do web): o agente fala, a pessoa responde tocando, falando ou escrevendo, e o prato vira a
 * semana, a curva do peso, a meta ou as ideias sem trocar de tela. O resto do dia fica na gaveta de baixo.
 */
function OneTable() {
  const styles = useStyles();
  const colors = useThemeColors();
  const {
    state,
    clock,
    setDate,
    commit,
    notify,
    editMeal,
    openInjection,
    openQuick,
    setQuickOpen,
    askAgent,
    dietBusy,
    aiReady,
    aiBusy,
    aiRequest,
    unread,
    setToastBottom,
    toast,
    closeToast,
    setToastInline,
  } = useApp();
  const actions = useDiaryActions();
  const router = useRouter();
  const isReduced = useReducedMotion();
  const p = state.profile!;
  const firstName = p.name.trim().split(/\s+/)[0] ?? "";
  const today = localDate();
  const now = localTime(clock);
  const goals = dailyTargets(state, today, today);
  const totals = totalsFor(state.diary, today);
  const [sheet, setSheet] = useState<SheetKind | null>(null);
  const root = useRef<View>(null);
  const stageView = useRef<View>(null);
  const cup = useRef<View>(null);
  const lastPoint = useRef<View>(null);
  const handle = useRef<View>(null);
  // Foco depois do fade da folha: cancelado se a tela sair antes.
  const later = useTimeouts();
  const closeSheet = () => setSheet(null);
  const afterSheet = useRef<(() => void) | null>(null);
  /** Fecha a folha e segue: no iOS, só depois de ela sair (ele não abre outra com uma ainda na tela). */
  const closeThen = (run: () => void) => {
    closeSheet();
    if (Platform.OS === "ios") afterSheet.current = run;
    else run();
  };
  const runAfterSheet = () => {
    const run = afterSheet.current;
    afterSheet.current = null;
    run?.();
  };
  const meals = state.diary
    .filter((e) => e.date === today && e.type === "refeicao")
    .sort((a, b) => a.time.localeCompare(b.time));
  const habits = state.habits.filter((h) => h.createdDate <= today);
  const latestMood =
    state.diary
      .filter((e) => e.date === today && e.type === "bem_estar")
      .sort((a, b) => b.time.localeCompare(a.time))[0] ?? null;

  /* ---------- a fala do dia ---------- */
  const isDayBlank = !state.diary.some((e) => e.date === today);
  // A única voz proativa do Hoje: junta recado do dia, alerta da caneta, sinais e ajuste da meta.
  const insight = todayInsight(state, clock);
  const mealNow = defaultMealCategory(now, p);
  const hasPlan = Boolean(state.dietPlan?.structured) && !dietBusy && !isDietPlanStale(state.dietPlan!, p);
  const nextSlot = hasPlan ? (pendingMealSlots(meals, p, now)[0]?.category ?? null) : null;
  /** A refeição que o prato monta agora: os alimentos em volta são os de costume nela. */
  const [openCategory, setOpenCategory] = useState<string | null>(null);
  const supply = useTableSupply(openCategory ?? mealNow, nextSlot);
  const planned = supply.offer;
  const talk = guideTalk({ insight, profile: p, time: now, isBlank: isDayBlank, firstName, mealCategory: mealNow, menu: planned });
  // Logo depois de um registro, o agente comenta; passados alguns segundos, volta ao que vem agora.
  const reaction = useReaction(state, clock);
  const voice = reaction ?? talk;
  const [spoken, setSpoken] = useState<string | null>(null);
  const isSpoken = isReduced || spoken === talk.key || wasTold(talk.key);

  /* ---------- a mesa ---------- */
  const offersPlan = !!planned && talk.replies.some(({ kind }) => kind === "eat");
  const table = useTable({ state, commit, notify, offer: offersPlan ? planned : null });
  const undo = useInlineUndo({ toast, toldKey: reaction?.key ?? table.note?.key ?? null, isActive: useIsFocused(), setToastInline });
  const { mode, setNote, isOpen, isGhost } = table;
  if (openCategory !== (isOpen ? table.category : null)) setOpenCategory(isOpen ? table.category : null);
  const orbCategory = isOpen ? table.category : mealNow;
  const window = useWindowDimensions();
  const [size, setSize] = useState({ width: window.width, height: FIRST_HEIGHT });
  const stage = stageOf(size.width, size.height);
  const hidesEnergy = p.hideCalories;
  const hideBody = bodyNumbers(p, today) === "hidden";
  const metrics = plateMetrics(hidesEnergy);
  const [pickedMetric, setMetric] = useState<PlateMetric>("calories");
  const metric = metrics.includes(pickedMetric) ? pickedMetric : metrics[0]!;
  const readout = plateReadout({ metric, totals, goals, meals: { done: meals.length, total: mealSchedule(p).length }, isToday: true });
  const orbs = useMemo(
    () => tableOrbs(state.diary, orbCategory, today, supply.category === orbCategory ? supply.starters : []),
    [state.diary, orbCategory, today, supply],
  );
  const thread = useMemo(() => dayThread(state.diary, today), [state.diary, today]);
  const [pickedPoint, setPickedPoint] = useState<string | null>(null);

  /* ---------- de onde cada alimento veio e para onde vai ---------- */
  const { fly, layer } = useFlights(root);
  const landing = () => measureBox(lastPoint);
  const origins = useRef(new Map<string, { box: Box; at: number }>());
  const heardFrom = useRef<{ box: Box; at: number } | null>(null);
  const originOf = (id: string) => {
    const from = origins.current.get(id) ?? heardFrom.current;
    return from && Date.now() - from.at < FLYING_MS ? from.box : undefined;
  };
  const addOrb = (orb: TableOrb, box: Box) => {
    selectionHaptic();
    origins.current.set(orb.food.id, { box, at: Date.now() });
    table.add(orb.food, orb.grams);
  };
  const searchFood = () => {
    const items = isGhost ? [] : table.items.map(({ food, grams }) => ({ food, grams }));
    setDate(today);
    editMeal(null, { category: table.category, ...(items.length ? { items } : {}) });
    if (items.length) table.drop();
  };

  /* ---------- o prato muda de forma ---------- */
  /** Onde está a forma de agora, para a próxima sair dela. */
  const shape = useRef<Box | null>(null);
  const [from, setFrom] = useState<Box | null>(null);
  const [weekDay, setWeekDay] = useState(6);
  const [weightDay, setWeightDay] = useState(today);
  const [idea, setIdea] = useState(0);
  const [aim, setAim] = useState<number | null>(null);
  const go = (next: TableMode) => {
    if (next === mode) return;
    setFrom(mode === "mesa" || mode === "meta" ? plateBox(stage) : shape.current);
    setPickedPoint(null);
    setAim(null);
    setIdea(0);
    setWeekDay(6);
    setWeightDay(today);
    table.setMode(next);
  };
  const ideas = useMemo(
    () => tableIdeas(state, supply.ideas[0]?.category ?? mealNow, today, supply.ideas),
    [state, supply, mealNow, today],
  );
  const plates = useMemo(() => weekPlates(state, today), [state, today]);
  const points = useMemo(() => stageTrend(state), [state]);
  // Com uma pesagem só (a da anamnese) não há curva a mostrar: o botão leva à semana, e a balança convida à próxima.
  const hasCurve = points.length > 1;
  const weight = hideBody ? null : weightReadout({ points, date: weightDay, today, calm: isCalmOn(p, today) });
  const rim = goalRim(p, today);
  const target = aim ?? rim?.value ?? 0;

  /* ---------- falar e escrever ---------- */
  const canAskAi = p.consentAi && aiReady && !aiBusy;
  const spokenReplies = useSpokenReplies();
  const { hush } = spokenReplies;
  const { send, isSending } = useTableTalk({
    commit,
    notify,
    canAskAi,
    aiRequest,
    load,
    hide: { calories: hidesEnergy, body: hideBody },
  });
  const [typed, setTyped] = useState<string | null>(null);
  const [needsAi, setNeedsAi] = useState(false);
  const tell = async (text: string, isVoice: boolean) => {
    // As palavras estão embaixo do pano; o campo de escrever, logo depois dele.
    const box: Box = { x: stage.width / 2, y: stage.height + (isVoice ? -36 : 50), size: 40 };
    go("mesa");
    setNote(null);
    setNeedsAi(false);
    if (!isVoice) setTyped(null);
    heardFrom.current = { box, at: Date.now() };
    const said = await send(text, isVoice);
    if (heardFrom.current) heardFrom.current.at = Date.now();
    if (said?.kind === "needs-ai") {
      setTyped(text);
      setNeedsAi(true);
      return;
    }
    if (!said?.say) return;
    setNote({ key: `resposta:${Date.now()}`, text: said.say.text, hasMore: said.say.hasMore });
    spokenReplies.say(said.say.text);
  };
  const mic = useVoice({
    onSaid: (text) => void tell(text, true),
    onPart: setTyped,
    onError: (message) => notify(message, "info"),
  });
  const { cancel: cancelVoice } = mic;
  const listen = () => {
    selectionHaptic();
    hush();
    setTyped(null);
    setPickedPoint(null);
    go("mesa");
    void mic.start();
  };
  const takePhoto = async () => {
    try {
      const picked = await pickPhoto("camera", MEAL_PHOTO_MAX_BYTES);
      if (!picked) return;
      setDate(today);
      editMeal(null, { photo: picked.dataUrl, analyze: true });
    } catch (error) {
      notify(error instanceof Error ? error.message : "Não foi possível anexar a foto.", "warning");
    }
  };

  // Voltar ao Hoje mostra sempre o dia de hoje, como no web; saindo, o agente para de ouvir e de falar.
  const dockSize = useDockSize();
  const toastBottom = dockSize.dock + useSafeAreaInsets().bottom + TOAST_GAP;
  useFocusEffect(
    useCallback(() => {
      setDate(localDate());
      setToastBottom(toastBottom);
      return () => {
        setToastBottom(null);
        cancelVoice();
        hush();
      };
    }, [setDate, setToastBottom, toastBottom, cancelVoice, hush]),
  );
  /* ---------- anotar ---------- */
  const isFluidRestricted = p.fluidRestriction === "sim";
  const addWater = async (ml: number) => {
    const start = await measureBox(cup);
    setPickedPoint(null);
    setNote(null);
    if (await actions.addWater(ml, today)) void fly(<CupCopy size={start?.size ?? 0} />, start, landing);
  };
  const openWater = () => {
    setDate(today);
    setSheet("water");
  };
  const openMood = () => {
    setDate(today);
    setSheet("mood");
  };
  const addMeal = (category?: string) => {
    setDate(today);
    editMeal(null, category ? { category } : undefined);
  };
  const keepMeal = async () => {
    selectionHaptic();
    const plate = plateBox(stage);
    const cloth = await measureBox(stageView);
    const start = cloth && {
      x: cloth.x - stage.width / 2 + plate.x,
      y: cloth.y - stage.height / 2 + plate.y,
      size: plate.size,
    };
    const copy = <PlateCopy items={table.items} category={table.category} size={plate.size} />;
    if (await table.keep()) void fly(copy, start, landing);
  };
  const keepGoal = async () => {
    if (!rim || aim === null) return;
    if (await commitManualGoals(commit, calorieGoals(p, aim), "Meta atualizada.")) go("mesa");
  };
  const resetGoal = async () => {
    const auto = { manualCalories: null, manualProtein: null, manualCarbs: null, manualFat: null };
    if (await commitManualGoals(commit, auto, "Meta da anamnese de volta.")) setAim(null);
  };
  const keepIdea = () => {
    const chosen = ideas[idea];
    if (!chosen) return;
    table.place(chosen.items, chosen.category);
    go("mesa");
  };

  /* ---------- o balão ---------- */
  /** Motivos do dia em branco: recado, alerta, sinais e ajuste. */
  const blankChips = [...(insight.titleChip ? [insight.titleChip] : []), ...insight.chipItems].filter((chip) => chip.sheet);
  /** Ação de uma folha: pergunta pronta, abrir a conversa ou "Como calculamos". */
  const runSheetAction = (action: InsightSheetAction) => {
    if (action.kind === "agent") askAgent(action.prompt);
    else if (action.kind === "chat") router.push("/agente");
    else setSheet("explain");
  };
  const dismissInsight = (key: string) => void commit((s) => dismissSignal(s, key, today));

  /* ---------- combinados ---------- */
  const toggleHabit = (id: string) =>
    commit((s) => ({
      ...s,
      habits: s.habits.map((item) =>
        item.id === id
          ? {
              ...item,
              completedDates: item.completedDates.includes(today)
                ? item.completedDates.filter((d) => d !== today)
                : [...item.completedDates, today],
            }
          : item,
      ),
    }));
  /** "Desfazer" devolve o combinado como estava no momento da exclusão (lido dentro do commit). */
  const removeHabit = (habit: HabitItem) => {
    let removed: HabitItem | null = null;
    void commit(
      (s) => {
        removed = s.habits.find((item) => item.id === habit.id) ?? null;
        return removed ? { ...s, habits: s.habits.filter((item) => item.id !== habit.id) } : s;
      },
      "Combinado excluído.",
      {
        label: "Desfazer",
        onAction: () =>
          void commit(
            (s) => (!removed || s.habits.some((h) => h.id === habit.id) ? s : { ...s, habits: [...s.habits, removed] }),
            "Combinado restaurado.",
          ),
      },
    );
  };
  const createHabit = async (title: string, time: string) => {
    const result = habitSchema.safeParse({ id: uid(), title, timeOfDay: time, createdDate: today, completedDates: [] });
    if (!result.success) {
      notify("Confira o nome e o horário do combinado.", "warning");
      return false;
    }
    return commit((s) => ({ ...s, habits: [...s.habits, result.data] }), "Combinado criado.", {
      label: "Desfazer",
      onAction: () =>
        void commit((s) => ({ ...s, habits: s.habits.filter((h) => h.id !== result.data.id) }), "Combinado desfeito."),
    });
  };
  const runInsight = () => {
    const action = insight.action;
    if (!action) return;
    if (action.kind === "water") void addWater(action.ml);
    else if (action.kind === "meal") editMeal(null);
    else if (action.kind === "habit") void toggleHabit(action.habitId);
    else if (action.kind === "chat") router.push("/agente");
    else askAgent(insight.prompt);
  };

  /* ---------- os atalhos ---------- */
  const injectionModel = injectionCardModel(p, state.injections, today);
  const doseRecipe = injectionModel.recipe;
  const showsInjections = shouldShowTreatment(p, state.injections);
  const { save: saveInjection, isBusy: isSavingInjection } = useInjectionSave();
  /** "Registrar aplicação" no dia estimado: confirma na folha e fica no Hoje, com "Desfazer". */
  const registerInjection = async (when: InjectionWhen) => {
    if (!doseRecipe) return;
    const saved = await saveInjection(recipeInput(doseRecipe, when, state.userId), { editing: false, stay: true });
    if (!saved) return;
    closeSheet();
    // O ícone da caneta ficou na gaveta, já fechada: o foco volta para a alça dela.
    const focusHandle = () => focusNode(handle.current);
    requestAnimationFrame(focusHandle);
    later(focusHandle, SHEET_FADE_MS);
  };
  const hasActivity = showsActivity(p, today);
  const { reading, label: watchLabel } = activityCard(state.activityReadings, today);
  const recap = useMemo(() => (isRecapDay(today) ? weekRecap(state, today) : null), [state, today]);
  const soon = expiringSoon(state.pantry, today).length;
  const visible = parseHomeLayout(p.homeLayout)
    .filter((section) => !section.isHidden)
    .map((section) => section.key);
  const tools = homeTools({
    sections: visible,
    activity: hasActivity ? { kcal: reading?.activeKcal ?? null, spoken: watchLabel } : null,
    injection: showsInjections ? injectionModel : null,
    soon,
    diet: dietBusy ? "busy" : !state.dietPlan ? "none" : isDietPlanStale(state.dietPlan, p) ? "stale" : "ready",
    week: recap?.week.label ?? null,
  });
  const toolAction: Record<HomeToolKey, () => void> = {
    activity: () => closeThen(() => setSheet("activity")),
    injection: () => closeThen(() => setSheet("pen")),
    pantry: () => closeThen(() => router.push(soon ? { pathname: "/despensa", params: { secao: "usar-primeiro" } } : "/despensa")),
    diet: () => closeThen(() => router.push("/dieta")),
    mood: () => closeThen(openMood),
    week: () => closeThen(() => setSheet("week")),
  };
  /** Não se aplicam a este perfil: ficam fora da tela e de "Editar Hoje". */
  const unavailable: HomeSectionKey[] = [
    ...(hasActivity ? [] : (["activity"] as const)),
    ...(showsInjections ? [] : (["injection"] as const)),
  ];
  const deals = visible.includes("habits") && (
    <Deals
      key="deals"
      habits={habits}
      day={today}
      isToday
      isCalm={isCalmOn(p, today)}
      canCelebrate={canCelebrate(p)}
      onToggle={(id) => void toggleHabit(id)}
      onCreate={createHabit}
      onRemove={removeHabit}
    />
  );
  const toolRow = <HomeTools key="tools" tools={tools} onOpen={(key) => toolAction[key]()} />;
  const isDealsFirst =
    visible.findIndex((key) => key === "habits") <= visible.findIndex((key) => tools.some((tool) => tool.key === key));

  /* ---------- o que o balão diz agora e a barra ---------- */
  const openDay = (date: string) => {
    setDate(date);
    router.navigate("/diario");
  };
  const point = thread.find(({ key }) => key === pickedPoint) ?? null;
  const pickPoint = (item: ThreadItem) => {
    selectionHaptic();
    go("mesa");
    setNote(null);
    setPickedPoint(item.key === pickedPoint ? null : item.key);
  };
  const undoLast = () => {
    undo!.action!.onAction();
    closeToast();
  };
  const say = tableSay({
    profile: p,
    today,
    mode,
    table,
    isListening: mic.isListening,
    aiGap: needsAi ? (!p.consentAi ? "consent" : !aiReady ? "server" : "busy") : null,
    plate: plates[weekDay]!,
    weight,
    rim,
    aim,
    idea: ideas[idea] ?? null,
    point,
  });
  const dock = tableDock({
    mode,
    table,
    mic,
    isSending,
    isAimed: rim !== null && aim !== null && aim !== rim.value,
    hasOwnGoal: !!rim?.isFree && p.manualCalories !== null,
    hasIdeas: ideas.length > 0,
  });
  const run: Record<TableAct, () => void> = {
    "autorizar-ia": () => router.push(espacoHref("preferencias")),
    "abrir-dia": () => openDay(plates[weekDay]!.date),
    "abrir-evolucao": () => router.navigate("/evolucao"),
    "abrir-espaco": () => router.navigate(espacoFrontHref()),
    "como-calculamos": () => setSheet("explain"),
    "criar-dieta": () => router.push("/dieta"),
    "editar-registro": () => {
      if (point?.kind !== "refeicao") return openDay(today);
      editMeal(meals.find((meal) => meal.id === point.ids[0]) ?? null);
    },
    "abrir-conversa": () => router.navigate("/agente"),
    "trocar-refeicao": table.nextCategory,
    "ver-evolucao": () => go(hideBody || !hasCurve ? "semana" : "peso"),
    "ver-meta": () => go("meta"),
    "ver-mesa": () => go("mesa"),
    escrever: () => setTyped((text) => text ?? ""),
    falar: listen,
    fotografar: () => void takePhoto(),
    "cancelar-fala": mic.cancel,
    "terminar-fala": mic.finish,
    "cancelar-meta": () => setAim(null),
    "salvar-meta": () => void keepGoal(),
    "meta-da-anamnese": () => void resetGoal(),
    "por-no-prato": keepIdea,
    "limpar-prato": table.drop,
    "anotar-prato": () => void keepMeal(),
  };
  /** O "voltar" do Android desfaz um passo da mesa de cada vez; só com ela limpa sai do app. */
  const stepBack = (): boolean => {
    if (mic.isListening) mic.cancel();
    else if (typed !== null) setTyped(null);
    else if (aim !== null) setAim(null);
    else if (mode !== "mesa") go("mesa");
    else if (isOpen && !isGhost) table.drop();
    else if (pickedPoint) setPickedPoint(null);
    else return false;
    return true;
  };
  const latestStepBack = useRef(stepBack);
  latestStepBack.current = stepBack;
  useFocusEffect(
    useCallback(() => {
      const back = BackHandler.addEventListener("hardwareBackPress", () => latestStepBack.current());
      return () => back.remove();
    }, []),
  );
  /** A água se responde no copo e a comida, no prato: só o que não está na mesa vira botão embaixo do balão. */
  const replies = talk.replies.filter(
    ({ kind }) => kind === "insight" && (insight.action?.kind === "habit" || insight.action?.kind === "chat" || insight.action?.kind === "agent"),
  );
  const isCalling = !reaction && !say && spoken === talk.key ? talk.about : null;
  const hasNews = unread > 0 || tools.some((tool) => tool.isNow);
  const pull = Gesture.Pan()
    .runOnJS(true)
    .activeOffsetY(-PULL)
    .onStart(() => setSheet("rest"));

  const scene = ((): ReactNode => {
    if (mode === "semana") return <WeekScene stage={stage} from={from} shape={shape} plates={plates} selected={weekDay} onSelect={setWeekDay} />;
    if (mode === "peso" && weight)
      return (
        <WeightScene
          stage={stage}
          from={from}
          shape={shape}
          points={points}
          profile={p}
          today={today}
          date={weightDay}
          text={weight.spoken}
          onDate={setWeightDay}
        />
      );
    if (mode === "meta" && rim)
      return (
        <GoalScene
          stage={stage}
          from={from}
          profile={p}
          today={today}
          rim={rim}
          value={target}
          text={goalEffect(p, target, rim.expenditure, today)}
          onChange={setAim}
        />
      );
    if (mode === "ideias" && ideas.length)
      return (
        <IdeasScene
          stage={stage}
          from={from}
          shape={shape}
          ideas={ideas}
          selected={idea}
          showsCalories={!hidesEnergy}
          showsProtein={!isCalmOn(p, today)}
          onSelect={(index) => {
            selectionHaptic();
            setIdea(index);
          }}
        />
      );
    return (
      <>
        <MealPlate
          stage={stage}
          from={from}
          table={table}
          metric={metric}
          readout={readout}
          originOf={originOf}
          isCalled={isCalling === "food"}
          onNextMetric={() => setMetric(nextMetric(metrics, metric))}
        />
        {mic.isListening ? (
          <AppText size={fontSize["2xl"]} align="center" style={styles.heard} aria-hidden importantForAccessibility="no" testID="heard">
            {mic.heard}
          </AppText>
        ) : (
          <>
            <Orbs
              stage={stage}
              orbs={orbs}
              category={orbCategory}
              taken={new Set(isGhost ? [] : table.items.map(({ food }) => food.id))}
              onAdd={addOrb}
              onSearch={searchFood}
              onIdeas={() => go("ideias")}
            />
            <WaterCup
              stage={stage}
              place={cup}
              day={today}
              ml={totals.water}
              goalMl={goals.water}
              isCalling={isCalling === "water"}
              canCelebrate={canCelebrate(p)}
              onAdd={isFluidRestricted ? undefined : addWater}
              onOpen={openWater}
            />
          </>
        )}
      </>
    );
  })();
  const isOnPaper = mode === "peso" && !!weight;
  const sceneTool = (icon: "calendarDots" | "plus" | "scales", label: string, onPress: () => void) => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [styles.tool, isOnPaper && styles.toolOnPaper, pressed && styles.pressed]}
    >
      <Phosphor name={icon} size={26} color={isOnPaper ? colors.text : colors.plateInk} />
    </Pressable>
  );

  return (
    <View ref={root} collapsable={false} style={styles.root}>
      <AppHeader
        variant="home"
        lead={<DayThread items={thread} picked={pickedPoint} last={lastPoint} onPick={pickPoint} onUndo={undo ? undoLast : undefined} />}
        rings={
          <DayRings
            rings={dayRings(state, today).filter((ring) => ring.metric === "water" || ring.metric === "protein")}
            onRing={(label) => {
              setPickedPoint(null);
              go("mesa");
              setNote({ key: `anel:${label}`, text: `${label}.` });
            }}
          />
        }
      />
      <KeyboardRoom style={styles.main}>
        {/* Cabe na altura da tela; só rola quando a letra do aparelho é grande demais para ela. */}
        <ScrollView
          style={styles.main}
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          alwaysBounceVertical={false}
          testID="hoje-scroll"
        >
          <View style={styles.say}>
            {isSending ? (
              <Thinking />
            ) : say ? (
              <View style={styles.talk} testID="table-talk">
                <View style={styles.talkLine}>
                  <Balloon voice={say} />
                </View>
                {say.aside && (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={say.aside.label}
                    onPress={() => run[say.aside!.act]()}
                    style={({ pressed }) => [styles.aside, pressed && styles.pressed]}
                  >
                    <Phosphor name={say.aside.icon} size={26} color={colors.text} />
                  </Pressable>
                )}
              </View>
            ) : table.otherAsk ? (
              <OpenAsk key={table.otherAsk.message.id} message={table.otherAsk.message} ask={table.otherAsk.ask} />
            ) : (
              <BalloonPlace isAside={!!reaction}>
                {isDayBlank ? (
                  <StartCard
                    voice={voice}
                    onSpoken={() => setSpoken(voice.key)}
                    mealCategory={mealNow}
                    quickWaterMl={isFluidRestricted ? null : QUICK_WATER_ML}
                    chips={blankChips}
                    onMeal={() => addMeal(defaultMealCategory(localTime(), p))}
                    onWater={() => (isFluidRestricted ? openWater() : void addWater(QUICK_WATER_ML))}
                    onMood={openMood}
                    onSheetAction={runSheetAction}
                    onDismiss={dismissInsight}
                  />
                ) : (
                  <NextStepCard
                    insight={insight}
                    voice={voice}
                    onSpoken={() => setSpoken(voice.key)}
                    onAction={runInsight}
                    onAsk={() => askAgent(insight.prompt)}
                    onSheetAction={runSheetAction}
                    onDismiss={dismissInsight}
                  />
                )}
              </BalloonPlace>
            )}
            {!say && !isSending && !table.otherAsk && !isOpen && replies.length > 0 && (
              <Replies replies={replies} isReady={isSpoken} isBusy={false} onReply={runInsight} />
            )}
          </View>
          <View
            ref={stageView}
            collapsable={false}
            role="region"
            aria-label="Sua mesa"
            testID="one-stage"
            onLayout={({ nativeEvent: { layout } }) => setSize({ width: layout.width, height: layout.height })}
            style={[styles.stage, isOnPaper && styles.paper]}
          >
            {!isOnPaper && <ClothStripes width={stage.width} />}
            <AppText style={srOnly} testID="calories-total">
              {hidesEnergy
                ? "Calorias ocultas"
                : `${fmtNumber(totals.calories)}${goals.calories !== null ? ` / ${fmtNumber(goals.calories)} kcal` : " kcal consumidas"}`}
            </AppText>
            <AppText style={srOnly} testID="water-total">
              {waterOfGoal(totals.water, goals.water)}
            </AppText>
            <View key={mode} style={styles.scene} pointerEvents="box-none">
              {scene}
            </View>
            {isOnPaper && (
              <View style={[styles.tools, p.targetWeight && p.targetWeight < p.weight ? styles.toolsTop : styles.toolsBottom]}>
                {sceneTool("calendarDots", "A semana em pratos", () => go("semana"))}
                {sceneTool("plus", "Registrar medidas", () => openQuick("peso", today))}
              </View>
            )}
            {mode === "semana" && !hideBody && (
              <View style={[styles.tools, styles.toolsBottom]}>
                {sceneTool("scales", hasCurve ? "A curva do peso" : "Registrar medidas", () =>
                  hasCurve ? go("peso") : openQuick("peso", today),
                )}
              </View>
            )}
          </View>
        </ScrollView>
        <Dock {...dock} isListening={mic.isListening} onAct={(act) => run[act]()}>
          {typed !== null && (
            <DockInput
              value={typed}
              isBusy={isSending}
              onChange={(text) => {
                setTyped(text);
                setNeedsAi(false);
              }}
              onSend={() => void tell(typed, false)}
              onChat={() => router.navigate("/agente")}
              onClose={() => {
                setTyped(null);
                setNeedsAi(false);
              }}
            />
          )}
        </Dock>
        {/* A gaveta: uma alça entre o pano e a barra, para puxar ou tocar. */}
        <GestureDetector gesture={pull}>
          <View collapsable={false} style={[styles.handlePlace, { bottom: toastBottom - TOAST_GAP - HANDLE / 2 }]}>
            <Pressable
              ref={handle}
              accessibilityRole="button"
              accessibilityLabel="O resto do dia: combinados, atalhos e Diário"
              {...webAttrs({ "aria-haspopup": "dialog" })}
              onPress={() => setSheet("rest")}
              testID="rest-handle"
              style={styles.handle}
            >
              <View style={styles.handleBar} />
              {hasNews && <View style={styles.news} />}
            </Pressable>
          </View>
        </GestureDetector>
      </KeyboardRoom>

      <Sheet visible={sheet === "rest"} title="O resto do dia" isBare onClose={closeSheet} onDismiss={runAfterSheet}>
        {sheet === "rest" && (
          <View style={styles.rest}>
            {isDealsFirst ? [deals, toolRow] : [toolRow, deals]}
            <RestFoot
              unread={unread}
              onDiary={() => closeThen(() => openDay(today))}
              onReminders={() => closeThen(() => router.push("/notificacoes"))}
              onQuick={() => closeThen(() => setQuickOpen(true))}
              onEdit={() => closeThen(() => setSheet("layout"))}
            />
          </View>
        )}
      </Sheet>
      <Sheet visible={sheet === "water"} title="Registrar água" isBare onClose={closeSheet}>
        {sheet === "water" && <QuickEntryForm type="agua" onDone={closeSheet} />}
      </Sheet>
      <Sheet visible={sheet === "mood"} title="Registrar bem-estar" onClose={closeSheet}>
        {sheet === "mood" && <QuickEntryForm type="bem_estar" entry={latestMood ?? undefined} onDone={closeSheet} />}
      </Sheet>
      <ActivitySheet visible={sheet === "activity"} today={today} onClose={closeSheet} />
      {sheet === "week" && recap && <WeekStories recap={recap} onClose={closeSheet} />}
      <BalanceExplain visible={sheet === "explain" && !p.hideCalories} consumed={totals.calories} goals={goals} onClose={closeSheet} />
      <HomeLayoutSheet visible={sheet === "layout"} unavailable={unavailable} onClose={closeSheet} />
      <PenSheet
        visible={sheet === "pen"}
        model={injectionModel}
        onOpen={() => closeThen(() => openInjection(null))}
        onRegister={() => closeThen(() => setSheet("dose"))}
        onMood={() => closeThen(openMood)}
        onClose={closeSheet}
        onDismiss={runAfterSheet}
      />
      <ConfirmDoseSheet
        visible={sheet === "dose" && doseRecipe !== null}
        dose={doseRecipe ? recipeDose(doseRecipe) : null}
        editable
        site={doseRecipe?.site ?? injectionModel.summary.suggestedSite}
        suggestedSite={injectionModel.summary.suggestedSite}
        date={today}
        time={now}
        injections={state.injections}
        perMonth={p.weightLossPenPerMonth}
        isBusy={isSavingInjection}
        onConfirm={(when) => void registerInjection(when)}
        onClose={closeSheet}
        onOtherDose={() => {
          closeSheet();
          openInjection(null, "form");
        }}
      />
      {layer}
    </View>
  );
}

const HANDLE = 44;

const useStyles = makeStyles((colors) => ({
  root: { flex: 1, backgroundColor: colors.bg },
  main: { flex: 1 },
  content: { flexGrow: 1 },
  say: { paddingHorizontal: 16, paddingBottom: 4, gap: 2, zIndex: 3 },
  talk: { flexDirection: "row", alignItems: "flex-end", gap: 8 },
  talkLine: { flexShrink: 1, minWidth: 0 },
  aside: {
    width: 48,
    height: 48,
    marginBottom: 12,
    borderRadius: 24,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.wash,
  },
  pressed: { transform: [{ scale: 0.94 }] },
  stage: { flex: 1, minHeight: 260, overflow: "hidden", backgroundColor: colors.tableCloth },
  paper: { backgroundColor: colors.bg },
  scene: { position: "absolute", top: 0, right: 0, bottom: 0, left: 0 },
  heard: { position: "absolute", left: 20, right: 20, bottom: 22 },
  tools: { position: "absolute", right: 12, flexDirection: "row", gap: 10, zIndex: 2 },
  /** Curva que desce deixa o alto da direita livre. */
  toolsTop: { top: 14 },
  toolsBottom: { bottom: 14 },
  tool: {
    width: 52,
    height: 52,
    borderRadius: 26,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.plate,
    boxShadow: `0px 4px 0px ${colors.tableShade}`,
  },
  toolOnPaper: { backgroundColor: colors.wash, boxShadow: "none" },
  handlePlace: { position: "absolute", alignSelf: "center", width: 120, height: HANDLE, zIndex: 4 },
  handle: { flex: 1, alignItems: "center", paddingTop: 30 },
  handleBar: { width: 44, height: 5, borderRadius: 3, backgroundColor: colors.inkOff },
  news: { position: "absolute", top: 28, left: 90, width: 9, height: 9, borderRadius: 5, backgroundColor: colors.tomato },
  rest: { gap: 22 },
}));
