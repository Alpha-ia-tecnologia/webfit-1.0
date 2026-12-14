import { useState } from "react";
import { HABIT_SUGGESTIONS } from "../../data/habit-suggestions";
import { arcDash } from "../../lib/charts";
import { habitIcon } from "../../lib/habit-icon";
import { habitWeek, habitWeekLabel, habitWeekSummary } from "../../lib/habit-week";
import { tapFeedback } from "../../lib/haptics";
import type { HabitItem } from "../../types";
import { Phosphor } from "../icons";
import { DealsSheet } from "./DealsSheet";
import { useCelebration } from "./useCelebration";
import "./Deals.css";

const CENTER = 38;
const RADIUS = 36;

/** Um combinado num círculo: o anel é a semana até aqui; feito, o círculo fica cheio. */
function Deal({
  habit,
  day,
  isCalm,
  doneText,
  onToggle,
}: {
  habit: HabitItem;
  day: string;
  isCalm: boolean;
  doneText: string;
  onToggle: () => void;
}) {
  const isDone = habit.completedDates.includes(day);
  const week = isCalm ? null : habitWeek(habit, day);
  const { done, days } = week ? habitWeekSummary(week) : { done: 0, days: 0 };
  const name = [habit.title, isDone ? doneText : `às ${habit.timeOfDay}`, week && habitWeekLabel(week)];
  return (
    <label className={isDone ? "deal is-done" : "deal"}>
      <input
        type="checkbox"
        className="sr-only"
        checked={isDone}
        aria-label={name.filter(Boolean).join(", ")}
        onChange={() => {
          tapFeedback();
          onToggle();
        }}
      />
      <span className="deal-disc" aria-hidden="true">
        <svg viewBox="0 0 76 76">
          <circle className="deal-track" cx={CENTER} cy={CENTER} r={RADIUS} />
          {!isDone && done > 0 && (
            <circle
              className="deal-arc"
              cx={CENTER}
              cy={CENTER}
              r={RADIUS}
              strokeDasharray={arcDash(RADIUS, (done / Math.max(1, days)) * 100)}
              transform={`rotate(-90 ${CENTER} ${CENTER})`}
            />
          )}
        </svg>
        <Phosphor key={String(isDone)} name={isDone ? "check" : habitIcon(habit.title)} size={32} />
      </span>
      <span aria-hidden="true">{habit.title}</span>
    </label>
  );
}

/**
 * Os combinados do dia em círculos, um toque cada. Sem nenhum, três sugestões apagadas: tocar já combina. O último
 * círculo abre a folha, para criar com outro horário ou excluir.
 */
export function Deals({
  habits,
  day,
  isToday,
  isCalm,
  canCelebrate,
  onToggle,
  onCreate,
  onRemove,
}: {
  habits: HabitItem[];
  day: string;
  isToday: boolean;
  /** Perfil calmo (sensível ou menor): sem o anel nem a contagem da semana. */
  isCalm: boolean;
  canCelebrate: boolean;
  onToggle: (id: string) => void;
  onCreate: (title: string, time: string) => Promise<boolean>;
  onRemove: (habit: HabitItem) => void;
}) {
  const [isOpen, setOpen] = useState(false);
  const done = habits.filter((habit) => habit.completedDates.includes(day)).length;
  const isCelebrating = useCelebration(habits.length > 0 && done === habits.length, canCelebrate, done, day);
  return (
    <section
      className={isCelebrating ? "deals is-celebrating" : "deals"}
      id="hoje-combinados"
      aria-labelledby="deals-title"
    >
      <h2 id="deals-title" className="sr-only">
        Combinados{habits.length > 0 && `, ${done} de ${habits.length} feitos`}
      </h2>
      {habits.map((habit) => (
        <Deal
          key={habit.id}
          habit={habit}
          day={day}
          isCalm={isCalm}
          doneText={isToday ? "feito hoje" : "feito"}
          onToggle={() => onToggle(habit.id)}
        />
      ))}
      {!habits.length &&
        HABIT_SUGGESTIONS.map(({ title, timeOfDay }) => (
          <button
            key={title}
            type="button"
            className="deal is-idea"
            aria-label={`Combinar: ${title}, às ${timeOfDay}`}
            onClick={() => void onCreate(title, timeOfDay)}
          >
            <span className="deal-disc">
              <Phosphor name={habitIcon(title)} size={32} />
              <i>
                <Phosphor name="plus" size={14} weight="regular" />
              </i>
            </span>
            <span>{title}</span>
          </button>
        ))}
      <button type="button" className="deal is-more" aria-label="Combinados: criar ou excluir" aria-haspopup="dialog" onClick={() => setOpen(true)}>
        <span className="deal-disc">
          <Phosphor name="plus" size={28} />
        </span>
      </button>
      {isOpen && <DealsSheet habits={habits} onCreate={onCreate} onRemove={onRemove} onClose={() => setOpen(false)} />}
    </section>
  );
}
