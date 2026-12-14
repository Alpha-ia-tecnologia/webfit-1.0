import { useReducedMotion } from "motion/react";
import { lazy, Suspense, useCallback, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { activityCard, showsActivity } from "../lib/activity";
import { dayRings } from "../lib/agent-day";
import { useApp } from "../lib/context";
import { isCalmOn, type InsightSheetAction } from "../lib/day";
import { nextMetric, plateMetrics, plateReadout, type PlateMetric } from "../lib/day-plate";
import { isDietPlanStale } from "../lib/diet";
import { mealWord, pendingMealSlots } from "../lib/diary-day";
import { dailyTargets, localDate, localTime, notificationsFor, totalsFor, uid } from "../lib/domain";
import { stageTrend, weightReadout } from "../lib/evolution-stage";
import { fmtNumber } from "../lib/format";
import { guideTalk, todayInsight } from "../lib/guide";
import { tapFeedback } from "../lib/haptics";
import { parseHomeLayout, type HomeSectionKey } from "../lib/home-layout";
import { homeTools, type HomeToolKey } from "../lib/home-tools";
import { calorieGoals } from "../lib/macro-ring";
import { mealSchedule } from "../lib/meal-schedule";
import { defaultMealCategory } from "../lib/meals";
import {
  dayThread,
  goalEffect,
  goalRim,
  ORB_SPOTS,
  tableIdeas,
  tableOrbs,
  weekPlates,
  type TableMode,
  type TableOrb,
  type ThreadItem,
} from "../lib/one-table";
import { dismissSignal } from "../lib/signals";
import { commitManualGoals } from "../lib/space";
import { injectionCardModel, shouldShowTreatment } from "../lib/treatment";
import { expiringSoon } from "../lib/use-first";
import { useReaction, wasTold } from "../lib/use-guide";
import { useInlineUndo } from "../lib/use-inline-undo";
import { tableDock, tableSay, type TableAct } from "../lib/table-voice";
import { useTable } from "../lib/use-table";
import { useTableTalk } from "../lib/use-table-talk";
import { QUICK_WATER_ML, waterOfGoal } from "../lib/water-entry";
import { isRecapDay, weekRecap } from "../lib/week-recap";
import { canCelebrate } from "../lib/wellbeing";
import { habitSchema, type HabitItem } from "../types";
import { DayRings } from "./agente/AgentHeader";
import { useSpokenReplies } from "./agente/useSpokenReplies";
import { useVoice } from "./agente/useVoice";
import { FoodArt } from "./FoodArt";
import { ActivitySheet } from "./hoje/ActivitySheet";
import { BalanceExplain } from "./hoje/BalanceExplain";
import { Balloon, BalloonPlace, Replies, Thinking } from "./hoje/Balloon";
import { Deals } from "./hoje/Deals";
import { HomeLayoutSheet } from "./hoje/HomeLayoutSheet";
import { HomeTools } from "./hoje/HomeTools";
import { NextStepCard } from "./hoje/NextStepCard";
import { OpenAsk } from "./hoje/OpenAsk";
import { PenSheet } from "./hoje/PenSheet";
import { StartCard } from "./hoje/StartCard";
import { Phosphor } from "./icons";
import { ConfirmDoseSheet, fieldsFromPlan, planFromRecipe, type DoseWhen } from "./injecao/ConfirmDoseSheet";
import { useInjectionSave } from "./injecao/useInjectionSave";
import { DayThread } from "./mesa/DayThread";
import { Dock, DockInput } from "./mesa/Dock";
import { GoalScene } from "./mesa/GoalScene";
import { IdeasScene } from "./mesa/IdeasScene";
import { MealPlate } from "./mesa/MealPlate";
import { lift, morphFrom } from "./mesa/motion";
import type { Supply } from "./mesa/TableFoods";
import { WaterCup } from "./mesa/WaterCup";
import { WeekScene } from "./mesa/WeekScene";
import { WeightScene } from "./mesa/WeightScene";
import { QuickEntryForm } from "./QuickEntryForm";
import { WeekStoriesSheet } from "./semana/WeekStoriesSheet";
import { keepFocusOnPage } from "./Toast";
import { Modal, Page } from "./UI";
import { useBodyNumbersHidden } from "./useBodyNumbersHidden";
import { useDiaryActions } from "./useDiaryActions";
import { useIsPhone } from "./useIsPhone";
import "./hoje/Hoje.css";
import "./hoje/Mesa.css";
import "./mesa/OneTable.css";

/** Os alimentos comuns, o plano e as ideias usam a tabela TACO (~200 KB): chegam depois que a mesa já está na tela. */
const TableFoods = lazy(() => import("./mesa/TableFoods").then((m) => ({ default: m.TableFoods })));
const loadTalk = () => import("../lib/chat-understand");

type Sheet = "water" | "mood" | "explain" | "layout" | "activity" | "pen" | "dose" | "week" | "rest";
/** Um alimento que acabou de sair de algum lugar da tela ainda está voando até o prato. */
const FLYING_MS = 2500;
const lastOfThread = () => [...document.querySelectorAll(".day-thread [data-kind]")].at(-1) ?? null;

/**
 * Uma mesa só: o agente fala, a pessoa responde tocando, falando ou escrevendo, e o prato vira a semana, a curva do
 * peso, a meta ou as ideias sem trocar de tela. O resto do dia (combinados, atalhos) fica ao lado no computador e na
 * gaveta de baixo no celular.
 */
export function ScreenHoje() {
  const {
    state,
    navigate,
    setDate,
    editMeal,
    commit,
    notify,
    toast,
    closeToast,
    setToastInline,
    openInjection,
    openDespensa,
    openEspaco,
    openQuick,
    askAgent,
    dietBusy,
    aiReady,
    aiBusy,
    aiRequest,
  } = useApp();
  const actions = useDiaryActions();
  const p = state.profile!;
  const isReduced = !!useReducedMotion();
  const isPhone = useIsPhone();
  const hideBody = useBodyNumbersHidden();
  const firstName = p.name.split(" ")[0]!;
  const today = localDate();
  const now = localTime();
  const goals = dailyTargets(state, today, today),
    totals = totalsFor(state.diary, today);
  const [sheet, setSheet] = useState<Sheet | null>(null);
  const closeSheet = () => setSheet(null);
  const root = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLElement>(null);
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
  const moment = new Date();
  const insight = todayInsight(state, moment);
  const mealNow = defaultMealCategory(now, p);
  const [supply, setSupply] = useState<Supply | null>(null);
  const hasPlan = Boolean(state.dietPlan?.structured) && !dietBusy && !isDietPlanStale(state.dietPlan!, p);
  const nextSlot = hasPlan ? (pendingMealSlots(meals, p, now)[0]?.category ?? null) : null;
  const planned = supply?.offer && supply.offer.category === nextSlot ? supply.offer : null;
  const talk = guideTalk({ insight, profile: p, time: now, isBlank: isDayBlank, firstName, mealCategory: mealNow, menu: planned });
  // Logo depois de um registro, o agente comenta; passados alguns segundos, volta ao que vem agora.
  const reaction = useReaction(state, moment);
  const voice = reaction ?? talk;
  const [spoken, setSpoken] = useState<string | null>(null);
  const isSpoken = isReduced || spoken === talk.key || wasTold(talk.key);

  /* ---------- a mesa ---------- */
  const offersPlan = !!planned && talk.replies.some(({ kind }) => kind === "eat");
  const table = useTable({ state, commit, notify, offer: offersPlan ? planned : null });
  const undo = useInlineUndo({ toast, toldKey: reaction?.key ?? table.note?.key ?? null, setToastInline });
  const { mode, setNote, isOpen, isGhost } = table;
  const hidesEnergy = p.hideCalories;
  const metrics = plateMetrics(hidesEnergy);
  const [pickedMetric, setMetric] = useState<PlateMetric>("calories");
  const metric = metrics.includes(pickedMetric) ? pickedMetric : metrics[0]!;
  const readout = plateReadout({
    metric,
    totals,
    goals,
    meals: { done: meals.length, total: mealSchedule(p).length },
    isToday: true,
  });
  const orbCategory = isOpen ? table.category : mealNow;
  const orbs = useMemo(
    () => tableOrbs(state.diary, orbCategory, today, supply?.category === orbCategory ? supply.starters : []),
    [state.diary, orbCategory, today, supply],
  );
  const thread = useMemo(() => dayThread(state.diary, today), [state.diary, today]);
  const [pickedPoint, setPickedPoint] = useState<string | null>(null);

  /* ---------- de onde cada alimento veio ---------- */
  const origins = useRef(new Map<string, { box: DOMRect; at: number }>());
  const heardFrom = useRef<{ box: DOMRect; at: number } | null>(null);
  const originOf = useCallback((id: string) => {
    const from = origins.current.get(id) ?? heardFrom.current;
    origins.current.delete(id);
    return from && Date.now() - from.at < FLYING_MS ? from.box : undefined;
  }, []);
  const addOrb = (orb: TableOrb, button: HTMLElement) => {
    tapFeedback();
    origins.current.set(orb.food.id, { box: button.getBoundingClientRect(), at: Date.now() });
    table.add(orb.food, orb.grams);
  };
  const searchFood = () => {
    const items = isGhost ? [] : table.items.map(({ food, grams }) => ({ food, grams }));
    setDate(today);
    editMeal(null, { category: table.category, ...(items.length ? { items } : {}) });
    if (items.length) table.drop();
  };

  /* ---------- o prato muda de forma ---------- */
  const shape = useRef<DOMRect | null>(null);
  const [weekDay, setWeekDay] = useState(6);
  const [weightDay, setWeightDay] = useState(today);
  const [idea, setIdea] = useState(0);
  const [aim, setAim] = useState<number | null>(null);
  const go = (next: TableMode) => {
    if (next === mode) return;
    shape.current = stage.current?.querySelector("[data-morph]")?.getBoundingClientRect() ?? null;
    setPickedPoint(null);
    setAim(null);
    setIdea(0);
    setWeekDay(6);
    setWeightDay(today);
    table.setMode(next);
  };
  useLayoutEffect(() => {
    const to = stage.current?.querySelector<HTMLElement>("[data-morph]");
    if (shape.current && to) morphFrom(to, shape.current);
    shape.current = null;
  }, [mode]);
  const ideas = useMemo(
    () => tableIdeas(state, supply?.ideas[0]?.category ?? mealNow, today, supply?.ideas ?? []),
    [state, supply, mealNow, today],
  );
  const plates = useMemo(() => weekPlates(state, today), [state, today]);
  const points = useMemo(() => stageTrend(state), [state]);
  // Com uma pesagem só (a da anamnese) não há curva a mostrar: o botão leva à semana, e a balança convida à próxima.
  const hasCurve = points.length > 1;
  const weight = hideBody ? null : weightReadout({ points, date: weightDay, today, calm: isCalmOn(p, today) });
  const rim = goalRim(p, today);
  const target = aim ?? rim?.value ?? 0;
  const isAimed = rim !== null && aim !== null && aim !== rim.value;

  /* ---------- falar e escrever ---------- */
  const canAskAi = p.consentAi && aiReady && !aiBusy;
  const spokenReplies = useSpokenReplies();
  const { send, isSending } = useTableTalk({
    commit,
    notify,
    canAskAi,
    aiRequest,
    load: loadTalk,
    hide: { calories: hidesEnergy, body: hideBody },
  });
  const [typed, setTyped] = useState<string | null>(null);
  const [needsAi, setNeedsAi] = useState(false);
  const tell = async (text: string, isVoice: boolean) => {
    const heard = root.current?.querySelector(".heard, .dock-input input")?.getBoundingClientRect();
    heardFrom.current = heard ? { box: heard, at: Date.now() } : null;
    go("mesa");
    setNote(null);
    setNeedsAi(false);
    if (!isVoice) setTyped(null);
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
  const listen = () => {
    tapFeedback();
    spokenReplies.hush();
    setTyped(null);
    setPickedPoint(null);
    go("mesa");
    mic.start();
  };
  const photoInput = useRef<HTMLInputElement>(null);

  /* ---------- anotar ---------- */
  const isFluidRestricted = p.fluidRestriction === "sim";
  const addWater = async (ml: number, cup?: HTMLElement) => {
    const drop = lift(cup);
    setPickedPoint(null);
    setNote(null);
    if (await actions.addWater(ml, today)) drop(lastOfThread);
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
    tapFeedback();
    const plate = lift(stage.current?.querySelector<HTMLElement>(".one-plate"));
    if (await table.keep()) plate(lastOfThread);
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
    else if (action.kind === "chat") navigate("agente");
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
    else if (action.kind === "chat") navigate("agente");
    else askAgent(insight.prompt);
  };

  /* ---------- os atalhos ---------- */
  const injectionModel = injectionCardModel(p, state.injections, today);
  const showsInjections = shouldShowTreatment(p, state.injections);
  const { save: saveInjection, isBusy: isSavingInjection } = useInjectionSave();
  /** "Registrar aplicação" no dia estimado: confirma na folha e fica no Hoje, com "Desfazer". */
  const registerRecipe = async (when: DoseWhen) => {
    const recipe = injectionModel.recipe;
    if (!recipe) return;
    const saved = await saveInjection(fieldsFromPlan(planFromRecipe(recipe), when), { editing: null, stay: true });
    if (!saved) return;
    closeSheet();
    // A folha de onde a pessoa veio já fechou: o foco volta para o ícone da caneta ou, no celular, para a alça da gaveta.
    requestAnimationFrame(() => root.current?.querySelector<HTMLElement>('[data-tool="injection"], .rest-handle')?.focus());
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
    activity: () => setSheet("activity"),
    injection: () => setSheet("pen"),
    pantry: () => (soon ? openDespensa("usar_primeiro") : navigate("despensa")),
    diet: () => navigate("dieta"),
    mood: openMood,
    week: () => setSheet("week"),
  };
  /** Não se aplicam a este perfil: ficam fora da tela e de "Editar Hoje". */
  const unavailable: HomeSectionKey[] = [
    ...(hasActivity ? [] : (["activity"] as const)),
    ...(showsInjections ? [] : (["injection"] as const)),
  ];
  const deals = visible.includes("habits") && (
    <Deals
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
  const toolRow = <HomeTools tools={tools} onOpen={(key) => toolAction[key]()} />;

  /* ---------- o que o balão diz agora ---------- */
  const openDay = (date: string) => {
    setDate(date);
    navigate("diario");
  };
  const point = thread.find(({ key }) => key === pickedPoint);
  const pickPoint = (item: ThreadItem) => {
    tapFeedback();
    go("mesa");
    setNote(null);
    setPickedPoint(item.key === pickedPoint ? null : item.key);
  };
  const undoLast = () => {
    undo!.action!.onAction();
    closeToast();
    keepFocusOnPage();
  };
  const editPoint = ({ kind, ids }: ThreadItem) => {
    if (kind !== "refeicao") return openDay(today);
    editMeal(meals.find((meal) => meal.id === ids[0]) ?? null);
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
    point: point ?? null,
  });
  /** A água se responde no copo e a comida, no prato: só o que não está na mesa vira botão embaixo do balão. */
  const replies = talk.replies.filter(
    ({ kind }) => kind === "insight" && (insight.action?.kind === "habit" || insight.action?.kind === "chat" || insight.action?.kind === "agent"),
  );
  const isCalling = !reaction && !say && spoken === talk.key ? talk.about : null;

  /* ---------- a barra ---------- */
  const dock = tableDock({
    mode,
    table,
    mic,
    isSending,
    isAimed,
    hasOwnGoal: !!rim?.isFree && p.manualCalories !== null,
    hasIdeas: ideas.length > 0,
  });
  const run: Record<TableAct, () => void> = {
    "autorizar-ia": () => openEspaco("preferencias"),
    "abrir-dia": () => openDay(plates[weekDay]!.date),
    "abrir-evolucao": () => navigate("evolucao"),
    "abrir-espaco": () => openEspaco("perfil"),
    "como-calculamos": () => setSheet("explain"),
    "criar-dieta": () => navigate("dieta"),
    "editar-registro": () => point && editPoint(point),
    "abrir-conversa": () => navigate("agente"),
    "trocar-refeicao": table.nextCategory,
    "ver-evolucao": () => go(hideBody || !hasCurve ? "semana" : "peso"),
    "ver-meta": () => go("meta"),
    "ver-mesa": () => go("mesa"),
    escrever: () => setTyped((text) => text ?? ""),
    falar: listen,
    fotografar: () => photoInput.current?.click(),
    "cancelar-fala": mic.cancel,
    "terminar-fala": mic.finish,
    "cancelar-meta": () => setAim(null),
    "salvar-meta": () => void keepGoal(),
    "meta-da-anamnese": () => void resetGoal(),
    "por-no-prato": keepIdea,
    "limpar-prato": table.drop,
    "anotar-prato": () => void keepMeal(),
  };

  /* ---------- o resto do dia ---------- */
  const unread = notificationsFor(state, moment).filter((item) => !item.read).length;
  const habitsFirst = visible.findIndex((key) => key === "habits") <= visible.findIndex((key) => tools.some((tool) => tool.key === key));
  const rest = (
    <>
      {/* Os combinados têm a própria fileira; a ordem de "Editar Hoje" diz se ela vem antes ou depois dos ícones. */}
      {habitsFirst ? deals : toolRow}
      {habitsFirst ? toolRow : deals}
      <div className="rest-foot">
        {isPhone && (
          <>
            <button type="button" aria-label="Diário" onClick={() => openDay(today)}>
              <Phosphor name="bookOpen" size={28} />
              Diário
            </button>
            <button type="button" aria-label={`Lembretes${unread ? `, ${unread} não lidos` : ""}`} data-unread={unread > 0 || undefined} onClick={() => navigate("notificacoes")}>
              <Phosphor name="bell" size={28} />
              Lembretes
            </button>
            <button type="button" onClick={() => openQuick("grid", today)}>
              <Phosphor name="plus" size={28} />
              Registro
            </button>
          </>
        )}
        <button type="button" aria-label="Editar Hoje" onClick={() => setSheet("layout")}>
          <Phosphor name="slidersHorizontal" size={28} />
          Editar
        </button>
      </div>
    </>
  );
  const hasNews = unread > 0 || tools.some((tool) => tool.isNow);
  const handleStart = useRef(0);

  const scene = ((): ReactNode => {
    if (mode === "semana") return <WeekScene plates={plates} selected={weekDay} onSelect={setWeekDay} />;
    if (mode === "peso" && weight)
      return <WeightScene points={points} profile={p} today={today} date={weightDay} text={weight.spoken} onDate={setWeightDay} />;
    if (mode === "meta" && rim)
      return <GoalScene profile={p} today={today} rim={rim} value={target} text={goalEffect(p, target, rim.expenditure, today)} onChange={setAim} />;
    if (mode === "ideias" && ideas.length)
      return (
        <IdeasScene
          ideas={ideas}
          selected={idea}
          showsCalories={!hidesEnergy}
          showsProtein={!isCalmOn(p, today)}
          onSelect={(index) => {
            tapFeedback();
            setIdea(index);
          }}
        />
      );
    const taken = new Set(isGhost ? [] : table.items.map(({ food }) => food.id));
    return (
      <>
        <MealPlate
          table={table}
          metric={metric}
          readout={readout}
          originOf={originOf}
          isCalled={isCalling === "food"}
          onNextMetric={() => setMetric(nextMetric(metrics, metric))}
        />
        <div className="orbs" role="group" aria-label={`Pôr no prato, ${mealWord(orbCategory)}`}>
          {orbs.map((orb, i) => (
            <button
              key={orb.key}
              type="button"
              className="orb"
              data-taken={taken.has(orb.food.id) || undefined}
              tabIndex={taken.has(orb.food.id) ? -1 : undefined}
              aria-hidden={taken.has(orb.food.id) || undefined}
              aria-label={orb.name}
              style={{ left: `${ORB_SPOTS[i]!.x}%`, "--y": `${ORB_SPOTS[i]!.y}%`, "--i": i } as CSSProperties}
              onClick={(event) => addOrb(orb, event.currentTarget)}
            >
              <FoodArt art={orb.art} />
            </button>
          ))}
          <button
            type="button"
            className="orb is-search"
            aria-label="Buscar outro alimento"
            style={{ left: `${ORB_SPOTS.at(-1)!.x}%`, "--y": `${ORB_SPOTS.at(-1)!.y}%` } as CSSProperties}
            onClick={searchFood}
          >
            <Phosphor name="magnifyingGlass" size={25} />
          </button>
        </div>
        <button type="button" className="ideas-button" aria-label="Ideias de refeição" onClick={() => go("ideias")}>
          <Phosphor name="bowlFood" size={30} />
        </button>
        <WaterCup
          day={today}
          ml={totals.water}
          goalMl={goals.water}
          isCalled={isCalling === "water"}
          canCelebrate={canCelebrate(p)}
          onAdd={isFluidRestricted ? undefined : addWater}
          onOpen={openWater}
        />
        {mic.isListening && (
          <p className="heard" aria-hidden="true">
            {mic.heard.split(" ").filter(Boolean).map((word, i) => (
              <span key={`${i}${word}`}>{word}</span>
            ))}
          </p>
        )}
      </>
    );
  })();

  return (
    <Page
      title={`Olá, ${firstName}.`}
      header={{
        lead: <DayThread items={thread} picked={pickedPoint} onPick={pickPoint} onUndo={undo ? undoLast : undefined} />,
        actions: (
          <DayRings
            rings={dayRings(state, today).filter((ring) => ring.metric === "water" || ring.metric === "protein")}
            onRing={(label) => {
              setPickedPoint(null);
              go("mesa");
              setNote({ key: `anel:${label}`, text: `${label}.` });
            }}
          />
        ),
      }}
    >
      <Suspense fallback={null}>
        <TableFoods category={orbCategory} planCategory={nextSlot} onChange={setSupply} />
      </Suspense>
      <div className="one-table" ref={root}>
        <div className="one-main">
          <div className="one-say">
            {isSending ? (
              <Thinking />
            ) : say ? (
              <div className="table-talk" data-testid="table-talk">
                <Balloon id="table-say" voice={say} />
                {say.aside && (
                  <button type="button" className="talk-aside" aria-label={say.aside.label} onClick={() => run[say.aside!.act]()}>
                    <Phosphor name={say.aside.icon} size={26} />
                  </button>
                )}
              </div>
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
          </div>
          <section ref={stage} className="one-stage cloth" data-mode={mode} data-listening={mic.isListening || undefined} aria-label="Sua mesa">
            <span className="sr-only" data-testid="calories-total">
              {hidesEnergy
                ? "Calorias ocultas"
                : `${fmtNumber(totals.calories)}${goals.calories !== null ? ` / ${fmtNumber(goals.calories)} kcal` : " kcal consumidas"}`}
            </span>
            <span className="sr-only">
              {waterOfGoal(totals.water, goals.water)}
              <span data-testid="water-total">{fmtNumber(totals.water)} ml</span>
            </span>
            <div className="one-scene" key={mode}>
              {scene}
            </div>
            {mode === "peso" && (
              <div className={p.targetWeight && p.targetWeight < p.weight ? "scene-tools is-top" : "scene-tools"}>
                <button type="button" aria-label="A semana em pratos" onClick={() => go("semana")}>
                  <Phosphor name="calendarDots" size={26} />
                </button>
                <button type="button" aria-label="Registrar medidas" onClick={() => openQuick("peso", today)}>
                  <Phosphor name="plus" size={26} />
                </button>
              </div>
            )}
            {mode === "semana" && !hideBody && (
              <div className="scene-tools">
                <button
                  type="button"
                  aria-label={hasCurve ? "A curva do peso" : "Registrar medidas"}
                  onClick={() => (hasCurve ? go("peso") : openQuick("peso", today))}
                >
                  <Phosphor name="scales" size={26} />
                </button>
              </div>
            )}
          </section>
          {isPhone && (
            <button
              type="button"
              className="rest-handle"
              aria-label="O resto do dia: combinados, atalhos e Diário"
              aria-haspopup="dialog"
              data-news={hasNews || undefined}
              onPointerDown={(event) => {
                handleStart.current = event.clientY;
                event.currentTarget.setPointerCapture(event.pointerId);
              }}
              onPointerMove={(event) => {
                if (event.buttons && handleStart.current - event.clientY > 24) setSheet("rest");
              }}
              onClick={() => setSheet("rest")}
            />
          )}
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
                onChat={() => navigate("agente")}
                onClose={() => {
                  setTyped(null);
                  setNeedsAi(false);
                }}
              />
            )}
          </Dock>
          <input
            ref={photoInput}
            className="chat-file"
            type="file"
            accept="image/jpeg,image/png,image/webp"
            tabIndex={-1}
            aria-hidden="true"
            onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = "";
              if (!file) return;
              setDate(today);
              editMeal(null, { photo: file, analyze: true });
            }}
          />
        </div>
        {!isPhone && <div className="one-rest">{rest}</div>}
      </div>

      {sheet === "rest" && (
        <Modal title="O resto do dia" className="mesa-sheet rest-sheet" onClose={closeSheet}>
          {rest}
        </Modal>
      )}
      {sheet === "water" && (
        <Modal title="Registrar água" className="mesa-sheet" onClose={closeSheet}>
          <QuickEntryForm type="agua" onDone={closeSheet} />
        </Modal>
      )}
      {sheet === "mood" && (
        <Modal title="Registrar bem-estar" onClose={closeSheet}>
          <QuickEntryForm type="bem_estar" entry={latestMood ?? undefined} onDone={closeSheet} />
        </Modal>
      )}
      {sheet === "activity" && <ActivitySheet today={today} onClose={closeSheet} />}
      {sheet === "week" && recap && <WeekStoriesSheet recap={recap} onClose={closeSheet} />}
      {sheet === "explain" && <BalanceExplain consumed={totals.calories} goals={goals} onClose={closeSheet} />}
      {sheet === "layout" && <HomeLayoutSheet unavailable={unavailable} onClose={closeSheet} />}
      {sheet === "pen" && (
        <PenSheet
          model={injectionModel}
          onOpen={() => {
            closeSheet();
            openInjection(null);
          }}
          onRegister={() => setSheet("dose")}
          onMood={openMood}
          onClose={closeSheet}
        />
      )}
      {sheet === "dose" && injectionModel.recipe && (
        <ConfirmDoseSheet
          plan={planFromRecipe(injectionModel.recipe)}
          initial={{ site: injectionModel.recipe.site, date: today, time: localTime() }}
          isEditable
          suggestedSite={injectionModel.summary.suggestedSite}
          injections={state.injections}
          perMonth={p.weightLossPenPerMonth}
          today={today}
          isBusy={isSavingInjection}
          onConfirm={(when) => void registerRecipe(when)}
          onClose={closeSheet}
          onOtherDose={() => openInjection(null, "form")}
        />
      )}
    </Page>
  );
}
