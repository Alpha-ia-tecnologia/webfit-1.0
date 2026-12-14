import { useState } from "react";
import { HABIT_SUGGESTIONS } from "../../data/habit-suggestions";
import { habitIcon } from "../../lib/habit-icon";
import type { HabitItem } from "../../types";
import { Phosphor } from "../icons";
import { Field, Modal } from "../UI";

/** Folha "Combinados": o nome e o horário de um novo, com sugestões, e os que já existem, para excluir. */
export function DealsSheet({
  habits,
  onCreate,
  onRemove,
  onClose,
}: {
  habits: HabitItem[];
  onCreate: (title: string, time: string) => Promise<boolean>;
  onRemove: (habit: HabitItem) => void;
  onClose: () => void;
}) {
  const [title, setTitle] = useState("");
  const [time, setTime] = useState("09:00");
  const ideas = HABIT_SUGGESTIONS.filter((idea) => !habits.some((habit) => habit.title === idea.title));
  return (
    <Modal title="Combinados" className="mesa-sheet deals-sheet" onClose={onClose}>
      <form
        onSubmit={async (event) => {
          event.preventDefault();
          if (await onCreate(title, time)) onClose();
        }}
      >
        <Field label="Nome do combinado">
          <input
            required
            minLength={2}
            maxLength={150}
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            placeholder="Ex.: fazer uma pausa para caminhar"
          />
        </Field>
        {ideas.length > 0 && !title && (
          <div className="deals-ideas">
            {ideas.map((idea) => (
              <button
                key={idea.title}
                type="button"
                onClick={() => {
                  setTitle(idea.title);
                  setTime(idea.timeOfDay);
                }}
              >
                <Phosphor name={habitIcon(idea.title)} size={22} />
                {idea.title}
              </button>
            ))}
          </div>
        )}
        <Field label="Horário">
          <input type="time" required value={time} onChange={(event) => setTime(event.target.value)} />
        </Field>
        <button className="btn">Salvar combinado</button>
      </form>
      {habits.length > 0 && (
        <ul className="deals-list">
          {habits.map((habit) => (
            <li key={habit.id}>
              <Phosphor name={habitIcon(habit.title)} size={24} />
              <span>
                {habit.title}
                <small>{habit.timeOfDay}</small>
              </span>
              <button type="button" aria-label={`Excluir combinado ${habit.title}`} onClick={() => onRemove(habit)}>
                <Phosphor name="trash" size={22} />
              </button>
            </li>
          ))}
        </ul>
      )}
    </Modal>
  );
}
