import { useEffect, useRef, type KeyboardEvent, type PointerEvent } from "react";
import { useApp } from "../../lib/context";
import { presenceLabel, weekPresence } from "../../lib/diary-day";
import { localDate, shiftDate } from "../../lib/domain";
import { dateStrip } from "../../lib/today";
import { Phosphor } from "../icons";
import "./WeekStrip.css";

/** Deslocamento horizontal mínimo, em px, para o gesto contar como troca de semana. */
const SWIPE_MIN_PX = 48;
const WEEK_DAYS = 7;
/** "D", "S", "T"…: a letra do dia da semana. */
const dayLetter = (date: string) =>
  new Date(`${date}T12:00:00`).toLocaleDateString("pt-BR", { weekday: "narrow" }).toUpperCase();

/**
 * Os 7 dias no alto do Diário: só o número, com o escolhido no círculo amarelo; setas, teclado e deslizar trocam o
 * dia. Sem marca de falta nem sequência: o leitor de tela diz o que foi registrado em cada um.
 */
export function WeekStrip({ value, onChange }: { value: string; onChange: (date: string) => void }) {
  const { state } = useApp();
  const today = localDate();
  const days = dateStrip(value, today, WEEK_DAYS);
  const presence = weekPresence(
    state.diary,
    state.habits,
    days.map((d) => d.date),
  );
  const chips = useRef<HTMLDivElement>(null);
  const swipe = useRef<{ x: number; y: number } | null>(null);
  const movedByKeyboard = useRef(false);
  const go = (date: string) => {
    const next = date > today ? today : date;
    if (next !== value) onChange(next);
  };
  // Pelo teclado, o foco acompanha o dia escolhido.
  useEffect(() => {
    if (!movedByKeyboard.current) return;
    movedByKeyboard.current = false;
    chips.current?.querySelector<HTMLButtonElement>(".week-chip.active")?.focus();
  }, [value]);
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
    event.preventDefault();
    movedByKeyboard.current = true;
    go(shiftDate(value, event.key === "ArrowLeft" ? -1 : 1));
  };
  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    swipe.current = event.pointerType === "mouse" ? null : { x: event.clientX, y: event.clientY };
  };
  const onPointerUp = (event: PointerEvent<HTMLDivElement>) => {
    const start = swipe.current;
    swipe.current = null;
    if (!start) return;
    const dx = event.clientX - start.x;
    const dy = event.clientY - start.y;
    // Deslizar para a esquerda avança uma semana; para a direita, volta.
    if (Math.abs(dx) >= SWIPE_MIN_PX && Math.abs(dx) > Math.abs(dy) * 1.5)
      go(shiftDate(value, dx < 0 ? WEEK_DAYS : -WEEK_DAYS));
  };
  return (
    <div className="week-strip" role="group" aria-label="Escolher o dia">
      <button type="button" className="week-arrow" aria-label="Dia anterior" onClick={() => go(shiftDate(value, -1))}>
        <Phosphor name="caretLeft" size={20} />
      </button>
      {/* eslint-disable-next-line jsx-a11y/no-static-element-interactions -- delegação: as setas vêm dos botões dos dias; o deslizar tem os botões Dia anterior e Próximo dia */}
      <div
        className="week-days"
        ref={chips}
        onKeyDown={onKeyDown}
        onPointerDown={onPointerDown}
        onPointerUp={onPointerUp}
        onPointerCancel={() => (swipe.current = null)}
      >
        {days.map((d, i) => {
          const logged = presenceLabel(presence[i]!);
          const isActive = d.date === value;
          return (
            <button
              key={d.date}
              type="button"
              className={["week-chip", isActive ? "active" : "", d.isToday ? "today" : ""].filter(Boolean).join(" ")}
              aria-pressed={isActive}
              aria-current={d.isToday ? "date" : undefined}
              aria-label={logged ? `${d.aria}, com ${logged}` : d.aria}
              onClick={() => onChange(d.date)}
            >
              <span className="week-chip-day">{dayLetter(d.date)}</span>
              <strong className="week-number">{Number(d.date.slice(8))}</strong>
            </button>
          );
        })}
      </div>
      <button
        type="button"
        className="week-arrow"
        aria-label="Próximo dia"
        disabled={value >= today}
        onClick={() => go(shiftDate(value, 1))}
      >
        <Phosphor name="caretRight" size={20} />
      </button>
    </div>
  );
}
