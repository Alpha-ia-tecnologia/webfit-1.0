import { useEffect, useMemo, useState } from "react";
import { useApp } from "../lib/context";
import { diaryMealLines, groupDiaryDay, mealWord, offeredMeals, type DiarySearchHit } from "../lib/diary-day";
import { dailyTargets, localDate, totalsFor } from "../lib/domain";
import { QUICK_WATER_ML } from "../lib/water-entry";
import type { DiaryEntry } from "../types";
import { Phosphor } from "./icons";
import { Modal, Page } from "./UI";
import { QuickEntryForm } from "./QuickEntryForm";
import { BalanceExplain } from "./hoje/BalanceExplain";
import { BalanceCard } from "./diario/BalanceCard";
import { OpenLine } from "./diario/DiaryLine";
import { MealGroupCard } from "./diario/MealGroupCard";
import { InjectionRow, WaterLine, WellbeingRow } from "./diario/DayRows";
import { DiarySearch } from "./diario/DiarySearch";
import { QualityCard } from "./diario/QualityCard";
import { useDiaryActions } from "./useDiaryActions";
import { ScreenInsightChips } from "./signals/InsightChips";
import "./diario/Diario.css";

/**
 * Diário do dia escolhido, uma linha para cada coisa: quanto falta, as refeições na ordem do dia, a água, o bem-estar,
 * os grupos de alimentos e as aplicações. Tocar numa linha abre o resto dela; a lupa busca em todo o histórico.
 */
export function ScreenDiario() {
  const { state, date, setDate, editMeal, openInjection } = useApp();
  const p = state.profile!;
  const actions = useDiaryActions();
  const [edit, setEdit] = useState<DiaryEntry | null>(null),
    [isWellOpen, setWellOpen] = useState(false),
    [isWaterOpen, setWaterOpen] = useState(false),
    [isExplainOpen, setExplainOpen] = useState(false),
    [isSearchOpen, setSearchOpen] = useState(false),
    [highlightId, setHighlightId] = useState<string | null>(null);
  const today = localDate();
  const totals = totalsFor(state.diary, date),
    goals = dailyTargets(state, date, today);
  const day = useMemo(
    () => groupDiaryDay({ diary: state.diary, injections: state.injections, date, offered: offeredMeals(p) }),
    [state.diary, state.injections, date, p],
  );
  const mealLines = useMemo(() => diaryMealLines(day, p), [day, p]);
  const lastMealId = day.meals.at(-1)?.entries.at(-1)?.id ?? null;
  const usesPen = p.weightLossPen === "sim" || state.injections.length > 0;
  const addMeal = (category: string) => editMeal(null, { category });
  // Um resultado da busca abre o dia dele e rola até o registro, que fica destacado por um instante.
  useEffect(() => {
    if (!highlightId) return;
    const frame = requestAnimationFrame(() =>
      document
        .querySelector(`[data-entry-id="${CSS.escape(highlightId)}"]`)
        ?.scrollIntoView({ block: "center", behavior: "smooth" }),
    );
    return () => cancelAnimationFrame(frame);
  }, [highlightId, date]);
  const pick = (hit: DiarySearchHit) => {
    setSearchOpen(false);
    setDate(hit.date);
    setHighlightId(hit.id);
  };
  // A lupa fica no cabeçalho, ao lado do calendário (o App põe o calendário e tira o sino).
  const header = {
    actions: (
      <button type="button" className="icon-btn" aria-label="Buscar no diário" onClick={() => setSearchOpen(true)}>
        <Phosphor name="magnifyingGlass" size={26} />
      </button>
    ),
  };
  return (
    <Page title="Diário" header={header}>
      <BalanceCard
        totals={totals}
        goals={goals}
        hideCalories={p.hideCalories}
        isToday={date === today}
        onExplain={() => setExplainOpen(true)}
      />

      <div className="diary-columns">
        <section className="diary-section stagger-2" aria-labelledby="diary-meals-title" aria-describedby="diary-count">
          <h2 id="diary-meals-title" className="sr-only">
            Refeições
          </h2>
          <p id="diary-count" className={day.isEmpty ? "diary-none" : "sr-only"}>
            {day.isEmpty
              ? "Nada registrado neste dia"
              : `${day.count} ${day.count === 1 ? "registro" : "registros"} neste dia`}
          </p>
          {mealLines.map((line) =>
            line.kind === "meal" ? (
              <MealGroupCard
                key={line.category}
                group={line.group}
                hideCalories={p.hideCalories}
                repeatLabel={date === today ? "Repetir agora" : "Repetir hoje"}
                highlightId={highlightId}
                askId={lastMealId}
                onAdd={addMeal}
                onEdit={(entry) => editMeal(entry)}
                onRepeat={(entry) => void actions.repeatMeal(entry.items ?? [])}
                onRemove={(entry) => actions.removeEntry(entry.id)}
              />
            ) : (
              <OpenLine
                key={line.category}
                name={line.category}
                time={line.time}
                ariaLabel={`Adicionar ${mealWord(line.category)}`}
                onSelect={() => addMeal(line.category)}
              />
            ),
          )}
        </section>

        <div className="diary-column">
          <section className="diary-section stagger-3" aria-labelledby="diary-water-title">
            <h2 id="diary-water-title" className="sr-only">
              Água e bem-estar
            </h2>
            <WaterLine
              totalMl={day.water.totalMl}
              goalMl={goals.water}
              entries={day.water.entries}
              highlightId={highlightId}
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
                onEdit={() => setEdit(entry)}
                onRemove={() => actions.removeEntry(entry.id)}
                onAdd={() => setWellOpen(true)}
              />
            ))}
            {!day.wellbeing.length && (
              <OpenLine
                name={date === today ? "Como você está?" : "Como você estava?"}
                lead={<Phosphor name="smiley" size={30} />}
                ariaLabel={`${date === today ? "Como você está?" : "Como você estava?"} Registrar bem-estar`}
                onSelect={() => setWellOpen(true)}
              />
            )}
          </section>

          <QualityCard date={date} />

          {(day.injections.length > 0 || usesPen) && (
            <section className="diary-section stagger-5" aria-labelledby="diary-injection-title">
              <h2 id="diary-injection-title" className="sr-only">
                Medicação injetável
              </h2>
              {day.injections.map((entry) => (
                <InjectionRow
                  key={entry.id}
                  entry={entry}
                  isHighlighted={highlightId === entry.id}
                  onEdit={() => openInjection(entry)}
                  onRemove={() => actions.removeInjection(entry.id)}
                  onAdd={() => openInjection(null)}
                />
              ))}
              {!day.injections.length && (
                <OpenLine
                  name="Registrar aplicação"
                  lead={<Phosphor name="syringe" size={28} />}
                  onSelect={() => openInjection(null)}
                />
              )}
            </section>
          )}
        </div>
      </div>

      {/* O que o app notou nos últimos dias: depois dos registros e só no dia de hoje. */}
      {date === today && <ScreenInsightChips screen="diario" />}

      {edit && edit.type !== "refeicao" && (
        <Modal
          title="Editar registro"
          className={edit.type === "agua" ? "mesa-sheet" : undefined}
          onClose={() => setEdit(null)}
        >
          <QuickEntryForm entry={edit} type={edit.type} onDone={() => setEdit(null)} />
        </Modal>
      )}
      {isWaterOpen && (
        <Modal title="Registrar água" className="mesa-sheet" onClose={() => setWaterOpen(false)}>
          <QuickEntryForm type="agua" onDone={() => setWaterOpen(false)} />
        </Modal>
      )}
      {isWellOpen && (
        <Modal title="Registrar bem-estar" onClose={() => setWellOpen(false)}>
          <QuickEntryForm type="bem_estar" onDone={() => setWellOpen(false)} />
        </Modal>
      )}
      {isExplainOpen && (
        <BalanceExplain consumed={totals.calories} goals={goals} onClose={() => setExplainOpen(false)} />
      )}
      {isSearchOpen && <DiarySearch onPick={pick} onClose={() => setSearchOpen(false)} />}
    </Page>
  );
}
