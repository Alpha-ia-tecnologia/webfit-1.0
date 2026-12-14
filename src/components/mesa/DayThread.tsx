import { useEffect, useRef } from "react";
import type { ThreadItem } from "../../lib/one-table";
import { FoodArt } from "../FoodArt";
import { Phosphor } from "../icons";

/** O fio do dia no alto da mesa: um desenho por registro, o mais novo à direita. Tocar faz o balão contar o que foi. */
export function DayThread({
  items,
  picked,
  onPick,
  onUndo,
}: {
  items: readonly ThreadItem[];
  picked: string | null;
  onPick: (item: ThreadItem) => void;
  /** Tira o registro que acabou de pousar; some quando o prazo do aviso acaba. */
  onUndo?: () => void;
}) {
  const list = useRef<HTMLDivElement>(null);
  const count = items.length + (onUndo ? 1 : 0);
  useEffect(() => {
    list.current?.scrollTo({ left: list.current.scrollWidth });
  }, [count]);
  if (!items.length) return null;
  return (
    <div ref={list} className="day-thread" role="group" aria-label="O que foi registrado hoje">
      {items.map((item) => (
        <button key={item.key} type="button" data-kind={item.kind} aria-label={item.text} aria-pressed={item.key === picked} onClick={() => onPick(item)}>
          {item.art ? <FoodArt art={item.art} /> : <Phosphor name={item.kind === "agua" ? "drop" : "smiley"} size={22} />}
        </button>
      ))}
      {onUndo && (
        <button type="button" className="thread-undo" aria-label="Desfazer" onClick={onUndo}>
          <Phosphor name="arrowCounterClockwise" size={22} />
        </button>
      )}
    </div>
  );
}
