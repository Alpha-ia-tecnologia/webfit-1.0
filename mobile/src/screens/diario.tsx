import { useEffect, useMemo, useRef, useState } from "react";
import { Platform, ScrollView, View, type NativeScrollEvent, type NativeSyntheticEvent } from "react-native";
import { useSharedValue } from "react-native-reanimated";
import { diaryMealLines, groupDiaryDay, mealWord, offeredMeals, type DiarySearchHit } from "@shared/lib/diary-day";
import { dailyTargets, localDate, totalsFor } from "@shared/lib/domain";
import { longDate } from "@shared/lib/today";
import { QUICK_WATER_ML } from "@shared/lib/water-entry";
import type { DiaryEntry } from "@shared/types";
import { BalanceBand, BalanceCard } from "@/components/diario/balance-card";
import { InjectionRow, WaterLine, WellbeingRow } from "@/components/diario/day-rows";
import { OpenLine } from "@/components/diario/diary-line";
import { DiarySearch } from "@/components/diario/diary-search";
import { MealGroupCard } from "@/components/diario/meal-group-card";
import { QualityCard } from "@/components/diario/quality-card";
import { BalanceExplain } from "@/components/hoje/balance-explain";
import { DatePickerButton, WeekStrip } from "@/components/hoje/week-strip";
import { AppHeader } from "@/components/layout/app-header";
import { QuickEntryForm } from "@/components/quick/quick-entry-form";
import { srOnly } from "@/components/refeicao/web-a11y";
import { AppText, IconButton, Sheet } from "@/components/ui";
import { Phosphor, Search } from "@/components/ui/icons";
import { ScreenInsightChips } from "@/components/signals/insight-chips";
import { useApp } from "@/state/app-context";
import { useDiaryActions } from "@/state/use-diary-actions";
import { LookProvider, makeStyles, useThemeColors } from "@/theme/theme";
import { fontSize, SCREEN_END } from "@/theme/tokens";

const CONTENT_PADDING = 16;
/** Folga acima do registro destacado ao rolar até ele (a faixa do balanço fica por cima). */
const HIGHLIGHT_SCROLL_MARGIN = 120;
/** Espera o dia escolhido (e a lista de água, se for o caso) desenhar antes de medir a linha. */
const HIGHLIGHT_MEASURE_MS = 180;
/** Tempo do destaque de um resultado da busca. */
const HIGHLIGHT_MS = 2400;

/** Título que só o leitor de tela lê: à vista, cada linha já diz o que é. */
function HiddenTitle({ children }: { children: string }) {
  return (
    <AppText accessibilityRole="header" style={srOnly}>
      {children}
    </AppText>
  );
}

/** O Diário na página branca: uma linha para cada coisa do dia, sem cartões. */
export function DiarioScreen() {
  return (
    <LookProvider look="papel">
      <DiarioPaper />
    </LookProvider>
  );
}

/**
 * Diário do dia escolhido (DIARIO-02/08/09), uma linha para cada coisa: quanto falta, as refeições na ordem do dia, a
 * água, o bem-estar, os grupos de alimentos e as aplicações. Tocar numa linha abre o resto dela; a lupa busca em todo o
 * histórico.
 */
function DiarioPaper() {
  const styles = useStyles();
  const colors = useThemeColors();
  const { state, date, setDate, editMeal, openInjection } = useApp();
  const actions = useDiaryActions();
  const p = state.profile!;
  const today = localDate();
  const [edit, setEdit] = useState<DiaryEntry | null>(null);
  const [isWellOpen, setWellOpen] = useState(false);
  const [isWaterOpen, setWaterOpen] = useState(false);
  const [isExplainOpen, setExplainOpen] = useState(false);
  const [isSearchOpen, setSearchOpen] = useState(false);
  const [highlightId, setHighlightId] = useState<string | null>(null);
  const [isBandShown, setBandShown] = useState(false);
  const scroller = useRef<ScrollView>(null);
  const content = useRef<View>(null);
  const highlightRef = useRef<View>(null);
  const balanceBottom = useRef(Number.POSITIVE_INFINITY);
  const bandShown = useRef(false);
  const headerScroll = useSharedValue(0);
  const totals = totalsFor(state.diary, date);
  const goals = dailyTargets(state, date, today);
  const day = useMemo(
    () => groupDiaryDay({ diary: state.diary, injections: state.injections, date, offered: offeredMeals(p) }),
    [state.diary, state.injections, date, p],
  );
  const mealLines = useMemo(() => diaryMealLines(day, p), [day, p]);
  const lastMealId = day.meals.at(-1)?.entries.at(-1)?.id ?? null;
  const moodName = date === today ? "Como você está?" : "Como você estava?";
  const usesPen = p.weightLossPen === "sim" || state.injections.length > 0;
  const addMeal = (category: string) => editMeal(null, { category });

  // Um resultado da busca abre o dia dele e rola até o registro, que fica destacado por um instante.
  useEffect(() => {
    if (!highlightId) return;
    const measure = setTimeout(() => {
      const row = highlightRef.current;
      const target = content.current;
      if (!row || !target) return;
      row.measureLayout(target, (_x, y) =>
        scroller.current?.scrollTo({
          y: Math.max(0, y + CONTENT_PADDING - HIGHLIGHT_SCROLL_MARGIN),
          animated: Platform.OS !== "web",
        }),
      );
    }, HIGHLIGHT_MEASURE_MS);
    const clear = setTimeout(() => setHighlightId(null), HIGHLIGHT_MS);
    return () => {
      clearTimeout(measure);
      clearTimeout(clear);
    };
  }, [highlightId]);

  /** A faixa compacta aparece quando o cartão do balanço sai por cima da tela; o título encolhe ao rolar. */
  const onScroll = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    headerScroll.value = event.nativeEvent.contentOffset.y;
    const shown = event.nativeEvent.contentOffset.y > balanceBottom.current;
    if (shown === bandShown.current) return;
    bandShown.current = shown;
    setBandShown(shown);
  };
  const pick = (hit: DiarySearchHit) => {
    setSearchOpen(false);
    setDate(hit.date);
    setHighlightId(hit.id);
  };
  const rowActions = {
    hideCalories: p.hideCalories,
    repeatLabel: date === today ? "Repetir agora" : "Repetir hoje",
    highlightId,
    highlightRef,
    askId: lastMealId,
    onEdit: (entry: DiaryEntry) => editMeal(entry),
    onRepeat: (entry: DiaryEntry) => void actions.repeatMeal(entry.items ?? []),
    onRemove: (entry: DiaryEntry) => actions.removeEntry(entry.id),
  };

  return (
    <View style={styles.root}>
      <AppHeader
        variant="large"
        title="Diário"
        // A data por extenso só em outro dia: hoje já está marcado na faixa da semana.
        kicker={date === today ? undefined : longDate(date)}
        actions={
          <>
            <IconButton icon={Search} variant="header" accessibilityLabel="Buscar no diário" expanded={isSearchOpen} onPress={() => setSearchOpen(true)} />
            <DatePickerButton value={date} onChange={setDate} inputLabel="Data dos registros" />
          </>
        }
        extra={<WeekStrip value={date} onChange={setDate} />}
        scrollY={headerScroll}
      />
      <View style={styles.root}>
        <ScrollView
          ref={scroller}
          style={styles.root}
          contentContainerStyle={styles.content}
          onScroll={onScroll}
          scrollEventThrottle={16}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <View ref={content}>
            <BalanceCard
              totals={totals}
              goals={goals}
              hideCalories={p.hideCalories}
              isToday={date === today}
              onExplain={() => setExplainOpen(true)}
              onLayout={(e) => {
                balanceBottom.current = CONTENT_PADDING + e.nativeEvent.layout.y + e.nativeEvent.layout.height;
              }}
            />

            <View>
              <HiddenTitle>Refeições</HiddenTitle>
              <AppText size={fontSize.lg} color={colors.muted} style={day.isEmpty ? styles.none : srOnly}>
                {day.isEmpty ? "Nada registrado neste dia" : `${day.count} ${day.count === 1 ? "registro" : "registros"} neste dia`}
              </AppText>
              {mealLines.map((line) =>
                line.kind === "meal" ? (
                  <MealGroupCard key={line.category} group={line.group} onAdd={addMeal} {...rowActions} />
                ) : (
                  <OpenLine
                    key={line.category}
                    name={line.category}
                    time={line.time}
                    spoken={`Adicionar ${mealWord(line.category)}`}
                    onPress={() => addMeal(line.category)}
                  />
                ),
              )}
            </View>

            <View>
              <HiddenTitle>Água e bem-estar</HiddenTitle>
              <WaterLine
                totalMl={day.water.totalMl}
                goalMl={goals.water}
                entries={day.water.entries}
                highlightId={highlightId}
                highlightRef={highlightRef}
                onAdd={p.fluidRestriction === "sim" ? undefined : () => void actions.addWater(QUICK_WATER_ML, date)}
                onOther={() => setWaterOpen(true)}
                onEdit={setEdit}
                onRemove={actions.removeEntry}
              />
              {day.wellbeing.map((entry) => (
                <WellbeingRow
                  key={entry.id}
                  entry={entry}
                  isHighlighted={highlightId === entry.id}
                  highlightRef={highlightRef}
                  onEdit={() => setEdit(entry)}
                  onRemove={() => actions.removeEntry(entry.id)}
                  onAdd={() => setWellOpen(true)}
                />
              ))}
              {!day.wellbeing.length && (
                <OpenLine
                  name={moodName}
                  lead={<Phosphor name="smiley" size={30} color={colors.text} />}
                  spoken={`${moodName} Registrar bem-estar`}
                  onPress={() => setWellOpen(true)}
                />
              )}
            </View>

            <QualityCard date={date} />

            {(day.injections.length > 0 || usesPen) && (
              <View>
                <HiddenTitle>Medicação injetável</HiddenTitle>
                {day.injections.map((entry) => (
                  <InjectionRow
                    key={entry.id}
                    entry={entry}
                    isHighlighted={highlightId === entry.id}
                    highlightRef={highlightRef}
                    onEdit={() => openInjection(entry)}
                    onRemove={() => actions.removeInjection(entry.id)}
                    onAdd={() => openInjection(null)}
                  />
                ))}
                {!day.injections.length && (
                  <OpenLine
                    name="Registrar aplicação"
                    lead={<Phosphor name="syringe" size={28} color={colors.text} />}
                    onPress={() => openInjection(null)}
                  />
                )}
              </View>
            )}

            {/* O que o app notou nos últimos dias: depois dos registros e só no dia de hoje. */}
            {date === today && <ScreenInsightChips screen="diario" />}
          </View>
        </ScrollView>
        {isBandShown && <BalanceBand totals={totals} goals={goals} hideCalories={p.hideCalories} />}
      </View>

      <Sheet visible={!!edit && edit.type !== "refeicao"} title="Editar registro" isBare={edit?.type === "agua"} onClose={() => setEdit(null)}>
        {edit && edit.type !== "refeicao" && <QuickEntryForm entry={edit} type={edit.type} onDone={() => setEdit(null)} />}
      </Sheet>
      <Sheet visible={isWaterOpen} title="Registrar água" isBare onClose={() => setWaterOpen(false)}>
        {isWaterOpen && <QuickEntryForm type="agua" onDone={() => setWaterOpen(false)} />}
      </Sheet>
      <Sheet visible={isWellOpen} title="Registrar bem-estar" onClose={() => setWellOpen(false)}>
        {isWellOpen && <QuickEntryForm type="bem_estar" onDone={() => setWellOpen(false)} />}
      </Sheet>
      <BalanceExplain
        visible={isExplainOpen && !p.hideCalories}
        consumed={totals.calories}
        goals={goals}
        onClose={() => setExplainOpen(false)}
      />
      <DiarySearch visible={isSearchOpen} onPick={pick} onClose={() => setSearchOpen(false)} />
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  root: { flex: 1, backgroundColor: colors.bg },
  content: { padding: CONTENT_PADDING, paddingBottom: SCREEN_END },
  none: { paddingTop: 10, paddingBottom: 18 },
}));
